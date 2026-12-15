// 殿堂への2つの入り口の変換（B23 H-2）。元の状態は読むだけで書き換えない。能力の目盛りは同じなので換算はしない。
import { AB } from '../../engine/abil.js';
import { tierBonus } from '../../data/traitTiers.js';
import { primaryPosition } from '../players.js';
import { heroAge } from '../success/week.js';
import { hallEntry } from './save.js';

const NO = 25;

// ---- 高校の卒業生: 代表に一度でも選ばれた人（引退者・GK も可） ----
const picked = (a) => a.log.some((l) => l[2] === 1);
function schoolName(school, p) {
  const log = p.life?.log?.findLast((l) => l[1] === 'graduation');
  return school.schools[log?.[2]?.school ?? school.ownSchool]?.name ?? null;
}
export function hsIds(school) {
  return Object.entries(school.archive.alumni ?? {}).filter(([id, a]) => school.persons[id] && picked(a)).map(([id]) => id);
}
export function fromAlumnus(school, id) {
  const a = school.archive.alumni?.[id], p = school.persons[id];
  if (!a || !p || !picked(a)) throw new Error('日本代表に選ばれた卒業生ではありません');
  const peak = a.peak; // 代表時の最高（H-1 で記録。無いセーブは現在の能力）
  return hallEntry({ ...p, id: `hs:${school.meta.seed}:${id}`,
    play: { ...p.play, mainPosition: primaryPosition(p), no: Number.isInteger(p.play.no) ? p.play.no : NO, ab: peak ? peak.ab : p.play.ab } },
  { from: 'hs', school: schoolName(school, p), year: a.grad.year, age: peak ? peak.age : a.cur.age, at: peak ? 'peak' : 'current' });
}
export const hsEntries = (school, ids = hsIds(school)) => ids.map((id) => fromAlumnus(school, id));

// ---- サクセス: 引退した主人公 ----
// 成長の記録（state.growth: [季, 月, 年齢, 総合力, 能力…]）で総合力が最も高い月。無ければ現在。
export function fromSuccess(state) {
  if (state?.phase !== 'retired') throw new Error('引退した選手だけ殿堂に登録できます');
  const hero = state.hero;
  const best = (state.growth ?? []).reduce((top, row) => (!top || row[3] > top[3] ? row : top), null);
  const ab = best ? best.slice(4) : [...hero.play.ab];
  // 特性レベルの加点は主人公の試合入力だけに足されるので、ここで能力へ足し込む（試合の 0〜20 の値 ×10）
  for (const [id, lv] of Object.entries(hero.traitLv ?? {})) for (const [name, n] of tierBonus(id, lv)) ab[AB[name]] = Math.min(200, Math.round(ab[AB[name]] + n * 10));
  return hallEntry({ ...hero, id: `sx:${state.seed}`, play: { ...hero.play, ab } },
    { from: 'sx', school: hero.origin?.school || null, year: hero.origin?.year ?? null, age: best ? best[2] : heroAge(hero, state.clock.day), at: best ? 'peak' : 'current' });
}

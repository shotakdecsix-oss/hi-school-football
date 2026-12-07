// 高校モードの卒業生を主人公にする（B69 段階2。docs/設計/B69_高校卒業生のサクセス登場.md §2〜§4）。
// school は高校モードの状態（store.peek などで読んだもの）。読むだけで、書き換えない。
// 高校側のコードを読むので、新規開始の読み込みに影響しないよう state.js からは import しない（画面で必要なときに読む）。
import { destinationOf } from '../careers.js';
import { primaryPosition } from '../players.js';
import { calendar, dayFromDate } from '../clock.js';
import { HERO_ID } from './player.js';
import { SCENES } from './scenes.js';
import { initialStyle } from './style.js';
import { createOffers } from './offers.js';
import { successState, heroTraining, heroCareer } from './state.js';
import { heroAge } from './week.js';

export const ORIGIN_FROM = { professionalFootball: 'high', universityFootball: 'univ', communityFootball: 'community' };
export const TRAIT_CARRY = 2;
const NO = 25;

const turnproOf = (a) => a.log.find((l) => l[4] === 'turnpro');
const entryOf = (a) => (a.grad.role === 'professionalFootball' ? a.log[0] : turnproOf(a)); // プロ入りの年の記録（未プロは undefined）

// 開始時点（§3）。{ start: 'grad'|'pro'|'current', age, ab }。決められない（記録が無い引退者）は null
function startPoint(a, p) {
  const high = a.grad.role === 'professionalFootball';
  if (high) {
    if (a.grad.ab) return { start: 'grad', age: 18, ab: a.grad.ab };
    if (a.log.length === 1) return { start: 'grad', age: 18, ab: p.play.ab };
  } else {
    if (a.pro) return { start: 'pro', age: a.pro.age, ab: a.pro.ab };
    const last = a.log.at(-1);
    if (last[4] === 'turnpro') return { start: 'pro', age: 18 + last[0] - a.grad.year, ab: p.play.ab };
  }
  return a.end === undefined ? { start: 'current', age: a.cur.age, ab: p.play.ab } : null;
}
function schoolName(school, p) {
  const log = p.life?.log?.findLast((l) => l[1] === 'graduation');
  return school.schools[log?.[2]?.school ?? school.ownSchool]?.name ?? '';
}
function candidate(school, id) {
  const a = school.archive.alumni?.[id], p = school.persons[id];
  if (!a || !p || !entryOf(a)) return null;
  const entry = entryOf(a), position = primaryPosition(p), point = startPoint(a, p);
  const reason = position === 'GK' ? 'GKはサクセス未対応です' : !point ? '引退していて、プロ入り時の能力の記録がありません' : null;
  return { a, p, position, point, reason,
    origin: { school: schoolName(school, p), year: a.grad.year, from: ORIGIN_FROM[a.grad.role], club: destinationOf(school, id, entry[0]), level: entry[1], start: point?.start ?? null } };
}
// 一覧（§2）。卒業年度の新しい順 → 卒業時の総合力の高い順。選べない人も理由つきで出す。
export function listAlumni(school) {
  return Object.keys(school.archive.alumni ?? {}).map((id) => [id, candidate(school, id)]).filter(([, c]) => c)
    .map(([id, c]) => ({ id, name: [...c.p.name], kana: [...(c.p.kana ?? ['', ''])], face: structuredClone(c.p.face), position: c.position,
      year: c.a.grad.year, score: c.a.grad.score, from: c.origin.from, club: c.origin.club, level: c.origin.level,
      start: c.origin.start, age: c.point?.age ?? null, retired: c.a.end !== undefined, reason: c.reason }))
    .sort((x, y) => y.year - x.year || y.score - x.score || x.id.localeCompare(y.id));
}
// 月日はそのまま、通算日 0（2026-04-01）で age 歳になる年へ移す。
function bornFor(born, age) {
  const { month, date } = calendar(born + 146097); // 400年先は同じ月日（calendar は負の日を扱わない）
  const year = 2026 - age - (month > 4 || month === 4 && date > 1 ? 1 : 0);
  let day = dayFromDate(year, month, month === 2 && date === 29 ? 28 : date);
  while (heroAge({ born: day }, 0) < age) day--; // 年齢は 365.25 日で数えるので、4月1日ごろの誕生日は1〜2日ずれる
  while (heroAge({ born: day }, 0) > age) day++;
  return day;
}
function heroOf(c) {
  const { p, point, position } = c, ab = [...point.ab], dev = p.play.development;
  const hero = {
    id: HERO_ID, name: [...p.name], kana: [...(p.kana ?? ['', ''])], born: bornFor(p.born, point.age),
    face: structuredClone(p.face), pers: structuredClone(p.pers), pot: p.pot, growth: p.growth,
    play: {
      no: NO, mainPosition: position, pos: { ...p.play.pos }, ab,
      traits: (p.play.traits ?? []).filter((id) => SCENES[id]?.kind === 'trait').slice(0, TRAIT_CARRY),
      cond: { form: 0, fatigue: 0, morale: 50, injury: null },
      body: { ...p.play.body },
      season: { apps: 0, min: 0, g: 0, a: 0 },
      ...(dev ? { development: { ...dev, ceiling: dev.ceiling.map((v, i) => Math.max(v, ab[i])) } } : {}),
    },
    origin: { ...c.origin },
  };
  return { ...hero, ...heroTraining(), ...heroCareer(initialStyle(hero)) };
}
// 卒業生で始める（newSuccess の卒業生版）。戻り値は入団オファーを選ぶ状態。
export function newSuccessFromAlumnus(seed, school, id) {
  const c = candidate(school, id);
  if (!c) throw new Error('プロ入りした卒業生ではありません');
  if (c.reason) throw new Error(c.reason);
  const hero = heroOf(c);
  return successState(seed, hero, createOffers(seed, hero, { record: { club: c.origin.club, level: c.origin.level } }));
}

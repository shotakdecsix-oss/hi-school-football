// サクセス・Jリーグの VS紹介の中身（表示は vsView.js）。章はクラブの色の印（今の画面と同じ。サクセス=角丸の四角・Jリーグ=丸）。
// 表示だけで、試合の入力・保存には含めない。
import {HERO_ID} from '../sim/success/player.js';
import {NT} from '../sim/success/consts.js';
import {divisionName} from '../sim/pro/consts.js';
import {schoolKit,matchKits} from '../data/kits.js';
import {faceOf} from './cutIn.js';

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

// names: [自分の側, 相手]。注目選手は両側とも先発のフィールド選手で能力の平均が一番高い人（prefer が先発にいれば、その人）
function sides(prepared, names, kits, round, prefer) {
  const worn = matchKits(kits, prepared.fixture.isHome ? 0 : 1);
  return names.map((name, k) => {
    const starters = prepared.input.teams[k].players;
    const player = (k === 0 && prefer && starters.find(p => p.id === prefer)) || starters.slice(1).sort((a, b) => mean(b.ab) - mean(a.ab))[0];
    const person = player && faceOf(Object.fromEntries(prepared.rosters[k].map(p => [p.id, p])), player);
    return {name, mark: {color: kits[k].main, round}, kit: worn[k], player: person ? {...person, no: player.no, label: person.name.join(' ')} : null};
  });
}
// サクセス: 主人公が先発なら主人公を紹介する。メンバー外・欠場の週（簡易モデル）は試合の画面が無いので null
export function successVs(state, prepared) {
  if (prepared.simple) return null;
  const own = prepared.teamName ?? state.club.name, sub = prepared.sub ? 'サブ組' : '';
  const names = [`${own}${sub}`, `${prepared.opponent}${sub || (prepared.camp ? 'サブ組' : '')}`];
  const kits = prepared.kits ?? [schoolKit(null, 'success-own'), schoolKit(null, prepared.opponent)];
  const league = () => `J${4 - state.league.level}リーグ`; // 段階 1=J3・2=J2・3=J1
  const title = prepared.ntGame !== undefined ? `親善試合 第${prepared.ntGame + 1}試合（全${NT.games}試合）`
    : prepared.cup ? prepared.cup.name
    : prepared.camp ? 'キャンプの練習試合'
    : `${sub ? 'サブ組の試合' : league()} 第${prepared.round + 1}節`;
  return {title, reward: '', sides: sides(prepared, names, kits, false, HERO_ID)};
}
export function proVs(state, prepared) {
  const title = prepared.cup ? prepared.cup.name : `${divisionName(state.club.level)}リーグ 第${prepared.round + 1}節`;
  return {title, reward: '', sides: sides(prepared, [state.club.name, prepared.opponent], prepared.kits, true)};
}

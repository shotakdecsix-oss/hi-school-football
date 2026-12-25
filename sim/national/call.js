// 日本代表の招集の判定と、親善試合の簡易の結果（B65 N-1）。どちらも「入力 → 結果」の純関数で、サクセスの状態（hero.nt・主人公）を知らない。
// B23（日本代表監督モード）と共有する前提。B65 N-5 で sim/national/ に切り出した（使うのは national の consts.js・rng.js・score.js・careers.js の NT_MIN だけ）。
// 乱数は状態を持たない rand（用途 2140 番台）。同じ入力からは同じ結果になる。
import { NT, NT_TEAMS, NT_ORDER, NT_NATIONS, NT_GAP_K, ntRef, NT_STRENGTH_ADD, NT_GOAL, THRESH } from './consts.js';
import { NT_MIN } from '../careers.js';
import { simpleScore } from './score.js';
import { NP, rand } from './rng.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// 代表ごとの総合力の目安。A代表は高校モードの卒業生（careers.js）と同じ値を共有する
export const ntMin = (team) => (team === 'a' ? NT_MIN : THRESH[NT_TEAMS[team].level] + NT.margin[team]);
// 代表チームの強さ（簡易の試合の自チームの強さ）
export const ntStrength = (team) => ntMin(team) + NT_STRENGTH_ADD;

// 資格のある代表（上から）。年齢・クラブの段階・総合力が足りていること。能力が足りなければ、活躍がよくても呼ばれない
export const ntEligible = ({ age, level, overall }) => NT_ORDER.filter((t) => {
  const team = NT_TEAMS[t];
  return age >= team.age[0] && age <= team.age[1] && level >= team.level && overall >= ntMin(t);
});

// 活躍の見方。matches: [{ min, rating(null あり), goals, assists }]（古い順。代表の週は呼ぶ側で除く）。直近 NT.recent 節ぶんを見る
export function recentForm(matches) {
  const list = matches.slice(-NT.recent), rated = list.filter((m) => m.rating !== null);
  return { weeks: list.length, ratingAvg: rated.length ? rated.reduce((n, m) => n + m.rating, 0) / rated.length : null,
    share: list.length ? list.reduce((n, m) => n + m.min, 0) / (90 * list.length) : null,
    scored: list.length ? list.reduce((n, m) => n + m.goals + m.assists, 0) / list.length : 0 };
}
// 活躍の補正（招集率に足す点）
export function formBonus(recent) {
  const r = recent.ratingAvg === null ? 0 : clamp((recent.ratingAvg - NT.ratingBase) * NT.ratingK, NT.ratingLo, NT.ratingHi),
    s = recent.share === null ? 0 : clamp((recent.share - NT.shareBase) * NT.shareK, NT.shareLo, NT.shareHi),
    g = clamp(recent.scored * NT.scoreK, 0, NT.scoreHi);
  return Math.round(r + s + g);
}
// 候補の点 = 総合力と目安の差 ×diffK ＋ 活躍の補正。招集率(%) = base + 点 を rateMin〜rateMax に収めたもの
export const callPoints = (team, overall, recent) => NT.diffK * (overall - ntMin(team)) + formBonus(recent);
export const callRate = (team, overall, recent) => clamp(Math.round(NT.base + callPoints(team, overall, recent)), NT.rateMin, NT.rateMax);

// 資格のある代表（上から）と、それぞれの招集率。測定（tools/successYears.js）も使う
export const callOdds = ({ age, level, overall, recent }) => ntEligible({ age, level, overall }).map((team) => ({ team, rate: callRate(team, overall, recent) }));
// 招集の判定: 資格のある代表を上から順にシード付きの抽選にかけ、最初に当たった代表を返す。当たらなければ null。window は窓の節（0 始め）
export function pickCall({ seed, season, window, age, level, overall, recent }) {
  for (const { team, rate } of callOdds({ age, level, overall, recent })) {
    if (rand(seed, NP.ntCall, `${season}:${window}:${team}`, 0, 0, 99) < rate) return { team, rate };
  }
  return null;
}

// A代表の対戦国の目標総合（内部値。SHO 2026-12-25）: 強さ50以上 14.0+0.04×(強さ−50)、50未満 14.0−0.06×(50−強さ)。データのある国の値も同じ式で作ってある。日本（強さ50）は140。
export const nationTarget = (a) => (a >= 50 ? 140 + 0.4 * (a - 50) : 140 - 0.6 * (50 - a));
// 簡易の試合で使う国の強さ。A代表は遊ぶ試合と同じ物差し、U-20・U-23 は従来どおり（代表チームの強さ＋差）
export const nationStrength = (nation, team) => (team === 'a' ? nationTarget(nation.a) : ntStrength(team) + nationGap(nation, team));

// 親善試合の簡易の結果（窓の週の NT.games 本）。相手は仮の国リスト（N-2 で強さ表に置き換え）。score は [日本, 相手]
// first: 初招集（追加招集）。出番はベンチから。min は出場分、rating は出ていなければ null
// 窓の週の対戦国（国の強さ表から。同じ窓の中で続けて同じ国にならない）。簡易の結果も遊べる試合も同じ相手。gap = その代表の強さとの差。team は代表（u20・u23・a）
// 相手の強さの差（代表チームの強さとの差）。ref は日本のそのカテゴリの値（省くと表の 'jpn'、無ければ 50）
export const nationGap = (nation, team, ref = ntRef(team)) => Math.round((nation[team] - ref) * NT_GAP_K * 10) / 10;
export function ntOpponents({ seed, season, window, team }) {
  const key = `${season}:${window}`, list = [];
  let prev = -1;
  for (let g = 0; g < NT.games; g++) {
    let f = rand(seed, NP.ntGame, key, g * 10, 0, NT_NATIONS.length - 1);
    if (f === prev) f = (f + 1) % NT_NATIONS.length;
    prev = f; list.push(f);
  }
  return list.map((f) => { const n = NT_NATIONS[f]; return { code: n.id, name: n.name, gap: nationGap(n, team), color: [...n.color] }; });
}
// 遊べる試合の出番（先発 / ベンチ）。初招集は必ずベンチ、2回目からは簡易の結果と同じ先発率（総合力の差）の抽選
export function ntStart({ seed, season, window, game, team, first, overall }) {
  if (first) return false;
  const diff = overall - ntMin(team);
  return rand(seed, NP.ntGame, `${season}:${window}`, game * 10 + 1, 0, 99) < clamp(NT.startBase + NT.startK * diff, NT.startLo, NT.startHi);
}
// 1試合の主人公の出番・得点・採点（簡易の結果。親善試合も大会も同じ式）。key は乱数の鍵・g は試合の番号。score は [日本, 相手]（簡易の結果）。戻り値の us は主人公の得点を入れた日本の得点
export function ntLine({ seed, key, g, team, first, overall, position, score }) {
  const mine = ntStrength(team), diff = overall - ntMin(team), roll = (field, lo, hi) => rand(seed, NP.ntGame, key, g * 10 + field, lo, hi);
  // 出番: 初招集は途中出場だけ（出ない試合もある）。2回目からは先発率に総合力の差が効く
  let min = 0;
  if (first) min = roll(1, 0, 99) < NT.extraAppear ? roll(2, ...NT.extraMin) : 0;
  else if (roll(1, 0, 99) < clamp(NT.startBase + NT.startK * diff, NT.startLo, NT.startHi)) min = roll(2, ...NT.startMin);
  else if (roll(3, 0, 99) < NT.subAppear) min = roll(2, ...NT.subMin);
  // 得点: 90分あたりの目安 × 出場時間 × 力の差。1点目と、まれな2点目
  const mean = (NT_GOAL[position] ?? 0) * (min / 90) * clamp(1 + 0.02 * diff, 0.5, 2);
  const goals = min > 0 ? (roll(4, 0, 999) < mean * 1000 ? 1 : 0) + (roll(5, 0, 999) < mean * 200 ? 1 : 0) : 0;
  const us = Math.max(score[0], goals);
  // 採点の見込み: 6.0 + 力の差 0.04/点 ± 1・勝敗 ±0.3・得点 +0.5/点（上限 +1.5）
  const rating = min > 0 ? clamp(Math.round((6 + 0.04 * (overall - mine) + roll(6, -2, 2) * 0.5 + (us > score[1] ? 0.3 : us < score[1] ? -0.3 : 0) + Math.min(1.5, goals * 0.5)) * 2) / 2, 4, 10) : null;
  return { us, min, goals, rating };
}
export function ntGames({ seed, season, window, team, first, overall, position }) {
  const key = `${season}:${window}`, mine = ntStrength(team), games = [], foes = ntOpponents({ seed, season, window, team });
  for (let g = 0; g < NT.games; g++) {
    const { code, name: opp } = foes[g], japan = team === 'a' ? nationTarget(ntRef(team)) : mine;
    const score = simpleScore(seed, `${season}:nt:${window}:${g}`, japan, nationStrength(NT_NATIONS.find((n) => n.id === code), team));
    const { us, min, goals, rating } = ntLine({ seed, key, g, team, first, overall, position, score });
    games.push({ opp, score: [us, score[1]], min, goals, rating });
  }
  return games;
}

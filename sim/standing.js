// 学校の格（0〜100。school.rep.std）。新入部員の質（勧誘候補・一般入部）が連動する。方針は SHO の指示（2026-11-22）。
// 開始時は 弱小 0・標準 50・強豪 100。毎年度末に、その年の大会の成績へ向けて少しずつ動く（上がるのは遅く、下がるのはもっと遅い）。
import { seasonCompetitions } from './competitions.js';
import { profileOfState } from './seasonProfile.js';

import { STANDING_ANCHOR, ENTRY_DROP } from './startConditions.js';
export { ENTRY_DROP };
import { poolBonus } from './legacy.js';
import {invitationResultPrize} from './invitationCup.js';
import { randomInt, PURPOSE } from './rng.js';
export { STANDING_ANCHOR };
const TIERS = { 0: [28, 86, 98, 99.8], 50: [12, 65, 95, 99.5], 100: [12, 42, 76, 88] }; // 経験者の層の境目（youthAbility.js の弱小・標準・強豪と同じ）
export const POOL_BONUS = 0; // 勧誘候補は、格がこれだけ高い学校の一般入部と同じ質（県内の候補から選べるぶん）
export const SHIFT_MAX = 38;  // 格 0 の学校の入部者の能力の下げ幅。開始時の弱小の部員（startConditions）と同じ。格 50 以上は 0
export const UP = 0.25, DOWN = 0.15;

export const standingOf = state => {
  const v = state.schools?.[state.ownSchool]?.rep?.std;
  return Number.isFinite(v) ? v : STANDING_ANCHOR[state.meta?.start?.level] ?? 0;
};
// 新方式（入部者の能力を格で下げる）は、このしるしがある新しいゲームだけ。古い保存は従来の分布のまま（層の境目だけ格で変わる）。
export const lowStartOn = state => state.schools?.[state.ownSchool]?.rep?.sh === 1;

// 入部者の生成条件。kind: 'general'（一般入部）| 'pool'（勧誘候補）。返す thr は層の境目、shift は能力の下げ幅。
export function intakeOf(state, kind) {
  const x = Math.min(100, Math.max(0, standingOf(state) + (kind === 'pool' ? POOL_BONUS + poolBonus(state) : 0))); // 候補は過去の実績・OB でも少し上がる（B56。記録が空なら 0）
  const [a, b, w] = x <= 50 ? [TIERS[0], TIERS[50], x / 50] : [TIERS[50], TIERS[100], (x - 50) / 50];
  return { thr: a.map((v, i) => +(v + (b[i] - v) * w).toFixed(3)), shift: +((lowStartOn(state) ? SHIFT_MAX * Math.max(0, 1 - x / 50) : 0) + ENTRY_DROP).toFixed(2) };
}

// 弱小校の勧誘候補は全員が独立の抽選対象で、学校の格による下げ幅が確率で軽くなる。
// 軽減が起きる確率と量は候補ごとに乱数で決まる。一般入部・開始時の部員・他校には影響しない。
export function poolShiftOf(state, intake, id) {
  const schoolDrop = intake.shift - ENTRY_DROP;
  if (!lowStartOn(state) || schoolDrop <= 0) return intake.shift;
  const seed = state.meta.seed;
  const chanceRoll = randomInt(seed, PURPOSE.youthProfile, id, 900, 0, 9999) / 10000;
  if (chanceRoll >= 0.95) return intake.shift;
  const reliefRoll = randomInt(seed, PURPOSE.youthProfile, id, 901, 0, 9999) / 10000;
  const relief = 0.35 + 0.50 * reliefRoll;
  return +(intake.shift - schoolDrop * relief).toFixed(2);
}

// 弱小校の勧誘候補の「幅」（SHO 2026-12-23）。当たりを必ず入れるのではなく、候補ごとの抽選で上側を広げる。
// 素材の抽選に当たった候補は、下げ幅が hi〜lo の一様な値になる。あわせて能力項目ごとのばらつきも広げる（youthAbility.js）。
// 格 25 以下は全量、格 50 で 0（標準校・強豪・しるしの無い古い保存は変えない）。
// POOL_GEM_P で「12人の中に D がいる年」を切り替える: 0.18 = 4年に3回（SHO の決定）/ 0.08 = 2年に1回。
export const POOL_GEM_P = 0.18;
export const POOL_GEM = { hi: 15, lo: -15 };
// 候補の総合ランクの上限は、学校の格から3ランク上まで（SHO 2026-12-23）。格 0（G）は D、格 50/3 以上は C、格 100/3 以上は B。
export const poolRankCap = state => ['D', 'C', 'B'][Math.min(2, Math.max(0, Math.floor(standingOf(state) * 3 / 50)))];
export const poolSpreadOf = (state, intake) => lowStartOn(state) ? Math.min(1, Math.max(0, 2 * (intake.shift - ENTRY_DROP) / SHIFT_MAX)) : 0;
export function poolGemShiftOf(state, intake, id) {
  const base = poolShiftOf(state, intake, id), w = poolSpreadOf(state, intake), seed = state.meta.seed;
  if (randomInt(seed, PURPOSE.youthProfile, id, 902, 0, 9999) >= POOL_GEM_P * w * 10000) return base;
  const v = randomInt(seed, PURPOSE.youthProfile, id, 903, 0, 9999) / 9999;
  return +Math.min(base, POOL_GEM.hi - (POOL_GEM.hi - POOL_GEM.lo) * v).toFixed(2);
}

// その年度の自校の成績（0〜100）。v2（2026-11-29 SHO決定 C案）:
//  リーグ（重み 0.5。SHO 2026-12-29: リーグとカップは五分五分）: 段（K1〜K6）を通した順位。K1 首位 100〜最下段の最下位 0 を段ごとに等間隔（段のあるリーグだけ。無ければ従来の組内順位）
//  カップ（重み 0.5）: 勝ち上がった回戦／全回戦の平方根（優勝は 100）。参加したカップの平均
//  どちらか片方だけ参加ならその点。昔の式（等分の平均）は 50 の学校が昇格して 2 位でも下がっていた（docs/design/gd-observe-2026-11-29.md）。
export const W_LEAGUE = 0.5;
// 全国選手権に出場した年度の大幅アップ（SHO 2026-12-29。数値は仮）: 通常の更新後 +add、ただし floor を下回らない。総体の全国は対象外。
export const NATIONAL_BOOST = { add: 15, floor: 40 };
export const wentNational = (state, year) => seasonCompetitions(state, year).some(c => c.code === 'national' && c.teams.includes(state.ownSchool));
export function leagueScore(c, own, tiers) {
  const n = c.table.length, i = c.table.findIndex(r => r[0] === own);
  if (i < 0 || n < 2) return null;
  const pos = i / (n - 1);
  return Number.isInteger(c.tier) && tiers > 1 ? 100 * (1 - (c.tier + pos) / tiers) : 100 * (1 - pos);
}
// その大会で自校が勝った試合数（PK 勝ちを含む）。部費の増額（clubIncome.js）も同じ数え方。
export const cupWins = (state, c) => {
  const own = state.ownSchool;
  return Object.values(state.matches)
    .filter(m => m.comp === c.id && m.res && (m.home === own || m.away === own) && (m.home === own ? m.res.h > m.res.a || (m.res.h === m.res.a && m.res.pk && m.res.pk[0] > m.res.pk[1]) : m.res.a > m.res.h || (m.res.h === m.res.a && m.res.pk && m.res.pk[1] > m.res.pk[0]))).length;
};
export const cupScore = (won, total) => Math.min(99, 100 * Math.sqrt(Math.max(0, won) / Math.max(1, total)));
// before: この日より前に終わる大会だけで数える（勧誘の入部判定。recruiting.js の intakeBasis）
export function seasonScore(state, year, before = Infinity) {
  const own = state.ownSchool, lg = [], cups = [], tiers = profileOfState(state)?.tiers?.length || 0;
  for (const c of seasonCompetitions(state, year)) {
    if (c.code==='invitation') continue;
    if (!c.teams.includes(own) || (before !== Infinity && c.plan?.days?.at(-1) >= before)) continue;
    if (c.kind === 'league') { const v = leagueScore(c, own, tiers); if (v !== null) lg.push(v); continue; }
    if (c.champion === own) { cups.push(100); continue; }
    const total = Math.max(1, Math.ceil(Math.log2(Math.max(2, c.teams.length))));
    cups.push(cupScore(cupWins(state, c), total));
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  if (lg.length && cups.length) return W_LEAGUE * avg(lg) + (1 - W_LEAGUE) * avg(cups);
  return lg.length ? avg(lg) : cups.length ? avg(cups) : null;
}
// 年度末の更新後の格（state は変えない）
export function nextStanding(state, year, before = Infinity) {
  const s = seasonScore(state, year, before), cur = standingOf(state);
  let v = s === null ? cur : +Math.min(100, Math.max(0, cur + (s - cur) * (s > cur ? UP : DOWN))).toFixed(1);
  if (wentNational(state, year)) v = +Math.min(100, Math.max(v + NATIONAL_BOOST.add, NATIONAL_BOOST.floor)).toFixed(1);
  if (before === Infinity) v = +Math.min(100, v + invitationResultPrize(state,year)).toFixed(1);
  return v;
}
// 年度末に格を更新する（state を直接書く。呼ぶ側が複製している）。
export function updateStanding(state, year) {
  return state.schools[state.ownSchool].rep.std = nextStanding(state, year);
}

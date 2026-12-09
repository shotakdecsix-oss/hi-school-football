// 採点（4.0〜10.0、0.5刻み）と監督の評価（設計書 6.3）。
import { EV } from '../../engine/consts.js';
import { HZ } from '../matchSession.js';
import { EVAL_MIN, EVAL_MAX, EVAL_RETURN, EVAL_GAIN, SUB_EVAL, CAMP_MATCH_EVAL, CHOICE } from './consts.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const BACK = ['CB', 'LB', 'RB', 'DM'];
// 90分あたりの「奪う＋インターセプト」の目安（これより多ければ加点、少なければ減点）
const DEF_BASE = { CB: 5, LB: 5, RB: 5, DM: 5, CM: 4, AM: 3, LW: 2.5, RW: 2.5, FW: 2 };
const FOUL_GOAL = 20 * HZ; // 反則からこの時間内の失点は「失点につながるファウル」

// 決定的場面の選択の良し悪し（B29）。d: 選んだ時刻から CHOICE.window 秒の主人公の統計の増え（goals・ast・shots・sot・pas・pasOk・disp・fouled）。
// 得点・アシスト・枠内シュートは良い。ボールを失う・パスの失敗・枠外のシュートは悪い。そうでなくパスが通った・ファウルをもらったら良い。何も起きなければ 0
export function choiceOutcome(d) {
  if (d.goals > 0 || d.ast > 0 || d.sot > 0) return 1;
  if (d.disp > 0 || d.pas > d.pasOk || d.shots > d.sot) return -1;
  return d.pasOk > 0 || d.fouled > 0 ? 1 : 0;
}
// 選択の良し悪しの差（良い − 悪い）
export const choiceNet = (choices = []) => choices.reduce((n, c) => n + c.out, 0);
// 採点の増減: 1回 ±CHOICE.rating、1試合 ±CHOICE.ratingCap まで
export const choiceRating = (choices) => clamp(choiceNet(choices) * CHOICE.rating, -CHOICE.ratingCap, CHOICE.ratingCap);
// 評価の増減: 差 × CHOICE.eval、±CHOICE.evalMax まで
export const choiceEval = (choices) => clamp(choiceNet(choices) * CHOICE.eval, -CHOICE.evalMax, CHOICE.evalMax);
// facts は judge.js の matchFacts。出場していなければ null。
export function rating(facts, position, requestOk) {
  const { stats, spell, min } = facts;
  if (!spell || min <= 0) return null;
  const share = Math.min(1, min / 90), back = BACK.includes(position);
  const def = (stats.tklW ?? 0) + (stats.int ?? 0);
  let r = 6;
  if (requestOk) r += 1;
  // 得点は1点+0.5・上限+1.5（FW の採点が高すぎたため。SHO 2026-12-02 案A）
  r += Math.min(1.5, (stats.goals ?? 0) * 0.5) + (stats.ast ?? 0) * 0.5;
  r += Math.min(0.5, (stats.xg ?? 0) * 0.5) + Math.min(0.5, (stats.key ?? 0) * 0.25);
  r += clamp((def - (DEF_BASE[position] ?? 3) * share) * (back ? 0.15 : 0.1), -0.5, 0.75);
  if ((stats.pas ?? 0) >= 5) r += clamp(((stats.pasOk ?? 0) / stats.pas - 0.85) * 4, -0.75, 0.5);
  // 勝敗は出ていた時間に比例して
  const [us, them] = facts.score;
  r += (us > them ? 0.3 : us < them ? -0.3 : 0) * share;
  if (back) r += facts.conceded.length ? -0.3 * Math.max(0, facts.conceded.length - share) : 0.5 * share;
  // 大きなミス
  const mine = (e) => e[2] === 0 && e[3] === spell.slot && facts.on(e[0]);
  if (facts.events.some((e) => e[1] === EV.CARD && e[4] >= 2 && mine(e))) r -= 1.5;
  if (facts.events.some((e) => e[1] === EV.FOUL && mine(e) && facts.goals.some((g) => g.team === 1 && g.t >= e[0] && g.t - e[0] <= FOUL_GOAL))) r -= 1;
  r -= (stats.og ?? 0) * 1;
  r += choiceRating(facts.choices); // 決定的場面の選択（B29）
  return clamp(Math.round(r * 2) / 2, 4, 10);
}
// 採点の内訳（再生で場面ごとに積み上げるため）。base + 全項目の合計 = rating() の丸める前の値（試験で一致を確認）。rating() 本体は変えない。
// 出場していなければ null。項目: request 要求・goals 得点・ast アシスト・xg 決定機・key キーパス・def 奪う・pass パス成功率・result 勝敗・back 失点（無失点）・card 退場・foul 失点につながるファウル・og オウンゴール・choice 選択
export function ratingParts(facts, position, requestOk) {
  const { stats, spell, min } = facts;
  if (!spell || min <= 0) return null;
  const share = Math.min(1, min / 90), back = BACK.includes(position);
  const def = (stats.tklW ?? 0) + (stats.int ?? 0), parts = {};
  parts.request = requestOk ? 1 : 0;
  parts.goals = Math.min(1.5, (stats.goals ?? 0) * 0.5);
  parts.ast = (stats.ast ?? 0) * 0.5;
  parts.xg = Math.min(0.5, (stats.xg ?? 0) * 0.5);
  parts.key = Math.min(0.5, (stats.key ?? 0) * 0.25);
  parts.def = clamp((def - (DEF_BASE[position] ?? 3) * share) * (back ? 0.15 : 0.1), -0.5, 0.75);
  parts.pass = (stats.pas ?? 0) >= 5 ? clamp(((stats.pasOk ?? 0) / stats.pas - 0.85) * 4, -0.75, 0.5) : 0;
  const [us, them] = facts.score;
  parts.result = (us > them ? 0.3 : us < them ? -0.3 : 0) * share;
  parts.back = back ? (facts.conceded.length ? -0.3 * Math.max(0, facts.conceded.length - share) : 0.5 * share) : 0;
  const mine = (e) => e[2] === 0 && e[3] === spell.slot && facts.on(e[0]);
  parts.card = facts.events.some((e) => e[1] === EV.CARD && e[4] >= 2 && mine(e)) ? -1.5 : 0;
  parts.foul = facts.events.some((e) => e[1] === EV.FOUL && mine(e) && facts.goals.some((g) => g.team === 1 && g.t >= e[0] && g.t - e[0] <= FOUL_GOAL)) ? -1 : 0;
  parts.og = -(stats.og ?? 0) * 1;
  parts.choice = choiceRating(facts.choices);
  return parts;
}
// 毎週の戻り: 立場の初期値との差の2割（差があれば最低1）
export function evalReturn(value, base) {
  const d = base - value;
  return d === 0 ? 0 : Math.sign(d) * Math.max(1, Math.round(Math.abs(d) * EVAL_RETURN));
}
// 出場した週の評価の変化。内訳と、変化の前後を返す。base は立場の初期値。
export function evaluate(before, base, { requestOk, seasonOk, rating: r, fruits, choices = [], half = false }) {
  const parts = {
    request: requestOk ? EVAL_GAIN.request : 0,
    season: seasonOk ? EVAL_GAIN.season : 0,
    rating: r >= 7 ? EVAL_GAIN.great : r >= 6 ? EVAL_GAIN.good : r <= 5 ? EVAL_GAIN.bad : 0,
    fruit: Math.min(EVAL_GAIN.fruitMax, fruits * EVAL_GAIN.fruit),
  };
  const choice = choiceEval(choices);
  if (choice) parts.choice = choice; // 選択が無い・差が 0 の週は項目を作らない（従来と同じ内訳）
  if (half) for (const k of Object.keys(parts)) if (parts[k] > 0) parts[k] = Math.ceil(parts[k] / 2); // スタイルを変えた直後は、増えが半分
  const raw = clamp(before + parts.request + parts.season + parts.rating + parts.fruit, EVAL_MIN, EVAL_MAX);
  parts.back = evalReturn(raw, base);
  return { before, after: clamp(raw + parts.back, EVAL_MIN, EVAL_MAX), parts };
}
// サブ組の試合の評価の変化（設計 §3）: 要求の達成 +5・採点7.0以上 +2・それ以外 0。下がらない。
// 上がるのは「立場の初期値 + 10」まで（サブ組の試合だけで主力にはなれない）。すでに上限を超えていれば変わらない。
export function evaluateSub(before, base, { requestOk, rating: r, choices = [], half = false }) {
  const parts = { request: requestOk ? SUB_EVAL.request : 0, great: r !== null && r >= SUB_EVAL.greatAt ? SUB_EVAL.great : 0 };
  const choice = choiceEval(choices);
  if (choice) parts.choice = choice; // 決定的場面の選択（B29）。合計が下がっても評価は下がらない（下の after）
  if (half) for (const k of Object.keys(parts)) parts[k] = Math.ceil(parts[k] / 2);
  const cap = Math.min(EVAL_MAX, base + SUB_EVAL.cap), gain = parts.request + parts.great + (parts.choice ?? 0);
  return { before, after: gain ? Math.max(before, Math.min(before + gain, cap)) : before, parts };
}
// キャンプ最終週の練習試合の評価: 採点 8以上 +3・7以上 +2・6以上 +1・それ以外 0（出ていなければ 0）。上限は立場の初期値 +10（下がらない）
export function campEval(before, base, r) {
  const gain = r === null ? 0 : (CAMP_MATCH_EVAL.find(([min]) => r >= min)?.[1] ?? 0), cap = Math.min(EVAL_MAX, base + SUB_EVAL.cap);
  return { before, after: gain ? Math.max(before, Math.min(before + gain, cap)) : before, gain };
}

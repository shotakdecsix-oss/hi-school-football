// 体力交代の提案（追H）。自校の出場中の選手の体力が 50% を切ったとき、控えの最上位を1組だけ返す純関数。
// 入力・frame・イベント・選手の情報を読むだけで、試合状態・入力・保存形式は変えない（結果は変わらない）。
import { EV } from '../engine/consts.js';
import { substitutionReadout } from './matchReadout.js';
import { positionScore, primaryPosition } from './players.js';
import { positionFactor, slotPositions } from './friendly.js';

export const FATIGUE_LIMIT = 0.5;            // 体力がこれを切った選手が対象（1=万全）
export const FATIGUE_COOLDOWN = 10 * 1200;   // 「あとで」のあと、同じ選手へ再提案しない時間（ゲーム内10分。1200tick=1分）
const HT_TOLERANCE = 3;

// 控えの適性と能力の点（大きいほど良い）。選んだ持ち場の位置での適性（positionFactor）を掛けた役割スコア。
export function benchScore(person, position) {
  if (!person?.play) return -Infinity;
  return positionScore(person, position) * positionFactor(person, position);
}

// 交代の機会（中断ごとに1回。ハーフタイム・延長前は数えない）をいくつ使ったか。負傷交代は数えない。
function usedOpportunities(input, events, now) {
  const breaks = events.filter(e => e[0] <= now && (e[1] === EV.HALF || e[1] === EV.ET)).map(e => e[0]);
  const ticks = new Set();
  for (const e of events) {
    if (e[0] > now || e[1] !== EV.SUB || e[2] !== 0 || e[5] !== 1 || e[6] === 1) continue;
    if (breaks.some(b => Math.abs(b - e[0]) <= HT_TOLERANCE)) continue;
    ticks.add(e[0]);
  }
  return ticks.size;
}

// dismissed: { 選手id: 「あとで」にした tick }。戻り値: null、または { slot, bench, outId, inId, percent, position, score }
export function fatigueSuggestion({ input, frame, events = [], persons = {}, dismissed = {} }) {
  if (!input || !frame || frame.half === 5 || frame.half < 2 || !frame.sta) return null; // 前半は出さない（SHO 2026-11-26）
  const now = frame.t, team = input.teams[0], inEt = frame.half >= 3;
  const data = substitutionReadout(input, frame, events, 0);
  const limit = input.rules.subs + (inEt ? 1 : 0);
  const pending = data.changes.filter(c => c.status === 'pending').length;
  const used = data.changes.filter(c => c.status !== 'failed').length;
  if (used >= limit) return null;
  const timesLimit = input.rules.subTimes + (inEt ? 1 : 0);
  if (pending === 0 && usedOpportunities(input, events, now) >= timesLimit) return null; // 予約済みなら同じ中断に入るので機会は増えない
  const positions = slotPositions(team.formation);
  const tired = data.current
    .filter(r => r.card !== 2 && !r.out && !r.pending && r.fitness && r.fitness.remaining < FATIGUE_LIMIT
      && !(dismissed[r.id] !== undefined && now - dismissed[r.id] < FATIGUE_COOLDOWN))
    .sort((a, b) => a.fitness.remaining - b.fitness.remaining || a.slot - b.slot);
  for (const out of tired) {
    const position = positions[out.slot], wantGK = out.slot === 0;
    const best = data.bench
      .filter(b => !b.used && b.card !== 2 && persons[b.id]?.play && (primaryPosition(persons[b.id]) === 'GK') === wantGK)
      .map(b => ({ b, score: benchScore(persons[b.id], position) }))
      .filter(x => Number.isFinite(x.score))
      .sort((x, y) => y.score - x.score || x.b.index - y.b.index)[0];
    if (best) return { slot: out.slot, bench: best.b.index, outId: out.id, inId: best.b.id, percent: out.fitness.percent, position, score: best.score };
  }
  return null;
}

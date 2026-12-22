import { EV, SP } from '../engine/consts.js';
import { isChance } from './matchReview.js';

// 試合の「見せ場」（ハイライト表示で見る場面）。選び方はここ1か所。決定機の基準は matchReview.js の CHANCE_XG と同じ（isChance を使う）。
// 場面が少ない試合でも10場面くらい（SHO 2026-12-22）: 前後半をそれぞれ HL_SLOTS 個（延長は前後半で1個ずつ）の時間帯に分ける。
// ・得点・決定機・PK（試合中・PK戦）・退場は全部見せる（決定機が多い試合は10場面を超える）。その時間帯はほかの攻撃の場面を足さない
// ・それ以外の時間帯は、いちばん惜しい場面を1つ: GKが防いだシュート > 枠外 > その他のシュート > コーナーキック（同じ順なら xG が大きいほう）
// ・怪我・交代（成功したもの）は時間帯の数とは別に見せる
// 試合の結果は変えない: 記録（events）を読むだけ。
const HZ = 20;
export const HL_BEFORE = 10 * HZ; // 見せ場の10秒前から見せる
export const HL_AFTER = 5 * HZ;   // 見せ場の5秒後まで見せる
export const HL_SLOTS = 5;        // 前半・後半それぞれの時間帯の数
const OUTCOME = 6 * HZ;           // シュートの結果（セーブ・枠外）を結び付ける長さ。時間帯の終わりからこれだけ先まで計算して選ぶ
export const HL_PERIOD_STOPS = { [EV.HALF]: true, [EV.ET]: true, [EV.PK]: true, [EV.FULL]: true }; // run() の停止指定（区間の終わり）

// 単独で見せ場になりうる出来事（得点・決定機・PK・退場・怪我・交代）。どれを実際に見せるかは planHighlights が決める
export function isHighlight(e) {
  switch (e[1]) {
    case EV.GOAL: case EV.PK: case EV.PKK: case EV.INJURY: return true;
    case EV.SHOT: return isChance(e) || e[7] === 2; // 試合中のPKは xG にかかわらず
    case EV.CARD: return e[4] === 2 || e[4] === 3;  // 退場（警告だけは見せ場にしない）
    case EV.SUB: return !!e[5];                      // 交代（できなかった分は除く）
    default: return false;
  }
}

// 時間帯に関係なく必ず見せて、その時間帯の「惜しい場面」の代わりになる出来事
const isMain = e => e[1] === EV.GOAL || e[1] === EV.PK || e[1] === EV.PKK || isChance(e) || e[1] === EV.SHOT && e[7] === 2 || e[1] === EV.CARD && (e[4] === 2 || e[4] === 3);

// 惜しい場面の順位（大きいほど先に選ぶ。0 = 候補にしない）
function nearMiss(events, i) {
  const e = events[i];
  if (e[1] === EV.RESTART) return e[2] === SP.CORNER ? 1 : 0;
  if (e[1] !== EV.SHOT) return 0;
  const xg = e[4] >= 0 && e[4] < 1 ? e[4] : 0;
  for (let j = i + 1; j < events.length && events[j][0] - e[0] <= OUTCOME; j++) {
    const type = events[j][1];
    if (type === EV.SAVE) return 4 + xg;
    if (type === EV.MISS) return 3 + xg;
    if (type === EV.SHOT) break;
  }
  return 2 + xg;
}

// t 時点まで計算した記録から、決まった見せ場を返す: { ticks（昇順）, known（この tick より前の見せ場はもう増えない）, limit（次に計算する先） }。
// done = 試合が終わった。同じ記録なら、どこから計算し直しても同じ。
export function planHighlights(events, rules, t, done = false) {
  const slots = [];
  let start = 0, period = 0, at = 0, open = null;
  while (!open) {
    const half = period < 2, n = half ? HL_SLOTS : 1, len = Math.floor((half ? rules.half : rules.et) * 60 * HZ / n);
    let brk = at;
    while (brk < events.length && !(events[brk][1] === EV.HALF || events[brk][1] === EV.ET || events[brk][1] === EV.PK || events[brk][1] === EV.FULL)) brk++;
    const last = brk < events.length ? events[brk] : null;
    for (let s = 0; s < n && !open; s++) {
      const from = s ? start + s * len : start, to = s < n - 1 ? start + (s + 1) * len : last ? last[0] + 1 : Infinity;
      const ready = done || (s < n - 1 ? t >= to + OUTCOME || !!last && last[0] < to : !!last);
      if (!ready) { open = { from, to: s < n - 1 ? to + OUTCOME : Infinity }; break; }
      const ids = [];
      while (at < brk && events[at][0] < to) ids.push(at++);
      slots.push(ids);
    }
    if (open || !last || last[1] === EV.PK || last[1] === EV.FULL) break;
    start = last[0]; period++; at = brk + 1;
  }
  const ticks = [];
  for (const ids of slots) {
    let main = false, best = -1, rank = 0;
    for (const i of ids) {
      const e = events[i];
      if (isMain(e)) main = true;
      if (isMain(e) || e[1] === EV.INJURY || e[1] === EV.SUB && e[5]) ticks.push(e[0]);
      const r = nearMiss(events, i);
      if (r > rank) { rank = r; best = i; }
    }
    if (!main && best >= 0) ticks.push(events[best][0]);
  }
  // PK戦（時間帯の外）と、区間の区切りより後ろに残った出来事は全部見せる
  if (!open) for (let i = at; i < events.length; i++) if (isHighlight(events[i]) && events[i][1] !== EV.SHOT) ticks.push(events[i][0]);
  ticks.sort((a, b) => a - b);
  const known = open ? open.from : done ? Infinity : t;
  return { ticks: ticks.filter(x => x < known), known, limit: open ? open.to : Infinity };
}

// 終わった試合の見せ場の時刻（tick）の昇順。
export const highlightTicks = (events, rules) => planHighlights(events, rules, Infinity, true).ticks;

// 近い見せ場はつなげた区間にする: [{ from, to }]。from は 0 より前にならない。
export function mergeWindows(ticks, before = HL_BEFORE, after = HL_AFTER) {
  const out = [];
  for (const t of ticks) {
    const from = Math.max(0, t - before), to = t + after, last = out.at(-1);
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}

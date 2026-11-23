// 試合の実行tickを、各区間の追加時間を分けた表示へ変換する。
const MINUTE = 1200;
const plain = ticks => `${Math.floor(ticks / MINUTE)}:${String(Math.floor(ticks / 20) % 60).padStart(2, '0')}`;
function periodAt(events, tick) {
  let half = 1, start = 0;
  for (const e of events) {
    if (e[0] >= tick) break;
    if (e[1] === 4) { half = half === 1 ? 2 : 4; start = e[0]; }
    if (e[1] === 7) { half = 3; start = e[0]; }
    if (e[1] === 8) return { half: 5, start: e[0] };
  }
  return { half, start };
}
export function matchTimeLabel(rules, events, tick, frame = null) {
  // 終了後はエンジンが次区間用にSHIFTを確定済み。最終区間の開始はログを使う。
  if (events.some(e => e[1] === 5 && e[0] <= tick)) frame = null;
  const period = periodAt(events, tick), half = frame?.half || period.half;
  if (half === 5) return 'PK戦';
  const duration = (half <= 2 ? rules.half : rules.et) * MINUTE;
  const base = half === 1 ? 0 : half === 2 ? rules.half : 2 * rules.half + (half === 4 ? rules.et : 0);
  // pendは前の区間で延びた分も含む。内部のF/Nは使わない。
  const start = frame?.pend > 0 ? frame.pend - duration : period.start;
  const elapsed = Math.max(0, tick - start);
  const overtime = Math.floor(elapsed / 20) - duration / 20;
  return overtime > 0 || overtime === 0 && frame?.added > 0
    ? `${base + duration / MINUTE}+${plain(elapsed - duration)}` : plain(base * MINUTE + elapsed);
}

export function sentOffSlots(events, tick, team = 0) {
  return [...new Set(events.filter(e => e[0] <= tick && e[2] === team && (e[1] === 14 && (e[4] === 2 || e[4] === 3) || e[1] === 17 && e[5] === 2)).map(e => e[3] - team * 11))];
}

// 指定分も表示時計に合わせる。未来の区間の開始tickは、その区間へ入ってから確定する。
export function matchTargetTick(rules, frame, minute) {
  if (!frame || frame.half === 5) return Infinity;
  const half = frame.half, duration = half <= 2 ? rules.half : rules.et;
  const base = half === 1 ? 0 : half === 2 ? rules.half : 2 * rules.half + (half === 4 ? rules.et : 0);
  if (minute < base) return 0;
  if (minute > base + duration && frame.t >= frame.pend) return Infinity;
  const start = frame.pend - duration * MINUTE;
  return start + (minute - base) * MINUTE;
}

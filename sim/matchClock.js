// 試合の実行tickを、中継の表示へ変換する（B47）。通し 0:00〜（ハーフ長はその試合の規定）、追加時間は「45:00 +1:23」、延長は続きから。表示だけで、試合の進み方は変えない。
// 観戦画面・サクセスの試合・実況・得点表示は、すべてこの関数を使う。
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
    ? `${base + duration / MINUTE}:00 +${plain(elapsed - duration)}` : plain(base * MINUTE + elapsed);
}

// 区間の名前。延長突入・PK戦が時計だけでは分からない、というSHOの指摘。
const PERIOD_NAMES = { 1: '前半', 2: '後半', 3: '延長前半', 4: '延長後半', 5: 'PK戦' };
export function matchPeriodName(events, tick, frame = null) {
  if (events.some(e => e[1] === 5 && e[0] <= tick)) frame = null; // matchTimeLabel と同じ（終了後は記録から）
  return PERIOD_NAMES[frame?.half || periodAt(events, tick).half] || '';
}
// 時計つきの表示。PK戦は時計がないので名前だけ。
export function matchClockLabel(rules, events, tick, frame = null) {
  const name = matchPeriodName(events, tick, frame), time = matchTimeLabel(rules, events, tick, frame);
  return name === 'PK戦' ? name : `${time}（${name}）`;
}

// 観戦画面の時計用: 「前半 12:30（45分ハーフ）」「前半 45:00 +2:10（45分ハーフ）」「延長前半 95:00（延長15分）」。PK戦は名前だけ。
export function matchClockLong(rules, events, tick, frame = null) {
  const name = matchPeriodName(events, tick, frame);
  if (name === 'PK戦') return name;
  const time = matchTimeLabel(rules, events, tick, frame);
  const len = name.startsWith('延長') ? `延長${rules.et}分` : `${rules.half}分ハーフ`;
  return `${name} ${time}（${len}）`;
}

// PK戦の1本ごとの結果。[自校側の列, 相手側の列]。1=入った 0=外れ 2=GKが止めた（表示は入った○・入らない×）。
export function pkKicks(events, tick = Infinity) {
  const kicks = [[], []];
  for (const e of events) if (e[1] === 9 && e[0] <= tick && (e[2] === 0 || e[2] === 1)) kicks[e[2]].push(e[4]);
  return kicks;
}

// 延長戦・PK戦に入った切れ目（短いバナーを出す対象）。[tick, 文言]
export function periodBreaks(events, tick = Infinity) {
  return events.filter(e => (e[1] === 7 || e[1] === 8) && e[0] <= tick).map(e => [e[0], e[1] === 7 ? '延長戦に入ります' : 'PK戦に入ります']);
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

// 観戦で、動きの少ない時間（止まっている間・中盤のパス回し）を飛ばすための区間の選び方（B236）。表示だけで、試合の中身は変えない。
// 別の試合（先読み用）を進めて記録とボールの位置を読み、見せる区間を作る。表示中の試合には未来の記録を混ぜない。
import { createMatch, restore, snapshot, run } from '../engine/match.js';
import { EV, SP, PHASE, I, F_B } from '../engine/consts.js';

const HZ = 20;
// 長さは tick。zone = ゴール側とみなすボールの位置（中央から何m）。実時間の目安（×5・チャンス×2で約10分）に合わせて決めた値
export const SKIP = {
  zone: 35, step: 10,            // 0.5秒ごとにボールの位置を見る
  before: 3 * HZ, after: 2 * HZ, // ゴール側でのプレーの前後
  min: 5 * HZ,                   // これより短い空きは飛ばさない（画面がちらつくため）
};
const PRE_MAX = 10 * HZ; // key() の前側の最大。これより前の区間はもう増えない
const SCAN = 6000;       // 1回に飛ばす（＝先読みする）上限

// 出来事の前後に見せる長さ [前, 後]。null = 出来事だけでは見せない
function key(e) {
  switch (e[1]) {
    case EV.GOAL: return [PRE_MAX, 4 * HZ];
    case EV.SHOT: return [7 * HZ, 3 * HZ];
    case EV.PKK: case EV.CARD: case EV.INJURY: return [3 * HZ, 3 * HZ];
    case EV.RESTART: return e[2] === SP.CORNER || e[2] === SP.PEN || e[2] === SP.DFK ? [2 * HZ, 5 * HZ] : null;
    case EV.HALF: case EV.ET: case EV.PK: case EV.FULL: return [3 * HZ, 3 * HZ];
    default: return null;
  }
}

// 区間 [from, to] を、昇順で重ならない list に足す。
function add(list, from, to) {
  let i = list.length;
  while (i && list[i - 1][1] >= from) i--;
  for (const [a, b] of list.splice(i)) { from = Math.min(from, a); to = Math.max(to, b); }
  list.push([from, to]);
}

export class WatchSkip {
  constructor(input, match) {
    this.m = createMatch(input);
    restore(this.m, snapshot(match));
    this.seen = this.m.log.length;
    this.keep = [];
    add(this.keep, this.m.t, this.m.t + 5 * HZ); // 開始・再開の直後は見せる
    this.done = this.m.N[I.PHASE] === PHASE.END;
  }
  step() {
    const m = this.m, t = m.t;
    run(m, t + SKIP.step);
    for (; this.seen < m.log.length; this.seen++) {
      const e = m.log[this.seen], k = key(e);
      if (k) add(this.keep, e[0] - k[0], e[0] + k[1]);
    }
    const phase = m.N[I.PHASE];
    if (phase === PHASE.PK || phase === PHASE.LIVE && Math.abs(m.F[F_B]) >= SKIP.zone) add(this.keep, m.t - SKIP.before, m.t + SKIP.after);
    this.done = phase === PHASE.END || m.t === t;
  }
  // t の時点でどう進めるか: { to }（to まで飛ばす）か { end }（end まで見せる）。
  next(t) {
    for (;;) {
      const known = this.done ? Infinity : this.m.t - PRE_MAX; // この tick より前の区間はもう増えない
      const r = this.keep.find(x => x[1] > t);
      if (r && r[0] - t < SKIP.min) return { end: r[1] };
      if (r && r[0] <= known) return { to: r[0] };
      if (!r && this.done) return { end: Infinity };
      if (known - t >= SCAN) return { to: known };
      this.step();
    }
  }
}

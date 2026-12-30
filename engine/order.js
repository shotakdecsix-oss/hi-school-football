// E4-b: オフザボールの指示 order（docs/design/b29-choice-api.md「E4-b の追加」）。
// changes の { t, k, type:'order', slot, act, x?, y?, j?, dur }。t（tick）から dur tick の間、チームkの持ち場 slot（1〜10）の行き先・寄せる相手を置き換える。
// 有効かどうかは changes と m.t だけで毎回決まる（状態を持たない。snapshot/restore・再生で同じ）。order が無い試合は何も変わらない（m.ochg が空）。
import { HL, HW } from './consts.js';
export const ORDER_ACTS = ['run', 'behind', 'request', 'press', 'mark', 'back', 'move'];
export const ORDER_DUR = 80, ORDER_DUR_MAX = 400; // 既定は約4秒（20 tick = 1秒）。上限は20秒
export const REQ_B = 0.02; // 「要求」: 持っている味方のパスの価値に足す加点（decide.js のパスの価値 V と同じ尺度。実行と見込みで同じ値を使う）
export const BEHIND_D = 4, BEHIND_W = 0.55; // 「裏へ抜ける」: 相手の最終ラインより BEHIND_D m 先（ゴールライン手前 3m まで）・左右は ±BEHIND_W×ピッチ半幅
export const BACK_D = 6; // 「戻る」: ボールより BACK_D m 以上自陣側（自分の持ち場がそれより前なら下げる）

export function orderCheck(c) {
  const bad = (why) => { throw new Error('order の ' + why + ': ' + JSON.stringify(c)); };
  if (!(c.k === 0 || c.k === 1) || !Number.isInteger(c.slot) || c.slot < 1 || c.slot > 10) bad('k は 0/1・slot は 1〜10（GK は対象外）');
  if (!Number.isInteger(c.t) || c.t < 0) bad('t は 0 以上の整数');
  if (!ORDER_ACTS.includes(c.act)) bad('act は ' + ORDER_ACTS.join('|'));
  if (!Number.isInteger(c.dur) || c.dur < 1 || c.dur > ORDER_DUR_MAX) bad('dur は 1〜' + ORDER_DUR_MAX + ' の整数（tick）');
  const has = (n) => c[n] !== undefined;
  if (c.act === 'run' || c.act === 'move') {
    if (typeof c.x !== 'number' || typeof c.y !== 'number' || !(Math.abs(c.x) <= HL) || !(Math.abs(c.y) <= HW)) bad(c.act + ' は x（±' + HL + '）・y（±' + HW + '）が要る（ピッチの座標 m）');
    if (has('j')) bad(c.act + ' に j は付けられない');
  } else if (c.act === 'behind') {
    if (!Number.isInteger(c.j) || c.j < 0 || c.j > 2) bad('behind は j が要る（0=左・1=中・2=右。攻める向きから見た左右）');
    if (has('x') || has('y')) bad('behind に x・y は付けられない');
  } else if (c.act === 'mark') {
    if (!Number.isInteger(c.j) || c.j < 0 || c.j > 10) bad('mark は j が要る（相手の持ち場 0〜10）');
    if (has('x') || has('y')) bad('mark に x・y は付けられない');
  } else if (has('x') || has('y') || has('j')) bad(c.act + ' に x・y・j は付けられない');
}

// 選手 i（0〜21）にいま効いている order（無ければ null）。同じ選手の order が重なれば、あとから始まったものが効く
export function activeOrder(m, i) {
  const c = m.ochg, k = i >= 11 ? 1 : 0, s = i - k * 11;
  for (let u = c.length - 1; u >= 0; u--) { const o = c[u]; if (o.t <= m.t && m.t < o.t + o.dur && o.k === k && o.slot === s) return o; }
  return null;
}
// チーム k で、いま order が効く（持ち方が合う）持ち場のビット（役割の割り当てを作り直す合図に使う）。att=k が持っている局面・own=ボールを持つ選手（いなければ -1）。
// 走り込む・裏へ・要求は味方が持つとき（要求は持ち主がいるとき）、寄せる・マーク・戻るは相手が持つとき。合わない指示は何も変えない（割り当ての作り直しも起こさない）
export function orderMask(m, k, att, own) {
  let b = 0; const c = m.ochg;
  for (let u = 0; u < c.length; u++) {
    const o = c[u]; if (o.k !== k || o.t > m.t || m.t >= o.t + o.dur) continue;
    if (o.act === 'run' || o.act === 'behind' ? att : o.act === 'request' ? att && own >= 0 : !att) b |= 1 << o.slot;
  }
  return b;
}
// パスの価値への加点（パスを出す側から見て、受け手 j が「要求」中なら REQ_B）
export function reqBonus(m, j) { const o = activeOrder(m, j); return o && o.act === 'request' ? REQ_B : 0; }

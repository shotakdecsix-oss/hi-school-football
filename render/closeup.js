// 寄りの演出のカメラ（見た目だけ。試合の結果・時計には影響しない）。
// - 観戦中: シュートの少し前から、蹴る選手の斜め後ろへ寄って、球がゴールへ向かうのを見せる（自動・中継カメラで、ゆっくり見ているときだけ）。
// - ゴールのリプレイ: シュートは横の寄りで蹴り足を見せ、蹴った後は斜め後ろから球を追う。
// 返す形は view3d.js の見せ場のカメラ（celebrate.js）と同じ {id,px,py,pz,lx,ly,lz,fov}。id が変わると一気に切り替える。
export const CLOSE = {
  LEAD: 5,       // 観戦: シュートの何 tick 前から寄るか
  SEC: 1.6,      // 観戦: 寄っている時間（実時間の秒）
  COOL: 3,       // 観戦: 次に寄るまで空ける秒
  RATE: 2.6,     // 観戦: 試合の速さ（実時間の何倍か）がこれ以下のときだけ
  RP_PRE: 20, RP_HOLD: 3, RP_POST: 14, // リプレイ: シュートの何 tick 前から横の寄り・何 tick 後に後ろへ・ゴールの何 tick 後まで
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// s = 蹴る選手の位置、ゴールの向き u（単位）と、それに直角で中継カメラの側 n
export function shotFrame(x, z, HL) {
  const gx = x >= 0 ? HL : -HL, L = Math.hypot(gx - x, z) || 1, ux = (gx - x) / L, uz = -z / L;
  let nx = -uz, nz = ux; if (nz < 0) { nx = -nx; nz = -nz; }
  return { x, z, ux, uz, nx, nz };
}
// 縦長の画面では引く
const wide = (aspect) => clamp(1.3 / aspect, 1, 1.6);
export function rearShot(f, ball, a, aspect, HL, HW) {
  const k = wide(aspect);
  return {
    id: 11, fov: 42,
    px: clamp(f.x - f.ux * 4.4 * k + f.nx * 2.4 * k, -HL - 4, HL + 4), py: 2.1 + 0.8 * k + (f.up ? 2 : 0), pz: clamp(f.z - f.uz * 4.4 * k + f.nz * 2.4 * k, -HW - 3, HW + 3), // 手前の選手の上から見る
    lx: f.x + (ball.x - f.x) * a, ly: 0.9, lz: f.z + (ball.z - f.z) * a,
  };
}
// 蹴る選手を隠す人が少ない側を選ぶ（others = 他の選手の位置 [{x,z}]）。同じなら中継カメラの側
export function clearSide(f, others) {
  const blocked = (sg) => { // 横の寄り（n の方向）と斜め後ろ（-u×5 + n×2.6）の視線の近くにいる人数
    let n = 0;
    for (const [cx, cz] of [[f.nx * sg * 5, f.nz * sg * 5], [-f.ux * 5 + f.nx * sg * 2.6, -f.uz * 5 + f.nz * sg * 2.6]]) {
      const L = Math.hypot(cx, cz);
      for (const o of others) { const dx = o.x - f.x, dz = o.z - f.z, along = (dx * cx + dz * cz) / L; if (along > 0.3 && along < L && Math.abs(dx * cz - dz * cx) / L < 1.1) n++; }
    }
    return n;
  };
  if (blocked(-1) < blocked(1)) { f.nx = -f.nx; f.nz = -f.nz; }
  // それでも斜め後ろの視線に人がいるとき（混戦）は、後ろからの寄りを高くして頭越しに見る
  const cx = -f.ux * 4.4 + f.nx * 2.4, cz = -f.uz * 4.4 + f.nz * 2.4, L = Math.hypot(cx, cz);
  f.up = others.some((o) => { const dx = o.x - f.x, dz = o.z - f.z, along = (dx * cx + dz * cz) / L; return along > 0.6 && along < L + 1 && Math.abs(dx * cz - dz * cx) / L < 1.6; });
  return f;
}
export function sideShot(f, me, ball, aspect, HL, HW) {
  const k = wide(aspect);
  // 見る点は蹴る選手。球の側へは 0.8m まで（縦長の画面でも選手が外れないように。蹴る前の球は遠くにあることがある）
  const bx = ball.x - me.x, bz = ball.z - me.z, a = Math.min(0.3, 0.8 / (Math.hypot(bx, bz) || 1));
  return {
    id: 12, fov: 36, follow: true, // follow: 走る選手から遅れないよう、なめらかにせず毎コマ合わせる
    px: clamp(me.x + f.nx * 5 * k + f.ux * 0.6, -HL - 4, HL + 4), py: 1.5, pz: clamp(me.z + f.nz * 5 * k + f.uz * 0.6, -HW - 3, HW + 3),
    lx: me.x + bx * a, ly: 0.8, lz: me.z + bz * a,
  };
}

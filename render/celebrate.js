// ゴール直後の見せ場（描画だけ。エンジンの位置は変えない）。得点者は角へ走り、味方は集まる。失点側はその場で落ち込む。
export const CEL_S = 5.0; // 秒（実時間）。最後の BACK 秒でエンジンの位置へ戻す
// 「GOAL!!」の表示（0.9秒後に出て2.8秒: ui/goalTiming.js・matchFxScenes.js）が消えてから始める
export const CEL_DELAY = 3.7;
const BACK = 0.7, RUN = 2.1;
export function createCelebration(HL, HW) {
  let c = null;
  const at = (k, t) => { // 選手 k の、見せ場の t 秒の位置
    const a = c.from[k], b = c.to[k];
    if (!b) return a;
    const u = Math.min(1, Math.max(0, (t - b.d0) / b.dur)), e = u * u * (3 - 2 * u);
    return [a[0] + (b.x - a[0]) * e, a[1] + (b.z - a[1]) * e];
  };
  return {
    get on() { return !!c && c.t >= 0; },
    get scorer() { return c ? c.scorer : -1; },
    stop() { c = null; },
    // pos: 全員の位置 [x,z]・mates: 得点側の外野手（近い順）・losers: 失点側
    start(scorer, mates, losers, pos) {
      const s = pos[scorer], ex = s[0] >= 0 ? 1 : -1, ez = s[1] >= 0 ? 1 : -1;
      const dx = ex * (HL - 4) - s[0], dz = ez * (HW - 8) - s[1], L = Math.hypot(dx, dz) || 1, d = Math.min(L, 13);
      const end = [s[0] + dx / L * d, s[1] + dz / L * d], to = [], from = pos.map((p) => p.slice());
      to[scorer] = { x: end[0], z: end[1], d0: 0.15, dur: RUN };
      mates.forEach((k, n) => {
        const ang = Math.atan2(-end[1], -end[0]) + (n % 2 ? 1 : -1) * (0.9 + 0.45 * Math.floor(n / 2)), r = 1.15 + 0.35 * Math.floor(n / 2);
        const x = end[0] + Math.cos(ang) * r, z = end[1] + Math.sin(ang) * r, far = Math.hypot(x - from[k][0], z - from[k][1]);
        to[k] = { x, z, d0: 0.35 + n * 0.12, dur: Math.min(2.8, Math.max(0.8, far / 7)) };
      });
      // 寄りのカメラと得点者の間に相手が重ならない向きを選ぶ（途中で切り替わらないよう、始めに1回）
      const base = Math.atan2(-end[1], -end[0]);
      const path = [0, 0.33, 0.66, 1].map((f) => [s[0] + (end[0] - s[0]) * f, s[1] + (end[1] - s[1]) * f]); // 走る道のり全体で確かめる
      const clear = (a) => path.every(([ox, oz]) => losers.every((k) => { const rx = from[k][0] - ox, rz = from[k][1] - oz, u = rx * Math.cos(a) + rz * Math.sin(a); return u < 0.5 || u > 8 || Math.abs(rz * Math.cos(a) - rx * Math.sin(a)) > 1.2; }));
      const view = [0, 0.5, -0.5, 1, -1, 1.5, -1.5].map((d) => base + d).find(clear) ?? base;
      c = { t: -CEL_DELAY, scorer, from, to, end, mates, losers: new Set(losers), view };
    },
    step(dt) { if (c && (c.t += dt) >= CEL_S) c = null; },
    // エンジンの位置 (x,z) を見せ場の位置へ置き換える。対象外は null
    place(k, x, z) {
      if (!c || c.t < 0 || !(k === c.scorer || c.losers.has(k) || c.to[k])) return null;
      const w = Math.min(1, (CEL_S - c.t) / BACK), p = at(k, c.t), q = at(k, c.t - 0.06);
      const vx = (p[0] - q[0]) / 0.06 * w, vz = (p[1] - q[1]) / 0.06 * w, spd = Math.hypot(vx, vz);
      let h = null;
      if (w >= 1) {
        if (spd > 0.6) h = Math.atan2(vz, vx);
        else if (k === c.scorer) h = Math.atan2(-c.end[1], -c.end[0]); // ピッチの内側（カメラ）を向く
        else if (c.to[k]) h = Math.atan2(c.end[1] - p[1], c.end[0] - p[0]);
        else h = Math.atan2(-p[1], -p[0]); // 失点側はピッチの内側を向く
      }
      return { x: x + (p[0] - x) * w, z: z + (p[1] - z) * w, vx, vz, spd, h };
    },
    // 得点者に寄るカメラ（ピッチの内側から）
    camera() {
      if (!c || c.t < 0 || c.t > CEL_S - BACK) return null;
      const gk = [...c.losers].find((k) => k % 11 === 0);
      if (c.t > 2.9 && gk !== undefined) { // 後半は失点側（GK）の落胆へ切り替える
        const g = c.from[gk], D = Math.hypot(g[0], g[1]) || 1, ux = -g[0] / D, uz = -g[1] / D; // 正面（ピッチの内側）から少し斜めに
        return { id: 2, px: g[0] + ux * 3.4 - uz * 1.6, py: 1.3, pz: g[1] + uz * 3.4 + ux * 1.6, lx: g[0], ly: 0.6, lz: g[1], fov: 40 };
      }
      const p = at(c.scorer, c.t), near = 7 - 1.8 * Math.min(1, c.t / 3);
      return { id: 1, px: p[0] + Math.cos(c.view) * near, py: 3.1, pz: p[1] + Math.sin(c.view) * near, lx: p[0], ly: 1.0, lz: p[1], fov: 42 };
    },
  };
}

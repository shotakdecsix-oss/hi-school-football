// GKの動きの測定（v41）。  node tools/gkmove.js [試合数=20] [最初の種=1]
// 枠内（直線で延長してゴールの幅に入る）のシュートごとに、撃たれた瞬間の GK の位置と、球がゴールラインへ来る場所（直線近似）を取り、
//   動き出しの遅れ（GK が 1.5m/s 以上で動き出すまでの tick）・正面（横のずれ 1m 未満）のシュートで GK が横へ 1.5m 以上動いた割合・
//   球が着くまでに GK が必要な横のずれの何割を詰めたか・結果（ゴール・セーブ）を、距離帯・必要なずれの帯ごとに出す。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const C = await import(R + 'engine/consts.js');
const { I, F_B, EV, HL, GOAL_HW, dirOf } = C;
const n = +process.argv[2] || 20, seed0 = +process.argv[3] || 1;
const rows = [];
for (let s = 0; s < n; s++) {
  const m = createMatch(sampleInput(seed0 + s, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, percept: 1 })); const { N, F, px, py } = m;
  let cur = null, lastSt = -1, li = 0;
  while (stepMatch(m)) {
    if (N[I.SHOTK] >= 0 && N[I.SHOTT] !== lastSt && m.t - N[I.SHOTT] <= 1) { // 新しいシュート
      lastSt = N[I.SHOTT]; const k = N[I.SHOTK], dk = 1 - k, g = dk * 11, dir = dirOf(N, dk), gx = -dir * HL;
      const bx = F[F_B], by = F[F_B + 1], vx = F[F_B + 3], vy = F[F_B + 4];
      if (vx * dir < -3) { const tt = (gx - bx) / vx, yc = by + vy * tt; // 直線近似でゴールラインへ着く時間・場所
        cur = (Math.abs(yc) < GOAL_HW + 0.3 && tt > 0 && tt < 3) ? { g, gx, yc, tt, D: Math.abs(gx - bx), y0: py[g], x0: px[g], t0: m.t, dly: -1, maxMove: 0, close: 1e9, res: 'none', side: 0, v: Math.sqrt(vx * vx + vy * vy) } : null; }
      else cur = null;
    }
    if (cur) {
      const el = (m.t - cur.t0) / 20, dy = py[cur.g] - cur.y0, dx = px[cur.g] - cur.x0, mv = Math.sqrt(dx * dx + dy * dy);
      if (cur.dly < 0 && mv > 0.25) cur.dly = m.t - cur.t0;
      cur.maxMove = Math.max(cur.maxMove, Math.abs(dy)); cur.side = dy;
      const d = Math.abs(py[cur.g] - cur.yc); if (el <= cur.tt + 0.05) cur.fin = d; // 着く時間までの GK と着点の横の距離（最後の値）
      if (el > cur.tt + 0.3 || N[I.SHOTK] < 0) { // 終わり
        for (; li < m.log.length; li++) { const e = m.log[li]; if (e[0] >= cur.t0 && (e[1] === EV.GOAL || e[1] === EV.SAVE)) { cur.res = e[1] === EV.GOAL ? 'goal' : 'save'; } }
        rows.push(cur); cur = null; }
    }
    while (li < m.log.length && !cur) li++;
  }
}
const f = (x, d = 2) => (Math.round(x * 10 ** d) / 10 ** d);
const grp = (name, p) => { const r = rows.filter(p); if (!r.length) return; const dl = r.filter((x) => x.dly >= 0), g = r.filter((x) => x.res === 'goal').length, sv = r.filter((x) => x.res === 'save').length;
  const need = r.map((x) => Math.abs(x.yc - x.y0)), cl = r.map((x) => x.fin === undefined ? 0 : x.fin);
  console.log(`${name.padEnd(22)} n=${String(r.length).padStart(5)} 動き出し遅れ ${f(dl.reduce((a, x) => a + x.dly, 0) / Math.max(1, dl.length), 1)}tick(未動 ${r.length - dl.length}) 必要ずれ平均 ${f(need.reduce((a, b) => a + b, 0) / r.length)}m 着く時の残り ${f(cl.reduce((a, b) => a + b, 0) / r.length)}m 横へ1.5m以上動いた ${f(r.filter((x) => x.maxMove > 1.5).length / r.length)} ゴール ${f(g / r.length)} セーブ ${f(sv / r.length)}`); };
console.log(`試合 ${n}（種 ${seed0}〜）枠内のシュート ${rows.length}（1試合 ${f(rows.length / n, 1)}）`);
grp('全部', () => true);
grp('正面(必要ずれ<1m)', (x) => Math.abs(x.yc - x.y0) < 1);
grp('ずれ1〜2.5m', (x) => { const d = Math.abs(x.yc - x.y0); return d >= 1 && d < 2.5; });
grp('ずれ2.5m以上', (x) => Math.abs(x.yc - x.y0) >= 2.5);
grp('距離<12m', (x) => x.D < 12); grp('距離12〜20m', (x) => x.D >= 12 && x.D < 20); grp('距離20m以上', (x) => x.D >= 20);
grp('速い(>18m/s)', (x) => x.v > 18); grp('遅い(<=18m/s)', (x) => x.v <= 18);
{ const t = rows.map((x) => x.tt).sort((a, b) => a - b), q = (p) => f(t[Math.floor(p * (t.length - 1))]); console.log(`球がゴールラインへ着くまでの秒（直線近似）: 10% ${q(0.1)} 25% ${q(0.25)} 中央 ${q(0.5)} 75% ${q(0.75)} 90% ${q(0.9)}`); }
{ const r = rows.filter((x) => Math.abs(x.yc - x.y0) >= 1.5), cov = r.map((x) => { const need = Math.abs(x.yc - x.y0); return Math.max(0, Math.min(1, (need - (x.fin === undefined ? need : x.fin)) / need)); });
  console.log(`必要ずれ1.5m以上 ${r.length}本: 詰めた割合の平均 ${f(cov.reduce((a, b) => a + b, 0) / cov.length)}・着く時に着点から1m以内 ${f(r.filter((x) => x.fin !== undefined && x.fin < 1).length / r.length)}・未動 ${f(r.filter((x) => x.dly < 0).length / r.length)}`); }

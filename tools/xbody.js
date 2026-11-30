// 試作の測定: 窓の中の味方パスが相手の体を抜ける頻度。node tools/xbody.js 試合数 'xproto JSON' [seed0]
//   抜け = 球（高さ1.8m未満）がパスのまま相手の中心から 0.35m 未満を通った（パス1本・相手1人につき1回）。near は 0.8m 未満（通常なら足が届く）
import { createMatch, stepMatch, frame } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { RULES } from '../data/rules.js';
import { I, F_B, NP } from '../engine/consts.js';
const n = +process.argv[2], spec = JSON.parse(process.argv[3]), s0 = +(process.argv[4] || 8000);
let wins = 0, pass = 0, body = 0, near = 0, bodyPass = 0, moved = 0, jump = 0, maxJ = 0;
for (let g = 0; g < n; g++) {
  const k = g & 1, inp = sampleInput(s0 + g, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
  inp.xproto = { ...spec, team: k };
  const m = createMatch(inp); let seen = new Set(), key = -1, was = false;
  while (m.N[I.PHASE] !== 2) {
    const t0 = m.t, ax = m.F[F_B], ay = m.F[F_B + 1];
    const on = m.xon, rcv = m.N[I.RECV], pk = m.N[I.PASSK], kt = m.N[I.KICKT];
    const px = Float64Array.from(m.px), py = Float64Array.from(m.py);
    stepMatch(m); if (m.t === t0) break;
    if (m.xon >= 0 && !was) wins++; was = m.xon >= 0;
    const live = on === k && rcv >= 0 && pk === k && m.N[I.RECV] >= 0 && m.N[I.KICKT] === kt && m.N[I.SHOTK] < 0 && (spec.axis !== 'C' || m.xmem[rcv]);
    if (!live) continue;
    if (kt !== key) { key = kt; pass++; seen = new Set(); }
    const bx = m.F[F_B], by = m.F[F_B + 1], bz = m.F[F_B + 2];
    if (bz >= 1.8) continue;
    const ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey;
    for (let j = (1 - k) * 11; j < (1 - k) * 11 + 11; j++) {
      let s = ee > 1e-9 ? ((m.px[j] - ax) * ex + (m.py[j] - ay) * ey) / ee : 1; s = s < 0 ? 0 : s > 1 ? 1 : s;
      const d = Math.hypot(ax + ex * s - m.px[j], ay + ey * s - m.py[j]);
      if (d < 0.35 && !seen.has('b' + j)) { if (![...seen].some((q) => q[0] === 'b')) bodyPass++; seen.add('b' + j); body++; }
      if (d < 0.8 && !seen.has('n' + j)) { seen.add('n' + j); near++; }
      // 1tick の移動が走る速さ（最大 0.45m/tick）を超える＝瞬間移動に見える
      const mv = Math.hypot(m.px[j] - px[j], m.py[j] - py[j]); if (mv > maxJ) maxJ = mv; if (mv > 0.6) jump++;
    }
  }
}
const r = (v) => +(v / n).toFixed(2);
console.log(JSON.stringify({ spec, n, win: r(wins), pass: r(pass), passBody: r(bodyPass), body: r(body), near: r(near), bodyPct: +(100 * bodyPass / (pass || 1)).toFixed(1), jump: r(jump), maxJ: +maxJ.toFixed(2) }));

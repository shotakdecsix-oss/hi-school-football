// 線の到達・ズレ・見込み。node tools/linefid.mjs 場面数 最初の種 能力
import { scenes, mk, SH, carry, choiceEval } from './linelab.mjs';
const [n, s0, ab] = process.argv.slice(2).map(Number), A = {}, P = {}, F = { l4: [[0, 0], [4, 0]], l8: [[0, 0], [8, 0]], ...SH };
const ANG = [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.4, -1.4], B = [0, 1.2, -1.2];
let c = 0;
const put = (k, e, o) => { const b = A[k] ||= { n: 0, done: 0, other: 0, e2: 0, wp: 0, d: 0, p: 0, s: 0, es: 0, ed: 0 }; b.n++; b.p += e.keep; if (o.end === 'other') b.other++; if (o.end === 'done') { b.done++; b.e2 += o.e <= 2; b.wp += o.wp <= 1.5; b.d += o.dev; b.s += o.sec; b.es += e.sec; b.ed += e.dev; } const q = P[Math.floor(e.keep * 10)] ||= { n: 0, p: 0, done: 0 }; q.n++; q.p += e.keep; q.done += o.end === 'done'; };
for (const sc of scenes(s0, n, ab)) { const D = sc.dir < 0 ? Math.PI : 0;
  for (const k in F) { const h = sc.redo(), p = mk(h, F[k], ((c++ * .618) % 1) * 5 - 2.5 + D); if (!p) continue; const e = choiceEval(sc.m, { act: 'dribble', line: { path: p } }); put(k, e, carry(sc.m, sc.i, p)); }
  for (const L of [4, 8, 12]) { const h = sc.redo(); let bp, be = { keep: -1 }; for (const a of ANG) for (const v of L > 4 ? B : [0]) { const p = mk(h, [[0, 0], [L / 2, v], [L, 0]], a + D); if (!p) continue; const e = choiceEval(sc.m, { act: 'dribble', line: { path: p } }); if (e.keep > be.keep) { be = e; bp = p; } } if (bp) put('避' + L, be, carry(sc.m, sc.i, bp)); } }
console.log(JSON.stringify({ ab, A, P }));

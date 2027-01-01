// 強すぎないか: ゴール前 30m 以内の場面から 8 秒の得点・シュート・失わない。線は「いちばん避ける線」（4/8/12m、向き×曲がりの候補で choiceEval.keep 最大。前向きのみ版も）
import { scenes, mk, carry, HL, HW, I, PHASE, EV, setChoice, setChoiceStops, stepMatch, choiceEval } from './linelab.mjs';
const [n, s0, reps, ab, D] = process.argv.slice(2).map(Number), A = {};
const ANG = [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.4, -1.4], B = [0, 1.2, -1.2];
function best(m, h, dir, L, mode) { let bp = null, bv = -1e9; for (const a of ANG) for (const c of (L > 4 ? B : [0])) { const pts = [[0, 0], [L / 2, c], [L, 0]]; const p = mk(h, pts, a + (dir < 0 ? Math.PI : 0)); if (!p) continue; const e = choiceEval(m, { act: 'dribble', line: { path: p } }); let v = e.keep; if (mode) { const g0 = Math.hypot(HL - h.x * dir, h.y), g1 = Math.hypot(HL - e.x * dir, e.y); v = e.keep * (1 + 0.06 * (g0 - g1)); } if (v > bv) { bv = v; bp = p; } } return bp; }
const ST = { auto: () => 'auto', shot: (m, h) => h.cands.shot ? 'shot' : 'auto', pass: (m, h) => h.cands.pass ? 'pass' : 'auto', dribble: (m, h) => h.cands.dribble ? 'dribble' : 'auto' };
ST['今の向き前'] = (m, h, dir) => { let b = null, v = -1e9; const g0 = Math.hypot(HL - h.x * dir, h.y); for (const d of h.all.dribbles) { const q = d.keep * (1 + 0.06 * (g0 - Math.hypot(HL - d.x * dir, d.y))); if (q > v) { v = q; b = d; } } return b ? { act: 'dribble', aim: b.aim } : 'auto'; };
for (const L of [4, 8, 12]) for (const mode of [0, 1]) ST['線' + L + (mode ? '前' : '避')] = (m, h, dir) => { const p = best(m, h, dir, L, mode); return p ? { act: 'dribble', line: { path: p } } : 'auto'; };
const KEEP = !!process.env.CHAIN;
for (const sc of scenes(s0, n, ab, 6, { dist: D })) for (const k in ST) for (let r = 0; r < reps; r++) { const h0 = sc.redo(r), m = sc.m, t0 = m.t, g0 = m.N[I.SCORE], sh0 = m.log.length; let c = 0;
  setChoice(m, ST[k](m, h0, sc.dir)); setChoiceStops(m, KEEP ? { k: 0, slot: sc.i, max: 0, next: true } : null); stepMatch(m);
  while (m.t < t0 + 160 && m.N[I.PHASE] !== PHASE.END) { if (m.hold) { c++; setChoice(m, ST[k](m, m.hold, sc.dir)); setChoiceStops(m, { k: 0, slot: sc.i, max: 0, next: true }); } stepMatch(m); }
  const a = A[k] ||= { n: 0, g: 0, s: 0, c: 0, o: 0 }; a.n++; a.g += m.N[I.SCORE] > g0; a.s += m.log.slice(sh0).some((e) => e[1] === EV.SHOT && e[2] === 0); a.c += c; a.o += m.N[I.SCORE + 1]; if (m.hold) m.hold = null; }
console.log(JSON.stringify({ ab, D, A }));

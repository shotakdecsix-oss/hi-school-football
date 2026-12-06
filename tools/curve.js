// E3-b の測定: 特性「カーブ」あり/なしの、直接FK・CK・クロスの結果を比べる。node tools/curve.js [試合数=60] [種の開始=1]
// 同じ入力で、攻め側の全員に特性（curve）・利き足（右）を付けた場合と、付けない場合を試合で比べる（特性の付与は sim の別の依頼。ここは試験用の入力）。
import { createMatch, run } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV, SP } from '../engine/consts.js';
const n = +(process.argv[2] || 60), s0 = +(process.argv[3] || 1);
function play(withTrait, seed) {
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2' });
  for (const t of inp.teams) for (const p of t.players) { p.foot = (p.slot ?? 0) % 3 === 0 ? -1 : 1; p.weak = 0.5; if (withTrait) p.traits = (p.traits || []).filter(x => x !== 'curve').slice(0, 3).concat(['curve']); }
  const m = createMatch(inp); run(m, Infinity);
  let goals = 0, shots = 0, sot = 0, dfkS = 0, dfkG = 0, spinKicks = 0;
  for (const e of m.log) { if (e[1] === EV.GOAL) goals++; if (e[1] === EV.SHOT) { shots++; if (e[7] === 1) dfkS++; } }
  return { goals, shots, dfkS, m };
}
const R = [0, 1].map(() => ({ g: 0, sh: 0, dfk: 0 }));
for (let k = 0; k < n; k++) for (const w of [0, 1]) { const r = play(!!w, s0 + k); R[w].g += r.goals; R[w].sh += r.shots; R[w].dfk += r.dfkS; }
for (const w of [0, 1]) console.log(w ? '特性あり' : '特性なし', '試合', n, '得点/試合', (R[w].g / n).toFixed(2), 'シュート/試合', (R[w].sh / n).toFixed(1), '直接FK/試合', (R[w].dfk / n).toFixed(2));

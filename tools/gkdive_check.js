// GKの飛びつき（render/gkdive.js）の確認。枠内シュートを集めて、通り道の見積もり・届く/届かないの見積もり（記録との一致）・場面の例（シード・tick）を出す。
// あわせて、得点の場面でGKがどう見えるか（理由別）を数える。
// 使い方: node tools/gkdive_check.js [試合数] [最初の種]   エンジンは読むだけ（結果に影響しない）
import { createMatch, stepMatch, frame } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV, HL, TICK_HZ } from '../engine/consts.js';
import { predictShot, planDive, diveVals, guessMiss, GD } from '../render/gkdive.js';

const N = +process.argv[2] || 10, S0 = +process.argv[3] || 1;
const rows = [], ex = { save: [], goal: [], front: [], far: [] };
let bad = 0, goals = 0;
const why = {}, tally = (k) => { why[k] = (why[k] || 0) + 1; };
// 得点の場面の分類: 直前（3秒以内）の得点側のシュートに、描画がどう反応するか
function classify(m, frames) {
  for (const g of m.log) {
    if (g[1] !== EV.GOAL) continue; goals++;
    const sh = m.log.findLast((x) => x[1] === EV.SHOT && x[0] <= g[0] && x[0] >= g[0] - 60 && x[2] === g[2]);
    if (!sh) { tally('シュートの記録がない（入る直前の通り道に反応）'); continue; }
    const t0 = sh[0], a = frames.get(t0 + 2), b = frames.get(t0 + 6); if (!a || !b) { tally('直後に入りコマが足りない（入る直前の通り道に反応）'); continue; }
    const g0 = predictShot(a.ball, b.ball, t0 + 2, t0 + 6, 0); if (!g0 || !g0.onTarget) { tally('通り道の見積もりが枠外（入る直前の通り道に反応）'); continue; }
    const gi = Math.abs(a.xy[0] - g0.ex * HL) <= Math.abs(a.xy[22] - g0.ex * HL) ? 0 : 11, gx = a.xy[2 * gi], gz = a.xy[2 * gi + 1];
    const P = predictShot(a.ball, b.ball, t0 + 2, t0 + 6, gx).pass, h = a.face ? a.face[gi] : (g0.ex > 0 ? Math.PI : 0);
    const lat = Math.abs(-(P.x - gx) * Math.sin(h) + (P.z - gz) * Math.cos(h)), tt = 0.1 + predictShot(a.ball, b.ball, t0 + 2, t0 + 6, gx).tg;
    tally(lat < GD.FRONT ? (P.h < 1.0 ? '正面（横1m未満）・低い球' : '正面（横1m未満）・高い球') : tt < GD.T_LATE ? '横っ飛び・到着が速い（遅れて届かない）' : '横っ飛び');
  }
}
for (let s = S0; s < S0 + N; s++) {
  const m = createMatch(sampleInput(s, {})), keep = new Map(), all = new Map(); let done = 0;
  const handle = (e) => {
    const Fa = keep.get(e[0] + 2), Fb = keep.get(e[0] + 6); if (!Fa || !Fb) return;
    const g0 = predictShot(Fa.ball, Fb.ball, e[0] + 2, e[0] + 6, 0); if (!g0 || !g0.onTarget) return;
    const gi = Math.abs(Fa.xy[0] - g0.ex * HL) <= Math.abs(Fa.xy[22] - g0.ex * HL) ? 0 : 11;
    if (e[3] === gi) return;
    const gx = Fa.xy[2 * gi], gz = Fa.xy[2 * gi + 1], pr = predictShot(Fa.ball, Fb.ball, e[0] + 2, e[0] + 6, gx);
    const h = g0.ex > 0 ? Math.PI : 0, P = pr.pass, lat = -(P.x - gx) * Math.sin(h) + (P.z - gz) * Math.cos(h), tt = 2 / TICK_HZ + pr.tg;
    const out = m.log.find((x) => x[0] >= e[0] && x[0] <= e[0] + 80 && ((x[1] === EV.SAVE && x[3] === gi) || (x[1] === EV.GOAL && x[2] === e[2])));
    const res = out ? (out[1] === EV.SAVE ? 'save' : 'goal') : 'other', guess = guessMiss(lat, P.h) ? 'goal' : 'save';
    const plan = planDive(lat, P.h, tt, res === 'goal', e[0]);
    for (const t of [0, 0.1, tt * 0.5, tt, tt + 0.5, plan.dur]) { const v = diveVals(plan, t); if (![v.shift, v.tilt, v.y, v.arm].every(Number.isFinite)) bad++; }
    const d = { s, t: e[0], gi, lat: +lat.toFixed(2), hg: +P.h.toFixed(2), tt: +tt.toFixed(2), res, guess, lateral: plan.lateral, shift: +(plan.shift || 0).toFixed(2), theta: +(plan.theta || 0).toFixed(2) };
    rows.push(d);
    if (res === 'save' && plan.lateral && ex.save.length < 4 && Math.abs(lat) > 1.5) ex.save.push(d);
    if (res === 'goal' && plan.lateral && ex.goal.length < 4 && Math.abs(lat) > 1.5) ex.goal.push(d);
    if (!plan.lateral && ex.front.length < 4) ex.front.push(d);
    if (plan.lateral && Math.abs(lat) > 3 && ex.far.length < 4) ex.far.push(d);
  };
  const q = []; let li = 0;
  while (stepMatch(m)) {
    const f = frame(m, -1); keep.set(f.t, f); keep.delete(f.t - 120); all.set(f.t, { xy: f.xy, ball: f.ball, face: f.face });
    for (; li < m.log.length; li++) if (m.log[li][1] === EV.SHOT) q.push(m.log[li]);
    while (q.length && q[0][0] + 90 <= f.t) handle(q.shift());
  }
  while (q.length) handle(q.shift());
  classify(m, all);
}
const cnt = (f) => rows.filter(f).length, R = rows.length;
console.log(`枠内シュート ${R} 本（${N}試合）: 正面 ${cnt((r) => !r.lateral)}・横 ${cnt((r) => r.lateral)}`);
console.log(`記録: セーブ ${cnt((r) => r.res === 'save')}・得点 ${cnt((r) => r.res === 'goal')}・他 ${cnt((r) => r.res === 'other')}`);
const ok = cnt((r) => r.res !== 'other' && r.res === r.guess), tot = cnt((r) => r.res !== 'other');
console.log(`位置からの見積もりが記録と一致: ${ok}/${tot}（${(100 * ok / Math.max(1, tot)).toFixed(0)}%。記録が見えれば決め直す）`);
const tts = rows.map((r) => r.tt).sort((a, b) => a - b); console.log(`球が着くまで 中央 ${tts[tts.length >> 1]}s・10% ${tts[Math.floor(0.1 * R)]}s・最大 ${tts[R - 1]}s・値の異常 ${bad}`);
for (const k of Object.keys(ex)) { console.log('場面', k); for (const d of ex[k]) console.log(' ', JSON.stringify(d)); }
console.log(`得点 ${goals} 点の場面の内訳（理由別）`);
for (const [k, n] of Object.entries(why).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${n}（${(100 * n / Math.max(1, goals)).toFixed(1)}%）`);

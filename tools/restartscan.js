// 再開（スロー・ゴールキック・コーナー・フリーキック）の調査（描画のための道具。エンジンは読むだけ・試合の結果に影響しない）。
// 出来事の記録（OUT・FOUL・OFFSIDE → RESTART）と試合のコマから、再開の種類・位置・蹴る人を描画側で推定したときの当たり外れ、
// 中断の長さ、再開の記録から蹴るまでの tick、蹴る人の動き（再開の前に立つ位置・助走の有無）を数える。
// 使い方: node tools/restartscan.js [試合数=6] [最初の種=1] [--dump 種]   --dump は最初の数件の蹴る人・球の動きを書き出す
import { createMatch, stepMatch, frameLite } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV, SP, HL, HW, DT } from '../engine/consts.js';
import { inferRestart, takerAt } from '../render/restartview.js';

const args = process.argv.slice(2), dumpAt = args.indexOf('--dump');
const DUMP = dumpAt >= 0 ? +args.splice(dumpAt, 2)[1] : -1;
const NM = +args[0] || 6, S0 = +args[1] || 1;
const NAME = ['', 'throw', 'goalkick', 'corner', 'ifk', 'dfk', 'pen'];
const cnt = {}, add = (k, v = 1) => { cnt[k] = (cnt[k] || 0) + v; };
const hist = {}, put = (k, v) => { (hist[k] ||= []).push(v); };
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

function capture(seed) {
  const m = createMatch(sampleInput(seed, {})), cap = 130000;
  const X = new Float32Array(cap * 44), B = new Float32Array(cap * 3), O = new Int8Array(cap);
  let T = 0;
  const rec = (f) => { const t = f.t; X.set(f.xy, t * 44); B.set(f.ball, t * 3); O[t] = f.own; T = t + 1; };
  rec(frameLite(m));
  while (stepMatch(m)) rec(frameLite(m));
  return { T, X, B, O, log: m.log };
}

for (let s = S0; s < S0 + NM; s++) {
  const { T, X, B, O, log } = capture(s);
  const px = (t, i) => X[t * 44 + 2 * i], py = (t, i) => X[t * 44 + 2 * i + 1];
  const bx = (t) => B[t * 3], by = (t) => B[t * 3 + 1], bz = (t) => B[t * 3 + 2];
  const frm = (t) => ({ t, ball: B.subarray(t * 3, t * 3 + 3), own: O[t], xy: X.subarray(t * 44, t * 44 + 44) });
  let nd = 0;
  for (let k = 0; k < log.length; k++) {
    const e = log[k]; if (e[1] !== EV.RESTART) continue;
    const sp = e[2], tk = e[3], tR = e[0];
    let st = -1; for (let j = k - 1; j >= 0; j--) if (log[j][1] === EV.OUT || log[j][1] === EV.FOUL || log[j][1] === EV.OFFSIDE) { st = j; break; }
    if (st < 0) { add('noStart'); continue; }
    const se = log[st], tp = se[0], nm = NAME[sp];
    add(nm); put('pause.' + nm, (tR - tp) * DT);
    // 蹴った tick（再開のあと、球が 2m/s を超えた最初の tick）
    let tKick = -1; for (let t = tR + 2; t < Math.min(T, tR + 120); t++) if (O[t - 1] === tk && O[t] !== tk) { tKick = t; break; } // 蹴る人が球を離した tick（フレーム t は、tick t-1 の処理のあと）
    if (tKick >= 0) put('kickAfter.' + nm, tKick - tR);
    // 推定（描画が使う関数）
    const g = inferRestart(se, frm(tp));
    if (g) {
      add('inferType.' + (g.type === sp ? 'ok' : 'ng'));
      put('spotErr.' + nm, Math.hypot(g.rx - bx(tR + 1), g.ry - by(tR + 1))); // 再開の球の位置（再開の tick の球）との差
      for (const [lab, tt] of [['atStart', tp + 1], ['early', Math.max(tp + 1, tR - 40)], ['late', tR - 1]]) add('taker.' + nm + '.' + lab + '.' + (takerAt(g, frm(tt)) === tk ? 'ok' : 'ng'));
    } else add('inferNull.' + nm);
    // 蹴る人: 再開の記録の時点で、立ち位置から何 m 離れているか・球の位置の差
    const dTk = Math.hypot(px(tR + 1, tk) - bx(tR + 1), py(tR + 1, tk) - by(tR + 1)); put('takerToBall.' + nm, dTk);
    // 再開前の球: 中断の始まりの球の位置と、再開の球の位置の距離（描画の球が動かす距離）
    put('ballMove.' + nm, Math.hypot(bx(tp) - bx(tR + 1), by(tp) - by(tR + 1)));
    let tj = 0; for (let t = tp; t <= tR; t++) { const d = Math.hypot(bx(t) - bx(t - 1), by(t) - by(t - 1)); if (d > 3) tj = Math.max(tj, d); } // 再開前の球の途中の飛び
    if (tj > 0) add('ballJumpBeforeRestart.' + nm);
    if (s === DUMP && nd++ < 6) {
      console.log(`--- seed ${s} ${nm} tp=${tp} tR=${tR} kick=${tKick} taker=${tk} spot≈(${bx(tR).toFixed(1)},${by(tR).toFixed(1)})`);
      for (const t of [tp, tp + 10, tp + 20, tp + 40, tR - 20, tR - 10, tR - 3, tR, tR + 4, tR + 8, tR + 12, tR + 16, tR + 20]) if (t >= 0 && t < T) console.log(`  t=${t - tR} ball=(${bx(t).toFixed(1)},${by(t).toFixed(1)},${bz(t).toFixed(2)}) taker=(${px(t, tk).toFixed(1)},${py(t, tk).toFixed(1)}) own=${O[t]}`);
    }
  }
}
console.log(JSON.stringify(cnt, null, 1));
for (const k of Object.keys(hist).sort()) { const a = hist[k]; console.log(k.padEnd(24), 'n=' + a.length, 'med=' + med(a).toFixed(2), 'max=' + Math.max(...a).toFixed(2)); }

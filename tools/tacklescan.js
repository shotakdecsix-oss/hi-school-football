// タックルの振り分けの確認（描画のための道具。エンジンは読むだけ・試合の結果に影響しない）。
// render/view3d.js の lookTackle と同じ閾値（TK）で、奪った場面をスライディング・足を出す・肩を入れるに分けて数える。
// 使い方: node tools/tacklescan.js [試合数=6] [最初の種=1]   （閾値を変えたら view3d.js の TK と合わせる）
import { createMatch, stepMatch, frameLite } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { DT } from '../engine/consts.js';
const NM = +process.argv[2] || 6, S0 = +process.argv[3] || 1, TK = { SLIDE_CL: 3.5, SLIDE_SP: 4.5, POKE_CL: 0.8, SIDE_SP: 2.5 };
const cnt = { slide: 0, poke: 0, shoulder: 0, gkSlide: 0 }, ex = { slide: [], poke: [], shoulder: [] };
for (let seed = S0; seed < S0 + NM; seed++) {
  const m = createMatch(sampleInput(seed, {})), F = [frameLite(m)];
  while (stepMatch(m)) F.push(frameLite(m));
  for (let E = 3; E < F.length; E++) {
    const a = F[E].own; if (a < 0) continue; let b = -1; for (let t = E - 1; t >= E - 3 && b < 0; t--) if (F[t].own >= 0) b = F[t].own;
    if (b < 0 || (a < 11) === (b < 11) || F[E - 1].own === a) continue;
    const xy = F[E].xy, p = F[E - 3].xy, d = Math.hypot(xy[2 * a] - xy[2 * b], xy[2 * a + 1] - xy[2 * b + 1]); if (d >= 1.8) continue;
    const k = 3 * DT, sa = Math.hypot(xy[2 * a] - p[2 * a], xy[2 * a + 1] - p[2 * a + 1]) / k, sb = Math.hypot(xy[2 * b] - p[2 * b], xy[2 * b + 1] - p[2 * b + 1]) / k, cl = (Math.hypot(p[2 * a] - p[2 * b], p[2 * a + 1] - p[2 * b + 1]) - d) / k;
    const kind = a % 11 === 0 ? 'slide' : cl >= TK.SLIDE_CL && sa >= TK.SLIDE_SP ? 'slide' : cl < TK.POKE_CL && sb >= TK.SIDE_SP ? 'shoulder' : 'poke';
    if (a % 11 === 0) cnt.gkSlide++; else cnt[kind]++;
    if (ex[kind] && ex[kind].length < 6 && a % 11) ex[kind].push({ seed, t: E, who: a, loser: b });
  }
}
const tot = cnt.slide + cnt.poke + cnt.shoulder;
console.log(`試合 ${NM}・奪う場面 ${tot}（1試合 ${(tot / NM).toFixed(1)}）: スライディング ${cnt.slide}（うち GK ${cnt.gkSlide}）・足を出す ${cnt.poke}・肩を入れる ${cnt.shoulder}`);
if (process.argv.includes('--json')) console.log(JSON.stringify(ex));

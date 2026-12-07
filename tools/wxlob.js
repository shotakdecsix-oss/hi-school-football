// 天候・風での、浮き球の着地のずれとクリアの距離（試合全体で集計）。  node tools/wxlob.js [試合数=40] [最初の種=1]
//   環境変数 WEATHER=1・WIND=x,y。蹴った球（浮いた = 鉛直の初速 > 2）が最初に地面に着くまでを追い、
//   味方への浮き球（RECV>=0）は狙い点（F_PASS）からの着地のずれ（全体・蹴る向きに沿う成分・横の成分）、目標のないクリア（RECV<0）は蹴った点から着地までの距離を平均する。
//   途中で誰かが触れた（持ち主が付く・次の蹴り）球は数えない。クロス = 浮き球のうち、蹴った点が横の端（|y|>20）で狙いがゴール前（|x|>HL-20）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, F_B, F_PASS, BALL_R, HL } from '../engine/consts.js';
const sqrt = Math.sqrt;
function one(seed) {
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 });
  if (process.env.WEATHER) inp.weather = +process.env.WEATHER;
  if (process.env.WIND) inp.wind = process.env.WIND.split(',').map(Number);
  const m = createMatch(inp), { F, N } = m;
  const R = { lob: [0, 0, 0, 0], cr: [0, 0, 0, 0], clr: [0, 0] }; // [本数, ずれの合計, 沿う成分の合計(符号つき), 横の成分の絶対値の合計] / クリア [本数, 距離の合計]
  let lastK = -1, fl = null;
  while (stepMatch(m)) {
    if (N[I.KICKT] !== lastK) {
      lastK = N[I.KICKT]; fl = null;
      if (F[F_B + 5] > 2 && N[I.OWN] < 0) fl = { x0: F[F_B], y0: F[F_B + 1], tx: F[F_PASS], ty: F[F_PASS + 1], rc: N[I.RECV], up: false };
      continue;
    }
    if (!fl) continue;
    if (N[I.OWN] >= 0) { fl = null; continue; }
    if (F[F_B + 2] > 0.6) fl.up = true;
    if (fl.up && F[F_B + 2] <= BALL_R + 0.05) { // 最初の着地
      const lx = F[F_B], ly = F[F_B + 1];
      if (fl.rc >= 0) {
        const ex = fl.tx - fl.x0, ey = fl.ty - fl.y0, D = sqrt(ex * ex + ey * ey) || 1, dx = lx - fl.tx, dy = ly - fl.ty;
        const al = (dx * ex + dy * ey) / D, lat = (-dx * ey + dy * ex) / D, cr = Math.abs(fl.y0) > 20 && Math.abs(fl.tx) > HL - 20 ? R.cr : R.lob;
        cr[0]++; cr[1] += sqrt(dx * dx + dy * dy); cr[2] += al; cr[3] += Math.abs(lat);
      } else { const dx = lx - fl.x0, dy = ly - fl.y0; R.clr[0]++; R.clr[1] += sqrt(dx * dx + dy * dy); }
      fl = null;
    }
  }
  return R;
}
if (!isMainThread) parentPort.postMessage(workerData.map(one));
else {
  const n = +process.argv[2] || 40, s0 = +process.argv[3] || 1, W = os.cpus().length, seeds = Array.from({ length: n }, (_, i) => s0 + i);
  const parts = Array.from({ length: W }, (_, i) => seeds.filter((_, j) => j % W === i));
  const all = (await Promise.all(parts.map((p) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: p }); w.on('message', res); w.on('error', rej); })))).flat();
  const S = (k, i) => all.reduce((a, r) => a + r[k][i], 0), tag = `${process.env.WEATHER ? '雨 ' : ''}${process.env.WIND ? '風' + process.env.WIND : '無風'}`;
  for (const [k, nm] of [['lob', '浮き球（パス）'], ['cr', 'クロス']]) { const c = S(k, 0) || 1; console.log(`${tag} ${nm} ${S(k, 0)}本  着地のずれ ${(S(k, 1) / c).toFixed(2)}m  沿う成分(+=行き過ぎ) ${(S(k, 2) / c).toFixed(2)}m  横 ${(S(k, 3) / c).toFixed(2)}m`); }
  console.log(`${tag} クリア ${S('clr', 0)}本  距離の平均 ${(S('clr', 1) / (S('clr', 0) || 1)).toFixed(1)}m`);
}

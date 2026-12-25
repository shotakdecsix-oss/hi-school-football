// 自陣深くの保持の測定。node tools/ownbox.mjs 件数 [力A=10] [力B=10] [指示A=std] [指示B=std] [種の開始=1] [OWNBの上書きJSON]
//   種ごとにホーム/アウェイを入れ替えて 2×件数 試合。指示は data/styles.js の id。
//   深い保持 = プレー中に同じチームが持ったまま、ボールが自陣PA内 / ゴールラインから35m以内にある連続時間。
//   ゴール前のロスト = 自ゴールから 8m・中央 ±12m 以内で相手に渡った回数と、そのあと 10秒以内の失点。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, F_B, PHASE, HL, DT, EV, dirOf } from '../engine/consts.js';
import { OWNB } from '../engine/decide.js';
import { STYLES } from '../data/styles.js';

const [N = '50', AA = '10', AB = '10', TA = 'std', TB = 'std', S0 = '1', OV = '{}'] = isMainThread ? process.argv.slice(2) : workerData;
Object.assign(OWNB, JSON.parse(OV));
function run({ seed, side }) {
  const o = { home: '4-4-2', away: '4-4-2' };
  o[side ? 'abilAway' : 'abilHome'] = +AA; o[side ? 'abilHome' : 'abilAway'] = +AB;
  o[side ? 'awayTac' : 'homeTac'] = STYLES[TA].tac; o[side ? 'homeTac' : 'awayTac'] = STYLES[TB].tac;
  const m = createMatch(sampleInput(seed, o));
  const box = [], deep = [], hold = [0, 0];
  let bk = -1, bt = 0, dk = -1, dt = 0, prev = -1, loss = 0, lossGoal = 0, sc = [0, 0], pend = [-1e9, -1e9];
  while (stepMatch(m)) {
    const N_ = m.N, live = N_[I.PHASE] === PHASE.LIVE, k = live ? N_[I.POSS] : -1;
    for (let q = 0; q < 2; q++) if (N_[I.SCORE + q] > sc[q]) { sc[q] = N_[I.SCORE + q]; if (m.t - pend[1 - q] <= 200) { lossGoal++; pend[1 - q] = -1e9; } }
    let inB = -1, inD = -1;
    if (k >= 0) {
      hold[k]++;
      const dep = HL + m.F[F_B] * dirOf(N_, k), y = Math.abs(m.F[F_B + 1]);
      if (dep <= 16.5 && y <= 20.16) inB = k;
      if (dep <= 35) inD = k;
      if (prev >= 0 && prev !== k) { const d2 = HL + m.F[F_B] * dirOf(N_, prev); if (d2 <= 8 && y <= 12) { loss++; pend[prev] = m.t; } }
      prev = k;
    } else prev = -1;
    if (inB !== bk) { if (bk >= 0) box.push(bt * DT); bk = inB; bt = 0; }
    if (inD !== dk) { if (dk >= 0) deep.push(dt * DT); dk = inD; dt = 0; }
    bt++; dt++;
  }
  const g = m.N[I.SCORE] + m.N[I.SCORE + 1];
  return { box, deep, g, sh: m.N[I.SHOTS] + m.N[I.SHOTS + 1], poss: hold[0] / (hold[0] + hold[1]), possA: hold[side] / (hold[0] + hold[1]), loss, lossGoal };
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage(run(j)));
else {
  const jobs = [];
  for (let s = +S0; s < +S0 + +N; s++) for (const side of [0, 1]) jobs.push({ seed: s, side });
  const r = []; let i = 0;
  for (let w_ = 0; w_ < (+process.env.WORKERS || os.cpus().length); w_++) {
    const w = new Worker(new URL(import.meta.url), { workerData: [N, AA, AB, TA, TB, S0, OV] });
    const next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
    w.on('message', (x) => {
      r.push(x); next();
      if (r.length < jobs.length) return;
      const n = r.length, avg = (q) => r.reduce((s, v) => s + v[q], 0) / n;
      const dist = (q) => { const a = r.flatMap((v) => v[q]).sort((x, y) => x - y), at = (p) => (a[Math.min(a.length - 1, Math.floor(p * a.length))] || 0).toFixed(1); return `回/試合 ${(a.length / n).toFixed(1)} 合計秒 ${(a.reduce((s, v) => s + v, 0) / n).toFixed(0)} 中央 ${at(0.5)} 90% ${at(0.9)} 99% ${at(0.99)} 最大 ${at(1)}`; };
      console.log(`${AA}${TA} 対 ${AB}${TB} n=${n} OWNB=${OV} 得点計 ${avg('g').toFixed(2)} S計 ${avg('sh').toFixed(1)} A支配 ${(100 * avg('possA')).toFixed(1)}% 支配75%超 ${(100 * r.filter((v) => Math.max(v.possA, 1 - v.possA) >= 0.75).length / n).toFixed(1)}%`);
      console.log(`PA内 ${dist('box')}`);
      console.log(`深35 ${dist('deep')}`);
      console.log(`ゴール前ロスト ${avg('loss').toFixed(3)}/試合 そこから失点 ${avg('lossGoal').toFixed(3)}/試合`);
    });
    next();
  }
}

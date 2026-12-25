// 段Bの水準連動を比較する測定。node tools/levelB.mjs N seed G V T E [workers]
// G は sampleInput の両チームの基準能力、V/T/E は K_LV_V/T/E の試験値。
// 試験値は作成直後の試合にだけ適用する。試合中の変更・交代は使わない。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { pathToFileURL } from 'node:url';
import { resolve, sep } from 'node:path';

if (isMainThread) {
  if (process.argv[2] === 'press') {
    const [n, seed, workers = 4] = process.argv.slice(3).map(Number);
    if (![n,seed,workers].every(Number.isFinite) || n<1 || workers<1) throw new Error('press N seed [workers]');
    const jobs=[];
    for(let i=0;i<Math.min(n,workers);i++) {
      const a=Math.floor(n*i/Math.min(n,workers)), b=Math.floor(n*(i+1)/Math.min(n,workers));
      jobs.push(new Promise((res,rej)=>{const w=new Worker(new URL(import.meta.url),{workerData:{press:true,n:b-a,seed:seed+a}}); w.once('message',res);w.once('error',rej);w.once('exit',c=>{if(c)rej(new Error('worker '+c));});}));
    }
    const a=(await Promise.all(jobs)).reduce((x,y)=>x.map((v,i)=>v+y[i]),[0,0,0]);
    console.log(JSON.stringify({n:2*n,seed,wins:a[0],draws:a[1],losses:a[2],pointsPct:+(100*(a[0]+a[1]/2)/(2*n)).toFixed(1)}));
    process.exit(0);
  }
  if (process.argv[2] === 'gap') {
    const [n, seed, base, workers = 4] = process.argv.slice(3).map(Number);
    if (![n, seed, base, workers].every(Number.isFinite) || n < 1 || workers < 1) throw new Error('gap N seed base [workers]');
    const jobs = [];
    for (let i = 0; i < Math.min(n, workers); i++) {
      const a = Math.floor(n * i / Math.min(n, workers)), b = Math.floor(n * (i + 1) / Math.min(n, workers));
      jobs.push(new Promise((res, rej) => { const w = new Worker(new URL(import.meta.url), { workerData: { gap: true, n: b-a, seed: seed+a, base } }); w.once('message', res); w.once('error', rej); w.once('exit', c => { if (c) rej(new Error('worker '+c)); }); }));
    }
    const a = (await Promise.all(jobs)).reduce((x,y) => x.map((v,i) => v+y[i]), [0,0,0,0,0]);
    console.log(JSON.stringify({ n, seed, base, wins:a[0], draws:a[1], losses:a[2], pointsPct:+(100*(3*a[0]+a[1])/(3*n)).toFixed(1), goals:[+(a[3]/n).toFixed(2),+(a[4]/n).toFixed(2)] }));
    process.exit(0);
  }
  const [n, seed, level, v, t, e, workers = 2] = process.argv.slice(2).map(Number);
  if (![n, seed, level, v, t, e, workers].every(Number.isFinite) || n < 1 || workers < 1) throw new Error('N seed G V T E [workers]');
  const jobs = [];
  for (let i = 0; i < Math.min(n, workers); i++) {
    const a = Math.floor(n * i / Math.min(n, workers)), b = Math.floor(n * (i + 1) / Math.min(n, workers));
    jobs.push(new Promise((resolve, reject) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { n: b - a, seed: seed + a, level, v, t, e } });
      w.once('message', resolve); w.once('error', reject); w.once('exit', (code) => { if (code) reject(new Error('worker ' + code)); });
    }));
  }
  const parts = await Promise.all(jobs), sums = parts.reduce((a, b) => a.map((x, i) => x + b[i]), [0, 0, 0, 0, 0]);
  const [shots, goals, passes, ok, games] = sums;
  console.log(JSON.stringify({ n: games, seed, level, v, t, e, shotsPerTeam: +(shots / games / 2).toFixed(2), goalsPerGame: +(goals / games).toFixed(3), passPct: +(100 * ok / passes).toFixed(2) }));
} else if (workerData.press) {
  const {createMatch,run}=await import('../engine/match.js');
  const {sampleInput}=await import('../engine/sample.js');
  const {I}=await import('../engine/consts.js');
  const {n,seed}=workerData, a=[0,0,0], tac={line:1,pressZone:1,pressPower:1,onLose:1};
  for(let j=0;j<n;j++) for(let side=0;side<2;side++) {
    const m=createMatch(sampleInput(seed+j, side?{awayTac:tac}:{homeTac:tac})); run(m);
    const x=m.N[I.SCORE+side],y=m.N[I.SCORE+1-side]; a[x>y?0:x===y?1:2]++;
  }
  parentPort.postMessage(a);
} else if (workerData.gap) {
  const root = process.env.LVB_ROOT ? pathToFileURL(resolve(process.env.LVB_ROOT)+sep).href : new URL('../', import.meta.url).href;
  const { createMatch, run } = await import(root+'engine/match.js');
  const { sampleInput } = await import(root+'engine/sample.js');
  const { RULES } = await import(root+'data/rules.js');
  const { I } = await import(root+'engine/consts.js');
  const { K_LV_V } = await import(root+'engine/geom.js');
  const { fatigue } = await import(root+'engine/stamina.js');
  const { AB_GA } = await import(root+'engine/abil.js');
  if(process.env.LVB_GAP_C!==undefined) for(let i=0;i<AB_GA.length;i++) AB_GA[i]*=+process.env.LVB_GAP_C;
  const { n, seed, base } = workerData, a = [0,0,0,0,0];
  for (let j=0;j<n;j++) {
    const inp = sampleInput(seed+j, { home:'4-4-2', away:'4-4-2', abilHome:base+3, abilAway:base, rules:{...RULES.league} });
    for (let k=0;k<2;k++) for (const p of [...inp.teams[k].players,...inp.teams[k].bench]) p.ab = Array(32).fill(base+(k===0?3:0));
    const m=createMatch(inp);
    if(process.env.LVB_GAP_V!==undefined) {
      const v=+process.env.LVB_GAP_V, d=Math.max(0,m.lv-10);
      m.lvB=v*d; m.lvT=+(process.env.LVB_GAP_T||0)*d; m.lvE=1;
      for(let i=0;i<22;i++){m.vmax0[i]+=(v-K_LV_V)*d;fatigue(m,i);}
    }
    run(m); const x=m.N[I.SCORE], y=m.N[I.SCORE+1];
    a[x>y?0:x===y?1:2]++; a[3]+=x; a[4]+=y;
  }
  parentPort.postMessage(a);
} else {
  const root=process.env.LVB_ROOT?pathToFileURL(resolve(process.env.LVB_ROOT)+sep).href:new URL('../',import.meta.url).href;
  const { createMatch, run } = await import(root+'engine/match.js');
  const { sampleInput } = await import(root+'engine/sample.js');
  const { enableStats, getStats } = await import(root+'engine/stats.js');
  const { fatigue } = await import(root+'engine/stamina.js');
  const { K_LV_V } = await import(root+'engine/geom.js');
  const { n, seed, level, v, t, e } = workerData, sums = [0, 0, 0, 0, n];
  for (let j = 0; j < n; j++) {
    const m = createMatch(sampleInput(seed + j, { abilHome: level, abilAway: level }));
    const d = Math.max(0, m.lv - 10);
    m.lvB = v * d; m.lvT = t * d; m.lvE = 1 + e * d;
    for (let i = 0; i < 22; i++) { m.vmax0[i] += (v - K_LV_V) * d; fatigue(m, i); }
    enableStats(m); run(m);
    for (const team of getStats(m).teams) {
      const s = team.stats; sums[0] += s.shots; sums[1] += s.goals; sums[2] += s.passes; sums[3] += s.passOk;
    }
  }
  parentPort.postMessage(sums);
}

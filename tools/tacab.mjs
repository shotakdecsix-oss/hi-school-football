import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
const R='..';
const { createMatch, stepMatch } = await import(R+'/engine/match.js');
const { sampleInput } = await import(R+'/engine/sample.js');
const { I } = await import(R+'/engine/consts.js');
const { TACTIC_STYLES } = await import(R+'/data/tacticStyles.js');
const P=Object.fromEntries(TACTIC_STYLES.map(s=>[s.id,s.tac]));
const D=P.direct, C=P.counter, drop=(t,k)=>{const o={...t};delete o[k];return o};
const CFG={
 direct:D,counter:C,positional:P.positional,gegen:P.gegen,wide:P.wide,
 'build+1':{build:1},'build-1':{build:-1},'tempo+1':{tempo:1},'tempo-1':{tempo:-1},'onWin+1':{onWin:1},'onWin-1':{onWin:-1},'risk+.5':{risk:.5},'risk-.5':{risk:-.5},
 'line-1':{line:-1},'pressZ-1':{pressZone:-1},'onLose-1':{onLose:-1},'compact+.5':{compact:.5},
 'direct-build':drop(D,'build'),'direct-tempo':drop(D,'tempo'),'direct-onWin':drop(D,'onWin'),
 'counter-line':drop(C,'line'),'counter-pressZ':drop(C,'pressZone'),'counter-onLose':drop(C,'onLose'),
};
const N=+process.argv[2]||60, FORM='4-4-2', AB=+process.argv[4]||10, OPP=process.argv[5]||'balance';
function run({name,seed,side}){
  const o={home:FORM,away:FORM,abilHome:AB,abilAway:AB}; o[side?'awayTac':'homeTac']=CFG[name]; o[side?'homeTac':'awayTac']=P[OPP];
  const m=createMatch(sampleInput(seed,o)); while(stepMatch(m));
  const a=side,b=1-side; return {name,gf:m.N[I.SCORE+a],ga:m.N[I.SCORE+b],sf:m.N[I.SHOTS+a],sa:m.N[I.SHOTS+b]};
}
if(!isMainThread){parentPort.on('message',j=>parentPort.postMessage(run(j)));}
else{
  const names=process.argv[3]?process.argv[3].split(','):Object.keys(CFG);
  const jobs=[]; for(const name of names) for(let s=1;s<=N;s++) for(const side of [0,1]) jobs.push({name,seed:s,side});
  const res={}; let i=0,done=0; const t0=Date.now();
  const W=Math.max(1,os.cpus().length);
  const show=(name)=>{const r=res[name],n=r.length,f=k=>(r.reduce((s,x)=>s+x[k],0)/n).toFixed(2);const w=r.filter(x=>x.gf>x.ga).length,d=r.filter(x=>x.gf==x.ga).length;console.log(name.padEnd(16),'n',n,'勝点率',(100*(w+d/2)/n).toFixed(1),'得',f('gf'),'失',f('ga'),'S',f('sf'),'被S',f('sa'))};
  for(let k=0;k<W;k++){const w=new Worker(new URL(import.meta.url),{argv:process.argv.slice(2)});const next=()=>{if(i<jobs.length)w.postMessage(jobs[i++]);else w.terminate()};
    w.on('message',r=>{(res[r.name]||=[]).push(r);if(res[r.name].length===2*N)show(r.name);next()});next();}
}

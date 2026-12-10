// B83: 連携コンビの図鑑。自校の試合の記録に保存済みの認定（matches[id].own.extreme）を、開くたびに数え直す。
// 保存項目は足さない（この作業では版を上げない。B81 の実績の棚と同じ作り）。読むだけで状態は変えない。
// 載らない試合: 認定の導入（2026-12-01）より前の記録・他校どうし（簡易モデル）・サクセス／プロモード（認定を保存していない）。
// 自校は試合の中で常にチーム0（prepareFriendly が自校を teams[0] に置く。アウェイでも同じ。selfAway は表示の向きだけ）。
import {COMBOS} from '../data/combos.js';

const OWN=0;
// 自校の試合のうち、認定の記録が残るもの（古い順）
function ownRecords(state){
  return Object.values(state.matches||{}).filter(m=>m?.res&&Array.isArray(m.own?.extreme)&&Array.isArray(m.own?.input?.lineups))
    .sort((a,b)=>a.day-b.day||(a.id<b.id?-1:1));
}
// 記録の出場メンバー（先発＋控え）の特性
function traitMap(lineup){
  const out=new Map();
  for(const p of [...(lineup?.players||[]),...(lineup?.bench||[])])if(p?.id)out.set(p.id,new Set(p.traits||[]));
  return out;
}
// 場面の組の2人。触れた選手のうち、特性 a を持つ人と b を持つ人（別人）の組がちょうど1つのときだけ決まる。
// 決まらないときは null（同じ特性の人が2人以上触れた等。間違った2人は出さない）
export function comboPair(scene,combo,traits){
  const ids=[...new Set((scene.players||[]).map(p=>p.id))],has=(id,t)=>traits.get(id)?.has(t);
  const pairs=new Set();
  for(const x of ids)if(has(x,combo.a))for(const y of ids)if(y!==x&&has(y,combo.b))pairs.add([x,y].sort().join('|'));
  if(pairs.size!==1)return null;
  const [x,y]=[...pairs][0].split('|');
  return has(x,combo.a)&&has(y,combo.b)?[x,y]:[y,x]; // [特性 a の人, 特性 b の人]
}
// 組ごとの集計。各組: {id,a,b,n,goals,first:{match,day}|null,pairs:[{a,b,n}],unknown}
//   n = 認定された回数（組の番号だけで数える。2人が決まらない場面も数える）。unknown = 2人が決まらなかった回数
export function comboDex(state){
  const rows=new Map(COMBOS.map(c=>[c.id,{id:c.id,a:c.a,b:c.b,n:0,goals:0,first:null,pairs:new Map(),unknown:0}]));
  for(const m of ownRecords(state)){
    const traits=traitMap(m.own.input.lineups[OWN]);
    for(const s of m.own.extreme){
      if(s?.k!==OWN)continue;
      for(const id of s.combos||[]){
        const r=rows.get(id);if(!r)continue;
        r.n++;if(s.goal)r.goals++;
        r.first??={match:m.id,day:m.day};
        const pair=comboPair(s,COMBOS.find(c=>c.id===id),traits);
        if(!pair){r.unknown++;continue;}
        const key=pair.join('|'),p=r.pairs.get(key)||{a:pair[0],b:pair[1],n:0};
        p.n++;r.pairs.set(key,p);
      }
    }
  }
  return [...rows.values()].map(r=>({...r,pairs:[...r.pairs.values()].sort((x,y)=>y.n-x.n||(x.a+x.b<y.a+y.b?-1:1)),done:r.n>0}));
}
// 選手ごとのコンビ（2人が決まった場面だけ）。[{combo,mate,n}]（回数の多い順）
export function playerCombos(state,id,dex=comboDex(state)){
  const out=[];
  for(const r of dex)for(const p of r.pairs){
    if(p.a===id)out.push({combo:r.id,mate:p.b,n:p.n});
    else if(p.b===id)out.push({combo:r.id,mate:p.a,n:p.n});
  }
  return out.sort((x,y)=>y.n-x.n||x.combo-y.combo);
}

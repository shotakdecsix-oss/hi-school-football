// 6局面の配置の点検道具（読むだけ。エンジンもデータも変えない）
// 使い方: node haichi_check.mjs <repo> [点検するJSON] [--all]
//   JSON を省くと repo の data/classicTeams.js を見る。JSON は {items:[{id,formation,shape?,roles?,zones,allow?}]} か、その配列。
//   allow（根拠のある崩し）= {"枠番号": "理由"}。書いた枠が絡む崩れは「根拠あり」に数える。--all で崩れを全部出す。
import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';import path from 'node:path';
const [repo,file]=process.argv.slice(2).filter(a=>!a.startsWith('--')),ALL=process.argv.includes('--all');
if(!repo){console.error('使い方: node haichi_check.mjs <repo> [json] [--all]');process.exit(1);}
const im=f=>import(pathToFileURL(path.join(path.resolve(repo),f)));
const {ZONES}=await im('data/zones.js'),S=await im('data/shape.js'),RO=await im('data/roles.js');
export const PH=['攻1','攻2','攻3','守1','守2','守3'],ROW=17.5,LANE=13.6;
export const pos=c=>{const p=c.split(' ').map(x=>[+x[0],'abcde'.indexOf(x[1])]);const m=i=>p.reduce((a,x)=>a+x[i],0)/p.length;return [(m(0)+.5)*ROW,(m(1)-2)*LANE];};
const rows=z=>[...z.att,...z.def],avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
const HALF=ROW/2+.01; // 「崩れ」とみなす差 = 半行（8.75m）を超えたら
export function check(t){
  const shape=t.shape||S.formationShape(t.formation),std=t.shape?RO.shapeSlots(t.shape).slice(1).map(x=>x.std):RO.STD_ROLES[t.formation],base=t.shape?S.shapeZones(t.shape):ZONES[t.formation];
  const Z=rows(t.zones).map(r=>r.map(pos)),B=rows(base).map(r=>r.map(pos)),allow=t.allow||{},ok=(...s)=>s.some(x=>allow[x]);
  const df=std.map((r,i)=>r==='CB'||r==='SB'?i:-1).filter(i=>i>=0),out={id:t.id,issues:[]},add=(kind,ph,sl,txt)=>out.issues.push({kind,ph:PH[ph],sl,ok:ok(...sl),txt});
  // 1. DF列（CB・SB）の前後のばらつき
  out.df=Z.map(r=>{const f=df.map(i=>r[i][0]);return Math.max(...f)-Math.min(...f);});
  Z.forEach((r,p)=>{const lo=Math.min(...df.map(i=>r[i][0]));const up=df.filter(i=>r[i][0]-lo>ROW*.75);if(up.length)add('DF列',p,up.map(i=>i+1),`DF列から${up.map(i=>`${std[i]}${i+1}が${(r[i][0]-lo).toFixed(0)}m`).join('・')}前`);});
  // 2. 左右の対（同じ役割・左右反対の位置。前後の差は0.1まで同じ対とみなす）
  const pairs=[];for(let a=1;a<=10;a++){let best=null;for(let b=a+1;b<=10;b++){const A=shape[a],C=shape[b];if(A[1]*C[1]<0&&std[a-1]===std[b-1]&&Math.abs(A[1]+C[1])<=.06&&Math.abs(A[0]-C[0])<=.1){const d=Math.abs(A[1]+C[1])+Math.abs(A[0]-C[0]);if(!best||d<best[1])best=[b,d];}}if(best)pairs.push([a,best[0]]);}
  out.pairN=0;out.pairBad=0;
  for(const [a,b] of pairs)Z.forEach((r,p)=>{const x=r[a-1],y=r[b-1],d=Math.hypot(x[0]-y[0],x[1]+y[1]);out.pairN++;if(d>7){out.pairBad++;add('左右',p,[a,b],`${std[a-1]}${a}と${std[b-1]}${b}が左右で${d.toFixed(0)}m違う`);}});
  // 3. 前後の逆転: 標準で後ろの選手が、標準で前の選手を半行を超えて追い越す（横の距離は問わない）
  Z.forEach((r,p)=>{for(let a=0;a<10;a++)for(let b=0;b<10;b++){if(a===b)continue;const s=avg(B.map(q=>q[b][0]-q[a][0]));if(s<ROW*.4||B[p][b][0]<B[p][a][0])continue;const d=r[a][0]-r[b][0];if(d>HALF)add('逆転',p,[a+1,b+1],`${std[a]}${a+1}が${std[b]}${b+1}を${d.toFixed(0)}m追い越す`);}});
  // 4. 近すぎる2人（標準より近く、6m未満）
  Z.forEach((r,p)=>{for(let a=0;a<10;a++)for(let b=a+1;b<10;b++){const d=Math.hypot(r[a][0]-r[b][0],r[a][1]-r[b][1]),e=Math.hypot(B[p][a][0]-B[p][b][0],B[p][a][1]-B[p][b][1]);if(d<6&&d<e-.5)add('近い',p,[a+1,b+1],`${a+1}と${b+1}が${d.toFixed(1)}m`);}});
  // 5. 局面の移り変わり: 攻1→2→3 で下がる、守1→2→3 で上がる
  const step=[[0,1,1],[1,2,1],[3,4,-1],[4,5,-1]];
  for(const [a,b,g] of step)for(let i=0;i<10;i++){const d=(Z[b][i][0]-Z[a][i][0])*g;if(d<-1)add('逆走',b,[i+1],`${std[i]}${i+1}が${PH[a]}→${PH[b]}で${(-d).toFixed(0)}m逆へ動く`);}
  // 6. 横の大移動（隣の局面へ1レーン半を超えて横へ）
  for(let p=0;p<6;p++)for(let i=0;i<10;i++){const q=(p+1)%6,d=Math.abs(Z[p][i][1]-Z[q][i][1]);if(d>LANE*1.5)add('横移動',q,[i+1],`${std[i]}${i+1}が${PH[p]}→${PH[q]}で横へ${d.toFixed(0)}m`);}
  // 7. 並び順: 自由配置（か陣形）の位置と、局面配置の平均の位置を最短で組み合わせ、枠がずれていないか
  const F=shape.slice(1).map(q=>[q[0]*105,q[1]*30.6]),M=F.map((_,i)=>[avg(Z.map(r=>r[i][0])),avg(Z.map(r=>r[i][1]))]),mf=avg(F.map(x=>x[0])),mm=avg(M.map(x=>x[0]));
  const C=F.map(a=>M.map(b=>Math.hypot((a[0]-mf)*.75-(b[0]-mm),a[1]*.8-b[1])));const n=1024,dp=Array(n).fill(1e9),pk=Array(n);dp[0]=0;
  for(let m=0;m<n;m++){let i=0;for(let x=m;x;x&=x-1)i++;if(i<10)for(let q=0;q<10;q++)if(!(m>>q&1)){const v=dp[m]+C[i][q];if(v<dp[m|1<<q]-1e-9){dp[m|1<<q]=v;pk[m|1<<q]=q;}}}
  const id=avg(C.map((r,i)=>r[i]));out.order=[];for(let m=n-1,i=9;m;i--){const q=pk[m];if(q!==i)out.order.push(`枠${i+1}の位置に${q+1}`);m&=~(1<<q);}out.orderGain=id-dp[n-1]/10;
  return out;
}
export async function load(f){if(!f){const m=await im('data/classicTeams.js');return m.CLASSIC_TEAM_TACTICS;}const j=JSON.parse(readFileSync(f));return Array.isArray(j)?j:j.items||j.tactics;}
export function summary(items){const r=items.map(check),k=(n,o)=>new Set(r.filter(x=>x.issues.some(i=>i.kind===n&&(o||!i.ok))).map(x=>x.id)).size;
  return {r,df:avg(r.flatMap(x=>x.df)),dfAtt:avg(r.flatMap(x=>x.df.slice(0,3))),dfDef:avg(r.flatMap(x=>x.df.slice(3))),asym:100*r.reduce((a,x)=>a+x.pairBad,0)/r.reduce((a,x)=>a+x.pairN,0),pairN:r.reduce((a,x)=>a+x.pairN,0),inv:k('逆転',true),invNo:k('逆転',false)};}
export const stdItems=()=>Object.keys(ZONES).map(f=>({id:'標準 '+f,formation:f,zones:ZONES[f]}));
export const line=(n,s)=>`${n}: DF列 ${s.df.toFixed(1)}m（攻 ${s.dfAtt.toFixed(1)}／守 ${s.dfDef.toFixed(1)}）、左右の違い ${s.asym.toFixed(0)}%（${s.pairN}組中）、前後の逆転 ${s.inv}件（うち根拠なし ${s.invNo}件）`;
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const items=await load(file),s=summary(items);console.log(line('標準の陣形',summary(stdItems())));console.log(line(`点検 ${items.length}件`,s));
  for(const x of s.r){const n=x.issues.filter(i=>ALL||!i.ok);console.log(`\n${x.id}  DF列 ${x.df.map(v=>v.toFixed(0)).join('/')}m${x.order.length&&x.orderGain>1?'  並び順の疑い: '+x.order.join('、'):''}${n.length?'':'  問題なし'}`);for(const i of n)console.log(`  ${i.ok?'根拠あり':'要確認  '} [${i.kind}] ${i.ph} ${i.txt}`);}
}

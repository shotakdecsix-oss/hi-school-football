// B100 段2 の測定（run.js には登録しない。重い）: 主将の下駄（全員 +4）が試合の能力・結果に与える影響。
//   node sim/test/b100measure.js 試合数 開始の種     例: node sim/test/b100measure.js 40 1   （確認用は種 100000 以上）
// 練習試合の仮相手は「自校と同じ能力・下駄なし」なので、主将なし＝同じチームどうし。主将は先発外の部員にし（試合の統率に混ざらない）、統率15・協調性100 で下駄 +4。
// 同じ試合の種で「主将なし」「主将あり」を対にして、勝ち点率・得失点の差を見る。能力は engineAbilities の平均の比（下駄の効く能力だけ／全体）。
import {newGame} from '../state.js';
import {baseSetup,prepareFriendly,engineAbilities,slotPositions} from '../friendly.js';
import {ownPlayers,isActivePlayer} from '../players.js';
import {setCaptain} from '../captain.js';
import {teamMoodBoostOf,moodAffectsAbility} from '../playerMood.js';
import {createMatch,run} from '../../engine/match.js';
import {I} from '../../engine/consts.js';
import {AB} from '../../engine/abil.js';
const [N=40,S0=1]=process.argv.slice(2).map(Number);
const base=newGame(S0),setup=baseSetup(base),bench=ownPlayers(base).filter(p=>isActivePlayer(p)&&!setup.selection.includes(p.id));
const cap=structuredClone(base);cap.persons[bench[0].id].play.ab[AB.LDR]=150;cap.persons[bench[0].id].pers.coop=100;
const withCap=setCaptain(cap,bench[0].id),noCap=cap;
console.log('下駄', teamMoodBoostOf(noCap), '→', teamMoodBoostOf(withCap));
// 能力の比
const pos=slotPositions(setup.formation,setup.shape);let r1=0,r2=0,n1=0,n2=0;
setup.selection.slice(0,11).forEach((id,i)=>{const p=withCap.persons[id],a=engineAbilities(p,pos[i],0),b=engineAbilities(p,pos[i],teamMoodBoostOf(withCap));
  a.forEach((v,k)=>{if(v>0){r2+=b[k]/v;n2++;if(moodAffectsAbility(k)){r1+=b[k]/v;n1++;}}});});
console.log(`能力の比: 効く6能力 ${(r1/n1).toFixed(4)}／全能力 ${(r2/n2).toFixed(4)}`);
let pts=[0,0],gd=[0,0],w=[[0,0,0],[0,0,0]];
for(let i=0;i<N;i++){
  [noCap,withCap].forEach((s0,k)=>{
    const s=structuredClone(s0);s.meta.nextId.m=1000+i;
    const m=createMatch(prepareFriendly(s,baseSetup(s)).input);run(m);
    const a=m.N[I.SCORE],b=m.N[I.SCORE+1];pts[k]+=a>b?3:a===b?1:0;gd[k]+=a-b;w[k][a>b?0:a===b?1:2]++;
  });
}
for(const k of [0,1])console.log(`${k?'主将あり':'主将なし'}: 勝ち点率 ${(pts[k]/3/N*100).toFixed(1)}% 勝分負 ${w[k].join('-')} 得失点差/試合 ${(gd[k]/N).toFixed(2)}`);

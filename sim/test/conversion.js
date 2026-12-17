import assert from 'node:assert/strict';
import {ENGINE_VERSION} from '../../engine/consts.js';
import {AB} from '../../engine/abil.js';
import {newGame} from '../state.js';
import {advanceDay} from '../advance.js';
import {checkState} from '../check.js';
import {calendar,dayFromDate} from '../clock.js';
import {coachAction} from '../clubActivities.js';
import {conversionOutlook,conversionSessionsUsed,stopConversion} from '../conversion.js';
import {ownPlayers,primaryPosition} from '../players.js';
import {deserialize,serialize} from '../save.js';
import {baseSetup,completeFriendly,prepareFriendly,slotPositions,positionFactor} from '../friendly.js';
import {retireSeniors} from '../generation.js';
import {startNextSeason} from '../seasonTransition.js';
import {setEquipPlan} from '../equipPlans.js';
import {processTrainingDay,recordTrainingMatch,POSITION_TICKS_PER_LEVEL} from '../training.js';
import {makeDemo} from '../demo.js';

const roster=(state,main,grade)=>ownPlayers(state).find(p=>primaryPosition(p)===main&&p.grade===grade);
const start=(state,p,pos)=>coachAction(state,'conversion',p.id,pos);
const advance=state=>advanceDay(state,{force:true}).state;
const nextDay=state=>{
  const day=state.clock.day++;
  processTrainingDay(state,day);
};
const session={menu:'basic',intensity:'normal'},rest={menu:'rest',intensity:'normal'};
const plan=(am=session,pm=session)=>({...am,pm});
const weekdays=state=>{state.club.training.week=[plan(),plan(),plan(),plan(),plan(),plan(rest,rest),plan(rest,rest)];};
const pending=state=>state.club.training.positionChanges??[];
const published=(state,id)=>state.inbox.flatMap(e=>(e.params?.positionChanges??[]).filter(c=>c.id===id));

let state=newGame(420);
weekdays(state);
const left=roster(state,'LB',1),other=roster(state,'CB',1);
left.play.pos.LW=11;
left.play.cond.concerns={playingTime:30,workload:0,missedWeeks:2};
for(const key of ['SPD','DRI','CRS','ACC'])left.play.ab[AB[key]]=left.play.development.ceiling[AB[key]];
left.play.ab[AB.STM]=left.play.ab[AB.TCK]=0;
const old=deserialize(serialize(state));
assert.deepEqual(old,state);
assert.ok(conversionOutlook(left,'LW').weeks>=8);
assert.throws(()=>start(state,left,'GK'),/本職以外/);
assert.throws(()=>start(state,roster(state,'GK',1),'FW'),/フィールドプレーヤー/);
assert.throws(()=>start(state,left,'LB'),/本職以外/);
assert.throws(()=>start(coachAction(state,'instruction',left.id,AB.PAS),left,'LW'),/使用済み/);
const withInstruction=advance(coachAction(state,'instruction',left.id,AB.PAS));
assert.throws(()=>start(withInstruction,left,'LW'),/個別指導中/);
const blocked=structuredClone(state);
blocked.inbox.push({need:true,done:false});
assert.throws(()=>start(blocked,left,'LW'),/先に届いた報告/);

state=start(state,left,'LW');
assert.equal(state.persons[left.id].play.cond.morale,left.play.cond.morale+3);
assert.deepEqual(state.club.actions.slots,[{kind:'conversion',target:left.id,position:'LW'}]);
assert.equal(state.meta.schemaVersion,old.meta.schemaVersion);
assert.deepEqual(checkState(state),[]);
const corrupt=structuredClone(state);
corrupt.persons[left.id].play.conversion.progress=10000;
assert.ok(checkState(corrupt).some(e=>e.includes('コンバート')));
state=advance(state);
assert.throws(()=>start(state,other,'FW'),/指導中の選手/);
assert.throws(()=>coachAction(state,'instruction',left.id,AB.PAS),/コンバート指導中/);
assert.equal(coachAction(state,'instruction',other.id,AB.PAS).persons[other.id].play.cond.instruction.ability,AB.PAS);
const resumed=deserialize(serialize(state));
assert.deepEqual(advance(resumed),advance(state));
assert.equal(resumed.persons[left.id].play.conversion.progress,resumed.persons[left.id].play.conversion.rate);
processTrainingDay(resumed,0); // 同じ日をもう一度処理しても増えない。
assert.deepEqual(resumed,state);
state=stopConversion(state,left.id);
assert.equal(state.club.actions.slots.length,0);
state=start(state,left,'LW');
assert.equal(state.persons[left.id].play.cond.morale,left.play.cond.morale+3); // 同じ反応は28日以内には重ならない。
assert.equal(conversionSessionsUsed(state.persons[left.id],state.clock.day),1);

const resting=state.persons[left.id];
resting.play.cond.injury={kind:'bruise',until:state.clock.day+1};
const beforeInjury=resting.play.conversion.progress;
state=advance(state);
assert.equal(state.persons[left.id].play.conversion.progress,beforeInjury);
state=advance(state);
assert.ok(state.persons[left.id].play.conversion.progress>beforeInjury);

// 参加した午後1コマだけ振り替え、翌週まで上限を保つ。
let training=newGame(421);
weekdays(training);
const trainee=roster(training,'LB',1);
trainee.play.pos.LW=15;
trainee.play.cond.concerns={playingTime:0,workload:20,missedWeeks:0}; // 意欲差を入れず通常練習を比較する。
training.club.training.week[2]=plan(rest,session);
const control=structuredClone(training);
training=start(training,trainee,'LW');
const factorBefore=positionFactor(trainee,'LW');
nextDay(training);nextDay(control);
const points=(s,id)=>s.club.training.progress[id].points;
assert.ok(points(control,trainee.id).some(n=>n>0));
assert.ok(points(training,trainee.id).every((n,k)=>Math.abs(n-points(control,trainee.id)[k]*.75)<=1));
assert.equal(training.persons[trainee.id].play.cond.fatigue,control.persons[trainee.id].play.cond.fatigue);
assert.equal(conversionSessionsUsed(training.persons[trainee.id],training.clock.day),1);
for(let i=0;i<20&&training.persons[trainee.id].play.conversion;i++)nextDay(training);
assert.equal(training.persons[trainee.id].play.pos.LW,16);
assert.ok(positionFactor(training.persons[trainee.id],'LW')>factorBefore);
assert.equal(primaryPosition(training.persons[trainee.id]),'LB');
assert.equal(training.persons[trainee.id].play.interactions.filter(e=>e.kind==='conversionComplete').length,1);

let matches=newGame(422);
const matchPlayer=roster(matches,'LB',1);
matchPlayer.play.pos.LW=15;
matchPlayer.play.positionExperience={LW:POSITION_TICKS_PER_LEVEL-1200};
matches=start(matches,matchPlayer,'LW');
const setup=baseSetup(matches);
const slot=slotPositions(setup.formation).indexOf('LW');
const previous=setup.selection.indexOf(matchPlayer.id);
assert.ok(slot>=0&&previous>=0);
[setup.selection[slot],setup.selection[previous]]=[setup.selection[previous],setup.selection[slot]];
const friendly=prepareFriendly(matches,setup),result={engine:ENGINE_VERSION,finished:true,
  check:'test',input:friendly.input,events:[[1200,8]],score:[0,0],shots:[0,0]};
matches=completeFriendly(matches,friendly,result);
assert.equal(matches.persons[matchPlayer.id].play.pos.LW,16);
assert.equal(matches.persons[matchPlayer.id].play.positionExperience.LW,0);
assert.equal(matches.persons[matchPlayer.id].play.conversion,undefined);
assert.equal(pending(matches).filter(e=>e.source==='match').length,1);
assert.throws(()=>completeFriendly(matches,friendly,result),/保存先/);
assert.deepEqual(checkState(matches),[]);
for(let i=0;i<6;i++)matches=advance(matches);
assert.equal(published(matches,matchPlayer.id).length,2);
assert.equal(pending(matches).length,0);
assert.deepEqual(deserialize(serialize(matches)),matches);

let seniorState=newGame(423);
const senior=roster(seniorState,'FW',3);
const seniorPos='CB';
seniorState=start(seniorState,senior,seniorPos);
assert.ok(retireSeniors(seniorState));
assert.equal(seniorState.persons[senior.id].play.conversion,undefined);

let yearEnd=await makeDemo('year-end',424);
const promoted=roster(yearEnd,'LB',1);
yearEnd=start(yearEnd,promoted,'LW');
const newYear=startNextSeason(yearEnd);
assert.equal(newYear.persons[promoted.id].grade,2);
assert.equal(newYear.persons[promoted.id].play.conversion.position,'LW');
assert.ok(newYear.persons[promoted.id].play.conversion.rate===yearEnd.persons[promoted.id].play.conversion.rate);
assert.deepEqual(checkState(newYear),[]);

const environment=newGame(425);
const pupil=roster(environment,'CM',1);
pupil.play.pos.AM=8;
environment.club.training.week[2]=plan({menu:'pass',intensity:'normal'},rest);
const schoolType=structuredClone(environment),facility=structuredClone(environment),equipment=setEquipPlan(environment,'reboundBoard',1);
equipment.club.equipSub.now={...equipment.club.equipSub.next}; // 今月から効く状態を直接作る
schoolType.schools[schoolType.ownSchool].kind='private';
facility.schools[facility.ownSchool].facility=3;
const compared=[environment,schoolType,facility,equipment].map(s=>{
  const next=start(s,pupil,'AM');
  nextDay(next);
  return next;
});
for(const variant of compared.slice(1))assert.deepEqual(variant.persons[pupil.id].play.conversion,compared[0].persons[pupil.id].play.conversion);
const passing=AB.PAS;
assert.ok(points(compared[2],pupil.id)[passing]>points(compared[0],pupil.id)[passing]);
assert.ok(points(compared[3],pupil.id)[passing]>points(compared[0],pupil.id)[passing]);

let limits=newGame(426);
weekdays(limits);
const persistent=roster(limits,'FW',1);
limits=start(limits,persistent,'CB');
for(let i=0;i<9;i++)nextDay(limits); // 2週目の木曜まで
assert.equal(conversionSessionsUsed(limits.persons[persistent.id],limits.clock.day),4);
limits=stopConversion(limits,persistent.id);
limits=start(limits,persistent,'CB');
const capped=limits.persons[persistent.id].play.conversion;
assert.equal(capped.sessions,4);
nextDay(limits); // 5コマ目になる金曜は通常練習だけ。
assert.equal(capped.progress,0);
for(let i=0;i<3;i++)nextDay(limits);
assert.equal(capped.progress,capped.rate);
console.log('OK conversion: action, exclusion, reaction, sessions, save, match, retirement, promotion');

if(process.argv.includes('--measure')){
  const schools=[['公立弱小','public','weak'],['私立中堅','private','standard'],['私立強豪','private','strong']];
  const samples=[['近い','LB','LW',11],['中間','CM','AM',8],['遠い','FW','CB',4]];
  const rows=[];
  for(const [school,schoolKind,level] of schools){
    for(const [label,main,pos,initial] of samples){
      const weeks=[[],[]],uncoached=[];
      for(let seed=1;seed<=30;seed++){
        const scenario=newGame(seed,{pref:'kanagawa',schoolKind,level});
        weekdays(scenario);
        const p=roster(scenario,main,1),id=p.id;
        p.play.pos[pos]=initial;
        // 同じ選手・週4コマを比較する。日曜に60分出場／終日休養の差だけを加える。
        scenario.schools[scenario.ownSchool].roster=[id];
        for(let mode=0;mode<3;mode++){
          const local=mode<2?start(scenario,p,pos):structuredClone(scenario);
          const player=local.persons[id];
          const formation=['4-3-3','4-2-3-1','4-4-2'].find(f=>slotPositions(f).includes(pos));
          const slot=slotPositions(formation).indexOf(pos);
          const players=Array.from({length:11},(_,i)=>({id:i===slot?id:null}));
          while(local.clock.day<365&&(mode===2||player.play.conversion)){
            const day=local.clock.day;
            if(mode===1&&(day+3)%7===0)recordTrainingMatch(local,{
              input:{teams:[{formation,players,bench:[]}],rules:{injury:true}},
              events:[[60*1200,8]]
            },`measure:${day}`);
            nextDay(local);
          }
          if(mode===2)uncoached.push(player.play.pos[pos]-initial);
          else {
            assert.equal(player.play.pos[pos],16);
            weeks[mode].push(Math.ceil(local.clock.day/7));
          }
        }
      }
      const summary=nums=>{
        nums.sort((a,b)=>a-b);
        return `${(nums[14]+nums[15])/2} [${nums[0]}–${nums.at(-1)}]`;
      };
      rows.push({school,label,initial,practice:summary(weeks[0]),withMatches:summary(weeks[1]),uncoached:Math.max(...uncoached)});
    }
  }
  console.table(rows);

  // 上限側の試算。休養で週4コマを確保し、完了直後から次の遠い位置を指導する。
  let fast=newGame(427,{pref:'kanagawa',schoolKind:'private',level:'strong'});
  weekdays(fast);
  const subject=roster(fast,'FW',1),id=subject.id;
  fast.schools[fast.ownSchool].roster=[id];
  const targets=Object.keys(subject.play.pos).filter(pos=>!['GK','FW'].includes(pos));
  for(const pos of targets)subject.play.pos[pos]=4;
  subject.play.ab[AB.DEC]=subject.play.ab[AB.TRP]=200;
  subject.pers.work=100;
  const completions=[0,0,0];
  while(fast.clock.day<dayFromDate(2029,4,1)){
    const year=calendar(fast.clock.day).season-2026;
    let p=fast.persons[id];
    p.grade=year+1;
    if(!p.play.conversion){
      const pos=targets.find(key=>p.play.pos[key]<16);
      if(pos)fast=start(fast,p,pos);
      p=fast.persons[id];
    }
    const hadConversion=!!p.play.conversion;
    nextDay(fast);
    if(hadConversion&&!p.play.conversion)completions[year]++;
  }
  console.log('遠い位置の連続指導・1〜3年目の完了件数',completions);
  assert.ok(completions.every(n=>n<3));
}

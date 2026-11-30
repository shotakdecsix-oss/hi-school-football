import assert from 'node:assert/strict';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {ownPlayers} from '../players.js';
import {initialTraits,compatibleTrait,isNewTrait,validTraits,validTraitProgress,recordTraitTraining,recordTraitMatch,reviewTraitMonth} from '../traits.js';
import {processTrainingDay,recordTrainingMatch} from '../training.js';
import {processReports} from '../seasonReview.js';
import {baseSetup,prepareFriendly,completeFriendly,replayInput,validMatchInput,matchRecord} from '../friendly.js';
import {prepareOfficial,createSeason,nextOwnMatch} from '../competitions.js';
import {MatchSession} from '../matchSession.js';
import {serialize,deserialize,pack,unpack} from '../save.js';
import {checkState} from '../check.js';
import {dayFromDate} from '../clock.js';
import {ensureCandidates,enrollRecruits} from '../recruiting.js';
import {PURPOSE} from '../rng.js';

const initial=newGame(1),players=ownPlayers(initial),before=structuredClone(initial);
assert.equal(new Set(Object.values(PURPOSE)).size,Object.values(PURPOSE).length,'乱数用途番号をほかの機能と重複させない');
assert.equal(initial.meta.schemaVersion,SCHEMA_VERSION);assert.deepEqual(newGame(1),initial);
assert.ok(players.some(p=>p.play.traits.length));assert.ok(players.some(p=>!p.play.traits.length));
for(const p of players){assert.ok(p.play.traits.filter(id=>!isNewTrait(id)).length<=2);assert.ok(validTraits(p.play.traits));assert.ok(validTraitProgress(p.play.traitProgress,p.play.traits,0));}
for(const ids of [['unknown'],['one_touch','one_touch'],['one_touch','hold_ball'],['big_stage','big_stage_weak'],['one_touch','cut_in','clutch','long_shot','inspire']])assert.ok(!validTraits(ids));
assert.ok(!compatibleTrait(['one_touch'],'hold_ball'));
const keeper=players.find(p=>p.play.pos.GK===20);
for(let seed=0;seed<50;seed++)assert.ok(initialTraits(seed,'keeper','GK',{ab:keeper.play.ab,pers:keeper.pers,body:keeper.play.body}).every(id=>!['run_behind','cut_in','hold_ball','body_block','long_shot'].includes(id)));

const training=structuredClone(initial),[active,resting,hurt,retired]=ownPlayers(training);
training.club.training.overrides[0]={menu:'basic',intensity:'normal',pm:{menu:'basic',intensity:'normal'}};
training.club.training.restThreshold=60;resting.play.cond.fatigue=70;hurt.play.cond.injury={kind:'sprain',until:5};retired.life.now.role='retired-player';
training.clock.day=1;processTrainingDay(training,0);
assert.equal(active.play.traitProgress.practice.basic,2);
for(const p of [resting,hurt,retired])assert.deepEqual(p.play.traitProgress.practice,{});
const xp=structuredClone(active.play.traitProgress);processTrainingDay(training,0);assert.deepEqual(active.play.traitProgress,xp);
recordTraitTraining(active,[{menu:'pass'},{menu:'rest'}],1);assert.equal(active.play.traitProgress.practice.pass,1);
recordTraitTraining(active,[{menu:'pass'},{menu:'pass'}],1);assert.equal(active.play.traitProgress.practice.pass,1);

const appearances=structuredClone(initial),setup=baseSetup(appearances),session=prepareFriendly(appearances,setup);
// 公開イベント形式: 交代60分・退場10分。出場していない控えは経験を得ない。
const events=[[10*1200,14,0,3,2],[60*1200,10,0,2,4,1],[90*1200,5]];
recordTrainingMatch(appearances,{input:session.input,events},'fixture-1');
assert.equal(appearances.persons[setup.selection[3]].play.traitProgress.matchTicks,10*1200);
assert.equal(appearances.persons[setup.selection[2]].play.traitProgress.matchTicks,60*1200);
assert.equal(appearances.persons[setup.selection[15]].play.traitProgress.matchTicks,30*1200);
assert.equal(appearances.persons[setup.selection[12]].play.traitProgress.matchTicks,0);
const a=appearances.persons[setup.selection[1]],ticks=a.play.traitProgress.matchTicks;
recordTraitMatch(a,'fixture-1',108000,0);recordTraitMatch(a,'fixture-2',108000,0);assert.equal(a.play.traitProgress.matchTicks,ticks,'1日90分の学習上限・同じ試合は二重加算しない');
recordTraitMatch(a,'fixture-3',36000,1);assert.equal(a.play.traitProgress.matchTicks,ticks+36000);

function ready(){const s=newGame(10);s.clock.day=30;for(const p of ownPlayers(s))p.play.traitProgress.practice={basic:100,pass:100,shoot:100,defense:100,physical:100,running:100,setplay:100,tactics:100,scrimmage:100};return s;}
const s=ready(),copy=deserialize(serialize(s));
processReports(s,29);processReports(copy,29);assert.deepEqual(copy,s,'保存再開で同じ発現と報告');
const report=s.inbox.find(e=>e.kind==='monthly');assert.ok(report.params.traits?.length,'固定シードの発現を月次報告で通知');
const repeated=structuredClone(s);assert.deepEqual(reviewTraitMonth(repeated,0,30),[],'同月は引き直さない');assert.deepEqual(repeated,s);
for(const e of report.params.traits){const p=s.persons[e.id];assert.ok(p.play.traits.includes(e.trait));assert.equal(p.play.traitProgress.history.at(-1).trait,e.trait);}
assert.deepEqual(checkState(s),[]);assert.deepEqual(deserialize(serialize(s)),s);
const noExperience=newGame(1);noExperience.clock.day=30;assert.deepEqual(reviewTraitMonth(noExperience,0,30),[]);
const full=ready();for(const p of ownPlayers(full))p.play.traits=['one_touch','run_behind','long_shot','cut_in'];assert.deepEqual(reviewTraitMonth(full,0,30),[]);
const stopped=ready();for(const p of ownPlayers(stopped))p.life.now.role='retired-player';assert.deepEqual(reviewTraitMonth(stopped,0,30),[]);
for(const mutate of [p=>p.play.traits.push('unknown'),p=>p.play.traitProgress.practice.pass=-1,p=>p.play.traitProgress.matchTicks=Infinity,p=>p.play.traitProgress.lastMonth=999999,p=>p.play.traitProgress.history=[{trait:'one_touch',day:99999,reason:'pass'}]]){
  const bad=structuredClone(initial);mutate(ownPlayers(bad)[0]);assert.ok(checkState(bad).length);assert.throws(()=>serialize(bad));
}
const legacy=pack(initial);legacy.schemaVersion=legacy.meta.schemaVersion=17;
for(const p of Object.values(legacy.world.persons)){p.play.traits=[];delete p.play.traitProgress;}
const legacyPlayers=structuredClone(legacy.world.persons),up=unpack(legacy);assert.equal(up.meta.schemaVersion,SCHEMA_VERSION);assert.deepEqual(up.persons,legacyPlayers,'旧人物に初期特性・過去経験を後付けしない');

const intake=newGame(71);intake.clock.day=dayFromDate(2026,10,1);ensureCandidates(intake);
const recruit=intake.persons[intake.recruit.pool[0]],originalTraits=recruit.play.traits.slice();
intake.recruit.offers[recruit.id]='invited';Object.assign(recruit.pers,{local:100,coop:100,amb:0});
intake.clock.day=dayFromDate(2027,4,1);enrollRecruits(intake,2027);
assert.equal(recruit.grade,1);assert.deepEqual(recruit.play.traits,originalTraits,'勧誘した本人の特性を維持');
assert.equal(recruit.play.traitProgress.startDay,intake.clock.day);assert.deepEqual(recruit.play.traitProgress.practice,{});

// 発現後の特性が先発・控え・交代・保存済み試合入力へ渡る。
const matchState=ready();processReports(matchState,29);const sel=baseSetup(matchState),input=prepareFriendly(matchState,sel);
const all=[...input.input.teams[0].players,...input.input.teams[0].bench];
for(const p of all)assert.deepEqual(p.traits||[],matchState.persons[p.id].play.traits);
const game=new MatchSession(input.input);game.advance(1200);game.substitute(1,0);game.advance(Infinity);
const result=game.result(),saved=completeFriendly(matchState,input,result),record=saved.matches[input.id];
const rawEvent=[100,13,0,1,12,-0,1,0],canonical=matchRecord({...result,events:[rawEvent]});
assert.ok(!Object.is(canonical.sum.ev[0][5],-0));assert.ok(Object.is(rawEvent[5],-0),'JSON保存用の正規化で生ログを変えない');
const replay=new MatchSession(replayInput(record));replay.advance(Infinity);assert.equal(replay.result().check,result.check);
assert.equal(validMatchInput(result.input),true);const badInput=structuredClone(result.input);badInput.teams[0].players[0].traits=['bad'];assert.equal(validMatchInput(badInput),false);
const season=createSeason(newGame(10)),fixture=nextOwnMatch(season);season.clock.day=fixture.day;
const official=prepareOfficial(season,baseSetup(season),fixture.id);assert.deepEqual(official,prepareOfficial(season,baseSetup(season),fixture.id));
assert.ok([...official.input.teams[1].players,...official.input.teams[1].bench].some(p=>p.traits?.length),'相手も同じ初期特性ルールを使う');
const changed=prepareOfficial(season,{...baseSetup(season),formation:'4-3-3'},fixture.id);
assert.deepEqual([...changed.input.teams[1].players,...changed.input.teams[1].bench].map(p=>p.traits),[...official.input.teams[1].players,...official.input.teams[1].bench].map(p=>p.traits),'自校の陣形で相手の特性を引き直さない');
assert.deepEqual(initial,before,'元の状態を変更しない');
console.log('OK 特性B案: 初期生成・排他・実練習/休養/怪我/引退・交代/退場の分数・経験上限・月次/再開/二重判定・保存検査・実試合再生・相手特性');

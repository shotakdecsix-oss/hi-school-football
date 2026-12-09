import assert from 'node:assert/strict';
import { TRAITS } from '../../data/traits.js';
import { COMBOS } from '../../data/combos.js';
import { AB } from '../../engine/abil.js';
import { createMatch, digestMatch, run } from '../../engine/match.js';
import { newGame } from '../state.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { dayFromDate } from '../clock.js';
import { baseSetup, prepareFriendly } from '../friendly.js';
import { createSeason, nextOwnMatch, previewOpponent, prepareOfficial } from '../competitions.js';
import { isNewTrait, NEW_TRAIT_MONTHLY_CHANCE, TRAIT_MONTHLY_CHANCE, validTraits, recordTraitMatch, reviewTraitMonth } from '../traits.js';
import { randomInt, PURPOSE } from '../rng.js';
import { processReports } from '../seasonReview.js';
import { serialize, deserialize } from '../save.js';
import { traitIcons } from '../../ui/playerLabel.js';
import { seedWhere } from './seedSearch.js';

const ids=TRAITS.map(t=>t.id).filter(isNewTrait);
assert.equal(ids.length,9);
assert.ok(!validTraits(['playmaker','captain']));
assert.ok(validTraits(['captain','long_feed','free_kick','big_stage']));
assert.ok(!COMBOS.some(c=>c.a==='captain'||c.b==='captain'));
for(const t of traitIcons({traits:ids})){
  assert.notEqual(t.icon,'◆');
  if(t.id!=='captain')assert.doesNotMatch(t.desc,/能力効果|いまは/); // B90（v60・v61）で試合に効く
  else assert.match(t.desc,/能力効果/);
}

let intake;
seedWhere(110000,seed=>{
  intake=newGame(seed);
  return ownPlayers(intake).some(p=>p.play.traits.some(isNewTrait));
},{label:'新特性を持つ新入生'});
const admitted=ownPlayers(intake).filter(p=>p.play.traits.some(isNewTrait));
assert.ok(admitted.every(p=>p.grade===1&&p.play.traitProgress.history.some(e=>e.reason==='admission'&&e.day===0)));
const weekly=(state,day)=>{
  const item={id:`e${(state.meta.nextId.e++).toString(36)}`,day,kind:'growth',params:{changes:[],menus:{basic:7}},need:false,done:false};
  state.inbox.push(item);
  state.clock.day=day;
  return item;
};
const firstWeek=weekly(intake,6);
processReports(intake,5);
assert.deepEqual(firstWeek.params.traits.map(g=>g.id),admitted.map(p=>p.id));
assert.equal(weekly(intake,13).params.traits,undefined);
processReports(intake,12);
assert.equal(intake.inbox.at(-1).params.traits,undefined,'入部は最初の週報だけ');
assert.deepEqual(deserialize(serialize(intake)),intake);

const s=newGame(1), striker=ownPlayers(s).find(p=>p.grade===2&&primaryPosition(p)==='FW');
const next=dayFromDate(2026,5,1), month=2026*12+3;
s.meta.seed=seedWhere(120000,seed=>randomInt(seed,PURPOSE.comboTraitRoll,striker.id,month,0,999)<NEW_TRAIT_MONTHLY_CHANCE&&
  randomInt(seed,PURPOSE.traitEmerge,striker.id,month,0,999)>=TRAIT_MONTHLY_CHANCE,{max:300,label:'既存と競合しない新特性の月次抽選'});
striker.play.traits=[];
striker.play.traitProgress.practice={shoot:24};
s.clock.day=next;
assert.ok(!reviewTraitMonth(structuredClone(s),0,next).some(e=>e.id===striker.id),'練習だけでは発現しない');
recordTraitMatch(striker,'a',90*1200,20);
const lowPractice=structuredClone(s);
lowPractice.persons[striker.id].play.traitProgress.practice.shoot=23;
assert.ok(!reviewTraitMonth(lowPractice,0,next).some(e=>e.id===striker.id),'出場しても練習不足なら発現しない');
const full=structuredClone(s);
full.persons[striker.id].play.traits=['cut_in','long_shot','hold_ball','big_stage'];
assert.ok(!reviewTraitMonth(full,0,next).some(e=>e.id===striker.id),'満枠なら得ない');
const already=structuredClone(s);
already.persons[striker.id].play.traits=['captain'];
assert.ok(!reviewTraitMonth(already,0,next).some(e=>e.id===striker.id),'新特性2件目を得ない');

const sameDay=weekly(s,next), copy=deserialize(serialize(s));
processReports(s,next-1);
processReports(copy,next-1);
assert.deepEqual(copy,s,'保存して進め直しても同じ発現と週報');
const entry={trait:'finisher',day:next,reason:'shoot'};
assert.deepEqual(striker.play.traitProgress.history.at(-1),entry);
assert.deepEqual(sameDay.params.traits,[{id:striker.id,...entry}]);
assert.deepEqual(s.inbox.find(e=>e.kind==='monthly').params.traits,[{id:striker.id,...entry}]);
assert.deepEqual(reviewTraitMonth(s,0,next),[]);
const nextWeek=weekly(s,next+7);
processReports(s,next+6);
assert.equal(nextWeek.params.traits,undefined,'月次の発現を二週に重ねない');

const leadership=newGame(5), leader=ownPlayers(leadership).find(p=>p.grade===2&&primaryPosition(p)==='GK');
leadership.clock.day=next;
leadership.meta.seed=seedWhere(130000,seed=>randomInt(seed,PURPOSE.comboTraitRoll,leader.id,month,0,999)<NEW_TRAIT_MONTHLY_CHANCE&&
  randomInt(seed,PURPOSE.traitEmerge,leader.id,month,0,999)>=TRAIT_MONTHLY_CHANCE,{max:300,label:'キャプテンシーの月次抽選'});
leader.pers.coop=65;
leader.play.ab[AB.LDR]=120;
leader.play.traits=[];
leader.play.traitProgress.practice={tactics:24};
for(let day=1;day<=3;day++)recordTraitMatch(leader,`leader:${day}`,108000,day);
assert.ok(!reviewTraitMonth(structuredClone(leadership),0,next).some(e=>e.id===leader.id));
recordTraitMatch(leader,'leader:4',108000,4);
assert.ok(reviewTraitMonth(leadership,0,next).some(e=>e.id===leader.id&&e.trait==='captain'));

let world, fixture;
seedWhere(140000,seed=>{
  world=createSeason(newGame(seed)); fixture=nextOwnMatch(world);
  return previewOpponent(world,fixture).players.some(p=>p.traits.some(isNewTrait));
},{label:'新特性を持つ簡易校'});
const opponentNew=game=>previewOpponent(world,game).players.map(p=>p.traits.filter(isNewTrait));
assert.deepEqual(opponentNew({...fixture,day:fixture.day+7}),opponentNew(fixture),'同一校・年度では試合日を変えても固定');
world.clock.day=fixture.day;
const official=prepareOfficial(world,baseSetup(world),fixture.id);
assert.equal(official.input.teams[1].link,undefined);
assert.deepEqual(official.input.teams[1].players.map(p=>(p.traits||[]).filter(isNewTrait)),opponentNew(fixture));

const base=prepareFriendly(intake,baseSetup(intake)).input;
for(const t of base.teams)for(const p of [...t.players,...t.bench])p.traits=(p.traits||[]).filter(id=>!isNewTrait(id));
const ACTIVE=['playmaker','finisher','press_resist','second_ball','link_up','target_man','overlap','switch_play']; // B90（v60・v61）で試合に効く。captain だけ効かない
const addIds=list=>{const x=structuredClone(base);for(const t of x.teams)list.forEach((id,i)=>t.players[i+1].traits.push(id));return x;};
const baseline=createMatch(base), extra=createMatch(addIds(ids.filter(id=>!ACTIVE.includes(id)))), active=createMatch(addIds(ACTIVE));
run(baseline);run(extra);run(active);
assert.equal(digestMatch(extra),digestMatch(baseline),'効かない新特性（captain）の追加で試合結果は変わらない');
assert.notEqual(digestMatch(active),digestMatch(baseline),'B90 の8件は試合結果を変える');
assert.deepEqual(extra.log,baseline.log);
console.log('OK 新特性：入部・練習と出場・枠の共用・報告と保存・簡易校の固定・結果一致');

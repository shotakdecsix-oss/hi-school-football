import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {baseSetup,prepareFriendly,completeFriendly,replayInput} from '../friendly.js';
import {deserialize,serialize} from '../save.js';
import {MatchSession,EVENT} from '../matchSession.js';
import {sentOffSlots} from '../matchClock.js';
import {tenZonesTab} from '../../engine/zones.js';
import {snapshot,restore,digestMatch,createMatch,run} from '../../engine/match.js';
import {ENGINE_VERSION} from '../../engine/consts.js';
import {seedWhere} from './seedSearch.js';
import {incidentCuts,subCuts} from '../../ui/cutIn.js';

const old=deserialize(readFileSync(new URL('../fixtures/v18-match.json',import.meta.url),'utf8'));
assert.equal(old.meta.schemaVersion,SCHEMA_VERSION);
const oldRecord=Object.values(old.matches).find(m=>m.own);
// 旧セーブの試合記録。エンジンの版が同じときだけ通しの再生がチェック値と一致する。版が違う記録は再生せず、結果の要約だけ読む
// （ui/matches.js: 「エンジンの版が違うため、結果の要約だけ表示します」）。再生の一致は、現行版で作った記録で下の「保存→再生」が確かめる。
assert.ok(oldRecord.own.engine<=ENGINE_VERSION&&oldRecord.own.sum&&typeof oldRecord.own.check==='string','旧版試合記録の要約と値');
if(oldRecord.own.engine===ENGINE_VERSION){const oldReplay=new MatchSession(replayInput(oldRecord));
  oldReplay.advance(Infinity);assert.equal(oldReplay.result().check,oldRecord.own.check,'同じ版の試合記録の再生');}
const state=newGame(842),session=prepareFriendly(state,baseSetup(state));
// 自校の負傷離脱で最初に止まる試合を探す（エンジンの版が変わると、負傷が出る試合のシードも変わる）
const injuryOf=seed=>{const i=structuredClone(session.input);i.seed=seed;const g=new MatchSession(i),f=g.advance(Infinity,{ownRed:true,ownInjury:true});
  return f.stopped===EVENT.INJURY&&f.events.some(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===1)&&g.injuryOptions(f.events.find(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===1)[3]).some(x=>!x.reason);};
session.input.seed=seedWhere(44,injuryOf,{label:'自校の負傷離脱'});
const game=new MatchSession(session.input),v=game.advance(Infinity,{ownRed:true,ownInjury:true});
const injury=v.events.find(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===1);
assert.ok(injury);assert.equal(v.stopped,EVENT.INJURY);
const slot=injury[3],options=game.injuryOptions(slot),choice=options.find(x=>!x.reason);
assert.ok(choice);
const beforeInvalid=snapshot(game.match);assert.throws(()=>game.injurySub(slot,-1),/控え/);assert.deepEqual(snapshot(game.match),beforeInvalid,'不正な選択で試合を変更しない');
const speedGame=new MatchSession(session.input);speedGame.advance(Math.max(0,injury[0]-40));let watched;
for(let i=0;i<20;i++){watched=speedGame.watch(10,2,Infinity,{ownRed:true,ownInjury:true});if(watched.stopped)break;}
assert.equal(watched.stopped,EVENT.INJURY,'10倍速でも離脱で止まる');
game.injurySub(slot,choice.bench);game.advance(Infinity);
const result=game.result(),saved=deserialize(serialize(completeFriendly(state,session,result)));
assert.ok(result.events.some(e=>e[1]===EVENT.SUB&&e[2]===0&&e[3]===slot&&e[4]===choice.bench&&e[6]===1),'指定した控えが負傷交代で入る');
const cuts=incidentCuts(session.input,result.events,0,{}),subs=subCuts(session.input,result.events,0,{});assert.ok(cuts.some(c=>c.kind==='injury'&&c.t===injury[0])&&subs.some(c=>c.own&&c.title==='負傷交代'&&c.pairs.some(p=>p.in.no===session.input.teams[0].bench[choice.bench].no)),'B96/B120 負傷と負傷交代（IN/OUT）のカットイン');
const rec=Object.values(saved.matches).find(m=>m.own),input=replayInput(rec);
assert.ok(input.changes.some(c=>c.type==='injsub'&&c.slot===slot&&c.bench===choice.bench));
const again=new MatchSession(input);again.advance(Infinity);assert.equal(again.result().check,result.check,'手動負傷交代の保存→再生');
const partial=new MatchSession(session.input);partial.advance(Infinity,{ownRed:true,ownInjury:true});partial.injurySub(slot,choice.bench);
const snap=snapshot(partial.match),restored=createMatch(partial.input);restore(restored,snap);run(restored,Infinity);assert.equal(digestMatch(restored),result.check,'負傷選択後の状態復元');
assert.deepEqual(sentOffSlots([[5,17,0,3,2,2]],5),[3]);
assert.ok(tenZonesTab(input.teams[0].formation,input.teams[0].zones,3));
const short=structuredClone(session.input);short.teams[0].bench=[];
// 控えがいない試合で、自校の負傷離脱（交代できない＝10人）が起き、離脱した選手が持ち場0（GK）でない試合を探す
short.seed=seedWhere(session.input.seed,seed=>{const i=structuredClone(short);i.seed=seed;const t=new MatchSession(i);let r=t.advance(Infinity,{ownRed:true,ownInjury:true});
  while(!r.events.some(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===2)&&!r.finished)r=t.advance(Infinity,{ownRed:true,ownInjury:true});
  return !r.finished&&sentOffSlots(r.events,r.frame.t)[0]>0;},{label:'控えなしの自校の負傷離脱'});
const ten=new MatchSession(short);let v10=ten.advance(Infinity,{ownRed:true,ownInjury:true});
while(!v10.events.some(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===2)&&!v10.finished)v10=ten.advance(Infinity,{ownRed:true,ownInjury:true});
const gone=sentOffSlots(v10.events,v10.frame.t)[0];assert.ok(gone>0);ten.zones(tenZonesTab(short.teams[0].formation,short.teams[0].zones,gone),gone);ten.advance(Infinity);
const tenResult=ten.result(),tenAgain=new MatchSession(tenResult.input);tenAgain.advance(Infinity);assert.equal(tenAgain.result().check,tenResult.check,'負傷で10人の配置変更を再生');
console.log('OK 旧v18試合の読込と再生・負傷手動交代の保存再生・10人配置');

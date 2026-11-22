import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {baseSetup,saveBaseSetup,prepareFriendly,completeFriendly,replayInput,validMatchInput,matchRecord,validateSetup} from '../friendly.js';
import {MatchSession,commentary} from '../matchSession.js';
import {ZONES} from '../../data/zones.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {readPreference} from '../../ui/preferences.js';
import {pitchNames} from '../../ui/pitchNames.js';
import {fitnessPlanning,readiness} from '../fitnessPlanning.js';
import {processTrainingDay,matchFatigueIncrease,REST_RECOVERY} from '../training.js';

const state=newGame(842),setup=baseSetup(state),before=structuredClone(state);
setup.setp={ck:4,fk:6,pk:10,ckStyle:'short',fkStyle:'shoot'};
setup.zones10={'5':structuredClone(ZONES[setup.formation])};setup.zones10['5'].def[1][0]='0a 1a';
const saved=saveBaseSetup(state,setup),restored=deserialize(serialize(saved));
assert.deepEqual(baseSetup(restored).setp,setup.setp);assert.deepEqual(baseSetup(restored).zones10,setup.zones10);
assert.deepEqual(state,before);assert.deepEqual(checkState(restored),[]);
const session=prepareFriendly(restored,baseSetup(restored));
assert.deepEqual(session.input.teams[0].zones10,setup.zones10);assert.deepEqual(session.input.teams[0].setp,setup.setp);
assert.ok(session.input.teams[1].players.every(p=>!p.name.startsWith('相手 ')));
assert.deepEqual(prepareFriendly(restored,baseSetup(restored)),session,'仮相手の名前も種から再現');
for(const bad of [{setp:{pk:11}},{setp:{fkStyle:'invalid'}},{zones10:{'0':setup.zones10['5']}},{zones10:{'5':{att:[],def:[]}}}]) {
  assert.throws(()=>validateSetup(restored,{...setup,...bad}),/不正/);
}
const broken=structuredClone(restored);broken.club.tactics[0].setp.ck=11;assert.ok(checkState(broken).length);
const game=new MatchSession(session.input),result=game.advance(Infinity);const record={own:matchRecord({...result,check:game.result().check})};
assert.ok(validMatchInput(replayInput(record)));const replay=new MatchSession(replayInput(record));replay.advance(Infinity);
assert.equal(replay.result().check,game.result().check,'setp/zones10を保存して通し再生');
const complete=completeFriendly(restored,session,game.result()),load=fitnessPlanning(complete),id=setup.selection[1];
assert.ok(load.recent.get(id).minutes>0);assert.deepEqual(completeFriendly(restored,session,game.result()),complete);
const original=structuredClone(complete);readiness(complete.persons[id]);fitnessPlanning(complete);assert.deepEqual(complete,original);

// 連戦・休養の既存計算を確認（公開試合記録からの加算と実際の日送り処理）。
assert.equal(matchFatigueIncrease(80),39);assert.equal(REST_RECOVERY,32);
const tired=structuredClone(complete),p=tired.persons[id];p.play.cond.fatigue=80;
processTrainingDay(tired,0);assert.equal(p.play.cond.fatigue,76,'出場した試合日の回復は4');
tired.clock.day=1;tired.club.training.overrides[1]={menu:'rest',intensity:'normal',pm:{menu:'rest',intensity:'normal'}};
processTrainingDay(tired,1);assert.equal(p.play.cond.fatigue,44,'終日休養は32回復');
assert.equal(readiness(p).afterRest,12);assert.equal(readiness(p).factor,85);
const later=structuredClone(complete);later.clock.day=7;assert.equal(fitnessPlanning(later).recent.size,0,'7日の集計窓');

const storage=new Map([['fb3d:q','2']]),adapter={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
const opts={legacy:'fb3d:q',parse:Number,valid:v=>Number.isInteger(v)&&v>=0&&v<=2};
assert.equal(readPreference('match.q',1,opts,adapter),2);assert.equal(storage.get('hsf:ui:match.q'),'2');
storage.set('hsf:ui:match.q','0');assert.equal(readPreference('match.q',1,opts,adapter),0,'低画質の0も保持');
storage.set('hsf:ui:match.q','99');storage.set('fb3d:q','oops');assert.equal(readPreference('match.q',1,opts,adapter),1);
assert.equal(readPreference('x',false,{}, {getItem(){throw Error('blocked');}}),false);
const players=[[{no:1,name:'佐藤 一郎'},{no:2,name:'佐藤 二郎'},{no:3,name:'とてもとても長い名字 花子'}]],names=pitchNames(players);
assert.notEqual(names[0].name,names[1].name);assert.ok(Array.from(names[2].name).length<=8);assert.equal(players[0][0].name,'佐藤 一郎');
assert.ok(commentary(session.input,[[100,14,0,1,3]])[0].text.includes('2枚目の警告で退場'));
console.log('OK v38引継ぎ: setp/zones10の保存・入力・実試合再生、不正値拒否、連戦の疲労/回復、体調集計、表示設定移行、同姓/長名');

import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {baseSetup,prepareFriendly,validMatchInput,matchRecord,replayInput,completeFriendly} from '../friendly.js';
import {MatchSession,EVENT,commentary} from '../matchSession.js';
import {matchTimeLabel,matchTargetTick,sentOffSlots} from '../matchClock.js';
import {ZONES} from '../../data/zones.js';
import {serialize,deserialize} from '../save.js';
import {checkState} from '../check.js';
import {seedWhere} from './seedSearch.js';
import {incidentCuts} from '../../ui/cutIn.js';

const min=n=>n*1200,rules={half:45,et:15},events=[[min(45),EVENT.ADDED,1,2],[min(47.5),EVENT.HALF,0,0],
  [min(92.5),EVENT.ADDED,2,3],[min(96),EVENT.ET,0,0],[min(112),EVENT.HALF,0,0],[min(128),EVENT.PK,0,0]];
assert.equal(matchTimeLabel(rules,events,min(46.5),{half:1,pend:min(45),added:2}),'45:00 +1:30');
assert.equal(matchTimeLabel(rules,events,min(48.5),{half:2,pend:min(92.5),added:0}),'46:00');
assert.equal(matchTimeLabel(rules,events,min(94.5)),'90:00 +2:00');
assert.equal(matchTimeLabel(rules,events,min(97)),'91:00');
assert.equal(matchTimeLabel(rules,events,min(113)),'106:00');
assert.equal(matchTimeLabel(rules,events,min(129)),'PK戦');
assert.equal(matchTimeLabel(rules,events,min(47.5)),'45:00 +2:30','前半終了そのものは前半の時計');
assert.equal(matchTimeLabel({half:35,et:10},[],min(36)),'35:00 +1:00');
assert.equal(matchTimeLabel(rules,[[min(45),EVENT.HALF,0,0],[min(90),EVENT.FULL,0,0]],min(90)+1,{half:2,pend:min(90)+1,added:0}),'90:00','笛の直後の1tickを追加時間と表示しない');
assert.equal(matchTargetTick(rules,{half:2,t:min(48),pend:min(92.5)},50),min(52.5));
assert.equal(matchTargetTick(rules,{half:1,t:min(46),pend:min(45)},50),Infinity);
assert.equal(matchTargetTick(rules,{half:3,t:min(97),pend:min(111)},90),min(96));
const state=newGame(842),input=prepareFriendly(state,baseSetup(state)).input;
// 自校の退場が起きる試合を探す（エンジンの版が変わると、退場が出る試合のシードも変わる）。
// 条件: 退場者が1人・警告が先に出ている・退場者は持ち場4でない（あとの交代に使う）
const redOf=seed=>{const i=structuredClone(input);i.seed=seed;const g=new MatchSession(i),r=g.advance(Infinity,{ownRed:true},16);
  const gone=sentOffSlots(r.events,r.frame.t);
  return r.stopped===EVENT.CARD&&!r.finished&&gone.length===1&&gone[0]!==4&&r.events.some(e=>e[1]===EVENT.CARD&&e[4]===1)?{g,r,gone:gone[0]}:null;};
input.seed=seedWhere(30,s=>redOf(s),{label:'自校の退場',max:300});
const before=structuredClone(input);
const {g:game,r:red,gone:goneSlot}=redOf(input.seed);
assert.throws(()=>game.zones(ZONES[input.teams[0].formation],goneSlot===6?7:6),/退場/);
assert.equal(red.stopped,EVENT.CARD);assert.equal(red.finished,false);
{const cuts=incidentCuts(input,red.events,0,{});const no=input.teams[0].players[goneSlot].no;assert.deepEqual(cuts.filter(c=>c.kind==='red').map(c=>c.no),[no],'B96 退場のカットインは退場者だけ（警告では出ない）');}
assert.deepEqual(sentOffSlots(red.events,red.frame.t),[goneSlot]);
assert.ok(red.events.filter(e=>e[1]===EVENT.CARD&&e[4]===1).length,'警告では停止しない');
const zones=structuredClone(ZONES[input.teams[0].formation]);zones.def[2][0]='0a 1a';
const otherSlot=goneSlot===3?5:3;
assert.throws(()=>game.zones(zones,otherSlot),/退場/);assert.throws(()=>game.zones({att:[],def:[]},goneSlot),/不正/);
const changed=game.zones(zones,goneSlot);assert.ok(validMatchInput(changed.input));
game.tactics({pressPower:.5});game.substitute(4,1); // 作り直しても配置変更を失わない
game.advance(Infinity);
const result=game.result(),record={own:matchRecord(result)};
assert.equal(matchTimeLabel(input.rules,result.events,result.frame.t,result.frame),matchTimeLabel(input.rules,result.events,result.frame.t),'終了後も最後の追加時間を表示');
assert.ok(validMatchInput(replayInput(record)));
const replay=new MatchSession(replayInput(record));replay.advance(Infinity);
assert.equal(replay.result().check,result.check,'配置→指示→交代後も保存入力の通し再生と一致');
assert.deepEqual(input,before,'元の入力は変更しない');
const complete=completeFriendly(state,prepareFriendly(state,baseSetup(state)),result);
assert.deepEqual(checkState(deserialize(serialize(complete))),[],'配置変更を含む試合を保存・読込');
const broken=structuredClone(result.input);broken.changes.push({t:1,k:0,type:'zones',gone:11,zones});assert.equal(validMatchInput(broken),false);
const log=commentary(input,[[1,EVENT.MISS,0,2],[2,EVENT.MISS,1,-1],[3,EVENT.ADDED,2,3]]);
assert.ok(log[0].text.includes(input.teams[0].players[2].name));assert.ok(log[1].text.includes('相手'));
assert.equal(log[2].text,'後半の追加時間は3分');
console.log('OK v39: 追加時間・延長/PK時計・退場停止・配置/交代/指示後の再生と保存・枠外実況');

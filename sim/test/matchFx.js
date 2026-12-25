// 試合演出の中身（ui/matchFxScenes.js）。記録から場面を作る。試合には触らない。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {baseSetup,prepareFriendly} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {EV} from '../../engine/consts.js';
import {fxScenes,chanceScene,enqueueFx} from '../../ui/matchFxScenes.js';
import {MATCH_TELOP,telop} from '../../data/matchTelop.js';

const state=newGame(842),session=prepareFriendly(state,baseSetup(state)),input=session.input,names=['自校','相手'];
const events=[[100,EV.GOAL,0,9,7,0],[200,EV.GOAL,1,20,-1,0],[300,EV.CARD,0,3,1],[400,EV.CARD,0,3,3],[500,EV.SUB,0,5,0,1,0],[500,EV.SUB,0,6,1,1,0],[600,EV.GOAL,0,9,-1,0]];
const copy=JSON.stringify({input,events});
const all=fxScenes({input,events,persons:state.persons,names});
assert.deepEqual(all.map(s=>s.kind),['goal','concede','yellow','red','sub','goal']);
assert.equal(all[0].assist.no,input.teams[0].players[7].no);
assert.equal(all[1].keeper.name,input.teams[0].players[0].name);
assert.equal(all[3].second,true);
assert.equal(all[4].pairs.length,2);
assert.equal(all[5].count,2);assert.deepEqual(all[5].score,[2,1]);
assert.deepEqual(fxScenes({input,events,from:6,persons:state.persons,names}).map(s=>s.count),[2]);
assert.equal(fxScenes({input,events,from:2,tick:600,persons:state.persons,names}).some(s=>s.kind==='yellow'),false); // 飛ばした古い警告は出さない
assert.deepEqual(fxScenes({input,events,persons:state.persons,names,spectator:true}).slice(0,2).map(s=>s.kind),['goal','goal']);
assert.equal(chanceScene({input,events:[],coming:[50,1,20],persons:state.persons,names}).team,1);
assert.equal(JSON.stringify({input,events}),copy);
assert.deepEqual(enqueueFx([{kind:'chance'}],[{kind:'goal'}]).map(s=>s.kind),['goal']);
assert.deepEqual(enqueueFx([{kind:'sub'}],[{kind:'concede'},{kind:'ft'}]).map(s=>s.kind),['concede','sub','ft']);
for(const [scene,lines] of Object.entries(MATCH_TELOP))assert.ok(lines.length&&lines.every(l=>typeof l==='string'),scene);
assert.match(telop('ゴール',0,{name:'山田',school:'甲'}),/山田|甲|ネット/);
// 観戦の先読みで決定機を知らせても、試合の記録と結果は同じ
const run=watch=>{const s=new MatchSession(input);let v=s.view(),coming=0;while(!v.finished){v=watch?s.watch(10,2):s.advance(s.match.t+200);if(v.coming){coming++;assert.ok(v.coming[0]>v.frame.t);}}return {r:s.result().check,coming};};
const a=run(true),b=run(false);
assert.deepEqual(a.r,b.r);
console.log(`OK 試合演出の場面（決定機の先読み ${a.coming}回）`);

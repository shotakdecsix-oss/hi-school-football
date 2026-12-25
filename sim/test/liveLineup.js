import assert from 'node:assert/strict';
import { ZONES } from '../../data/zones.js';
import { EV, I, PHASE } from '../../engine/consts.js';
import { newGame } from '../state.js';
import { baseSetup, currentRoles, matchRecord, prepareFriendly, replayInput, roleChoicesAt } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { MatchPlayback } from '../matchPlayback.js';

const state = newGame(842), input = prepareFriendly(state,baseSetup(state)).input;
const team = input.teams[0], roleSlot = team.players.findIndex((_,s)=>roleChoicesAt(team.formation,s,team.shape).length>1);
const role = roleChoicesAt(team.formation,roleSlot,team.shape).find(r=>r!==currentRoles(input)[roleSlot]);
const zones = structuredClone(team.zones??ZONES[team.formation]);
zones.att[0][0] = zones.att[0][0]==='0a'?'1a':'0a';
const tactics = { ...team.tactics, tempo: 1 };
const breaks = Object.fromEntries([EV.OUT,EV.GOAL,EV.FOUL,EV.OFFSIDE,EV.HALF,EV.ET].map(ev=>[ev,true]));

const game = new MatchSession(input), watch = new MatchPlayback(game);
let start = game.advance(1200).frame.t;
// 中断中の交代はその場で入る（B181）。予約のままになる、プレー中の時点から始める。
for (let until = 1200; game.match.N[I.PHASE] === PHASE.PAUSE;) start = game.advance(until += 10).frame.t;
assert.ok(game.lineup('tactics',{tactics}).lineupQueue.tactics);
game.lineup('cancelTactics',{kind:'tactics'});
assert.deepEqual(game.view().lineupQueue,{});
game.lineup('tactics',{tactics});
game.lineup('zones',{zones,gone:0,roles:{[roleSlot]:role}});
game.lineup('sub',{slot:roleSlot,bench:1});
const [a,b] = [2,4,7].filter(s=>s!==roleSlot);
game.lineup('swap',{a,b});
assert.deepEqual(game.input.changes.map(c=>c.type),['sub','swap']);
const v=watch.advance({until:Infinity,stops:breaks});
assert.ok(breaks[v.stopped] && v.frame.t>start);
assert.deepEqual(v.lineupQueue,{});
const swap=v.events.findLast(e=>e[1]===EV.SWAP), sub=v.events.findLast(e=>e[1]===EV.SUB&&e[2]===0);
assert.equal(swap?.[0],sub?.[0]);
assert.equal(swap?.[5],1);
assert.equal(sub?.[5],1);
assert.equal(v.input.changes.findLast(c=>c.type==='tac')?.t,v.frame.t);
assert.equal(currentRoles(v.input)[roleSlot],role);
assert.deepEqual(v.input.changes.findLast(c=>c.type==='zones')?.zones,zones);
game.advance(Infinity);
const result=game.result(), replay = new MatchSession(replayInput({own:matchRecord(result)}));
replay.advance(Infinity);
assert.equal(replay.result().check,result.check,'試合記録から同じ展開を再現');
assert.deepEqual(replay.result().events,result.events);

console.log('PASS 共通スタメン画面の予約・取り消し・中断時の交代と戦術・試合記録からの再現');

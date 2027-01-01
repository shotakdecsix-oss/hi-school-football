// 蹴りの音の元: 1 tick ずつ進めても結果は一括と同じで、短いパスも含めた蹴りが取れる。
import assert from 'node:assert/strict';
import {MatchSession} from '../matchSession.js';
import {MatchPlayback} from '../matchPlayback.js';
import {digestMatch,run} from '../../engine/match.js';
import {newGame} from '../state.js';
import {baseSetup,prepareFriendly} from '../friendly.js';
const state=newGame(20261229),{input}=prepareFriendly(state,baseSetup(state));
const a=new MatchSession(input),b=new MatchSession(input),playback=new MatchPlayback(a);
const kicks=[];for(let t=20;t<=20*120;t+=20){const v=playback.advance({until:t,stops:{},trail:4});kicks.push(...v.kicks);}
run(b.match,a.match.t);assert.equal(digestMatch(a.match),digestMatch(b.match));
assert.ok(kicks.length>10,/* v72: 2分の蹴りは10試合平均 36→30 回。この1試合は 18 回 */`2分で ${kicks.length} 回`);assert.ok(kicks.some(k=>k[1]<15),'短いパス');assert.equal(new Set(kicks.map(k=>k[0])).size,kicks.length);
console.log(`OK 蹴りの記録（2分で${kicks.length}回・短いもの${kicks.filter(k=>k[1]<15).length}回）・結果は不変`);

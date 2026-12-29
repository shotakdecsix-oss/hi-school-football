// ポスト・バーの音の元: 当たった tick が画面側へ届き、結果は変わらない。
import assert from 'node:assert/strict';
import {MatchSession} from '../matchSession.js';
import {MatchPlayback} from '../matchPlayback.js';
import {digestMatch,run} from '../../engine/match.js';
import {newGame} from '../state.js';
import {baseSetup,prepareFriendly} from '../friendly.js';
import {seedWhere} from './seedSearch.js';
const state=newGame(20261229),{input}=prepareFriendly(state,baseSetup(state));
const seed=seedWhere(1,seed=>{const s=new MatchSession({...input,seed});s.advance(Infinity);return s.match.bh[0]+s.match.bh[1]>0;},{label:'枠に当たる'});
const s={...input,seed},a=new MatchSession(s),b=new MatchSession(s),playback=new MatchPlayback(a),posts=[];
for(let t=200;!posts.length;t+=200)posts.push(...playback.advance({until:t,stops:{}}).posts);
run(b.match,posts[0]);assert.equal(b.match.bh[0]+b.match.bh[1],0);run(b.match,posts[0]+1);assert.equal(b.match.bh[0]+b.match.bh[1],1,'当たった tick が届く');
run(b.match,a.match.t);assert.equal(digestMatch(a.match),digestMatch(b.match));
console.log(`OK ポスト・バーの記録（種${seed}・tick ${posts[0]}）・結果は不変`);

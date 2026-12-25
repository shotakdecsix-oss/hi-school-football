// SHO の文章（CSV）の行数・差し込み・選び方。
import assert from 'node:assert/strict';
import {MATCH_TELOP,TELOP_BASE,telop,telopLines} from '../../data/matchTelop.js';
import {RETIRE_WORDS} from '../../data/retireWords.js';
import {JOIN_WORDS} from '../../data/joinWords.js';
import {JUNIOR_INTRO} from '../../data/juniorIntro.js';
import {SCOUT_REPORT} from '../../data/scoutReport.js';
import {PERSONALITY} from '../personality.js';
import {newGame} from '../state.js';
import {ensureCandidates,recruitRecommendation} from '../recruiting.js';
import {retireWords,joinWords,juniorIntro,scoutReport,scoutGrade,strengthOf,prospectOf} from '../words.js';
import {periodLine} from '../../ui/matchFxScenes.js';

const leaves=t=>Array.isArray(t)?t:Object.values(t).flatMap(leaves);
for(const [table,n] of [[MATCH_TELOP,190],[RETIRE_WORDS,90],[JOIN_WORDS,90],[JUNIOR_INTRO,216],[SCOUT_REPORT,90]]){
  assert.equal(leaves(table).length,n);assert.equal(new Set(leaves(table)).size,n);
}
assert.equal(Object.keys(MATCH_TELOP).length,19);
const types=Object.keys(PERSONALITY).sort();
for(const type of types){
  assert.equal(JOIN_WORDS[type].length,15);
  for(const s of ['勝って引退','負けて引退','出番が少なかった'])assert.equal(RETIRE_WORDS[type][s].length,5);
  for(const a of ['速い','うまい','強い','賢い','守れる','決められる'])for(const b of ['高','中','低'])assert.equal(JUNIOR_INTRO[a][b][type].length,2);
}
for(const g of ['当たり','普通','期待外れ'])assert.equal(SCOUT_REPORT[g].length,30);

// 差し込み: 値が無い行は選ばず、{} は画面に残らない
const words={school:'甲高',opponent:'乙高',name:'山田'};
for(const scene of [...Object.keys(MATCH_TELOP),...Object.keys(TELOP_BASE)])for(let s=0;s<60;s++)assert.doesNotMatch(telop(scene,s,words,{half:40}),/[{}]/,scene);
assert.ok(!telopLines('ゴール（先制）',words).some(l=>l.includes('{grade}')));
assert.ok(telopLines('ゴール（先制）',{...words,grade:'3年'}).some(l=>l.includes('{grade}')));
assert.ok(!telopLines('キックオフ',words,{half:45}).includes('運命の80分が始まる！'));
assert.ok(telopLines('キックオフ',words,{half:40}).includes('運命の80分が始まる！'));
assert.ok(!telopLines('シュート',words,{dist:10}).includes('頭で合わせたー！'));
const input={seed:1,rules:{half:40,ko:true}};
assert.ok(MATCH_TELOP['終了（大敗）'].map(l=>l.replace('{opponent}','乙高').replace('{school}','甲高')).includes(periodLine({input,scene:{kind:'ft',t:9,score:[0,4]},names:['甲高','乙高']})));

// 同じ選手は同じ文。状態は変えない
const state=newGame(5);state.clock.day+=190;state.recruit.year=-1;
const game=ensureCandidates(state),id=game.recruit.pool[0],p=game.persons[id],copy=JSON.stringify(game);
assert.equal(scoutReport(game,id),null);
game.recruit.obs[id]=100;
assert.equal(scoutReport(game,id),scoutReport(game,id));
assert.ok(SCOUT_REPORT[scoutGrade(game,id)].includes(scoutReport(game,id)));
assert.equal(scoutGrade(game,id)==='当たり',recruitRecommendation(game,id).label==='戦力として期待');
game.recruit.obs[id]=0;
assert.ok(JUNIOR_INTRO[strengthOf(p)][prospectOf(p)]);
assert.equal(juniorIntro(game.meta.seed,p),juniorIntro(game.meta.seed,p));
const players=game.recruit.pool.map(x=>game.persons[x]);
assert.deepEqual(joinWords(1,players),joinWords(1,players));
const rows=players.map((player,i)=>({player,apps:i?10:0}));
const said=retireWords(1,rows,{won:true,games:10});
assert.ok(Object.values(RETIRE_WORDS).flatMap(t=>t['出番が少なかった']).includes(said[players[0].id]));
assert.ok(Object.values(RETIRE_WORDS).flatMap(t=>t['勝って引退']).includes(said[players[1].id]));
assert.equal(JSON.stringify(game),copy);
console.log('OK SHOの文章（行数・差し込み・選び方）');

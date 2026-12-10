// 自校がアウェイの公式戦でも、得点王（scorerOf）・年度の顔ぶれ（yearHonors）・出場分（ownMatchPlayers）が自校の選手で数えられる。
// 試合の中の自校は、アウェイでも常にチーム0（prepareFriendly が自校を teams[0] に置く。selfAway は表示と結果の向きだけ）。
// 特定のシードに頼らず、自校が得点する試合を seedWhere で探す。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,isOwnMatch,prepareOfficial,completeOfficial} from '../competitions.js';
import {baseSetup} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {matchPlayerStats} from '../training.js';
import {ownMatchPlayers} from '../yearGoals.js';
import {scorerOf,yearHonors} from '../honors.js';
import {seedWhere} from './seedSearch.js';

const before=createSeason(newGame(32026)),own=before.ownSchool;
const away=Object.values(before.matches).filter(m=>m.away===own&&before.comps[m.comp]?.profile).sort((a,b)=>a.day-b.day)[0];
assert.ok(away,'自校がアウェイの公式戦');
const Y=before.comps[away.comp].season;
const w=structuredClone(before);w.clock.day=away.day;
const session=prepareOfficial(w,baseSetup(w),away.id);
assert.equal(session.selfAway,true);
assert.ok(session.input.teams[0].players.every(p=>w.persons[p.id]?.school===own),'試合の中の自校はチーム0');
const ownGoals=ev=>ev.filter(e=>e[1]===1&&e[2]===0&&!e[5]).length;
const play=seed=>{const m=new MatchSession({...session.input,seed});m.advance(Infinity);return m.result();};
let result;
const seed=seedWhere(session.input.seed,sd=>{const r=play(sd);if(ownGoals(r.events)>0){result=r;return true;}return false;},{max:60,label:'自校がアウェイで得点する公式戦'});
session.input.seed=seed;
const done=completeOfficial(w,session,result),rec=done.matches[away.id];
assert.equal(rec.own.selfAway,true);
// 正解: 試合の入力のチーム0（自校）と生の出来事から数えた値（ホームの試合と同じ数え方）
const truth=matchPlayerStats({teams:[session.input.teams[0]],rules:session.input.rules},result.events);
const got=ownMatchPlayers(done,rec);
assert.ok(got.size>0,'出場者が数えられる');
for(const id of got.keys())assert.equal(done.persons[id]?.school,own,`自校の選手だけ ${id}`);
assert.deepEqual([...got].map(([id,s])=>[id,s.min,s.g,s.a]).sort(),[...truth].map(([id,s])=>[id,s.min,s.g,s.a]).sort());
const total=[...got.values()].reduce((s,x)=>s+x.g,0);
assert.equal(total,ownGoals(result.events),'自校の得点（オウンゴールを除く）の合計');
assert.equal(rec.res.a,result.score[0],'結果の向き（自校はアウェイ側）');
// 得点王: この1試合だけを公式戦として数える（ほかの自校の公式戦は結果が無い）
const sc=scorerOf(done,Y),top=[...truth].filter(([,s])=>s.g>0).sort((a,b)=>b[1].g-a[1].g||(a[0]<b[0]?-1:1))[0];
assert.deepEqual(sc,{id:top[0],g:top[1].g});
assert.equal(done.persons[sc.id].school,own);
// 年度の顔ぶれ: 年度の記録があれば、いちばんは得点王
const x=structuredClone(done);x.archive.seasons=[...(x.archive.seasons||[]),{year:Y,captain:null}];
const h=yearHonors(x,Y);assert.deepEqual(h.scorer,sc);assert.equal(h.star,sc.id);
console.log('OK アウェイの公式戦の得点王・顔ぶれ・出場分（自校は試合の中のチーム0）');

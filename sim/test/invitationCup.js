import assert from 'node:assert/strict';
import {calendar} from '../clock.js';
import {invitationGroups,invitationDays,invitationRoundRobin,invitationTable,invitationFinalPairs,INVITATION_GROUP_RULES,INVITATION_RANK_RULES} from '../invitationCup.js';

const schools=Array.from({length:184},(_,i)=>({id:`s${String(i).padStart(3,'0')}`,power:184-i}));
const groups=invitationGroups(schools);
assert.equal(groups.length,23);assert.equal(new Set(groups.flatMap(g=>g.teams)).size,184);
assert.deepEqual(groups.reduce((a,g)=>(a[g.level]++,a),[0,0,0]),[8,8,7]);
const previous={[groups[8].teams[0]]:1,[groups[16].teams[0]]:2};
const moved=invitationGroups(schools,previous);
for(const [id,tier] of Object.entries(previous))assert.equal(moved.find(g=>g.teams.includes(id)).level,tier-1);
assert.deepEqual(invitationDays(2026).map(d=>{const c=calendar(d);return [c.month,c.date];}),[[3,25],[3,26],[3,27],[3,28]]);
const teams=groups[0].teams,rounds=invitationRoundRobin(teams);
assert.equal(rounds.length,3);
for(const round of rounds){assert.equal(round.length,4);assert.equal(new Set(round.flat()).size,8);}
const games=rounds.flatMap(round=>round.map(([home,away])=>({home,away,res:{h:1,a:1}})));
assert.equal(new Set(games.map(m=>[m.home,m.away].sort().join('|'))).size,12);
const standings=invitationTable(teams.slice(0,4),games);assert.ok(standings.every(r=>r.played===3&&r.points===3));
const finals=invitationFinalPairs(teams,games);assert.equal(finals.length,4);assert.equal(new Set(finals.flat()).size,8);
assert.throws(()=>invitationFinalPairs(teams,games.slice(0,8)));
assert.equal(INVITATION_GROUP_RULES.ko,false);assert.equal(INVITATION_RANK_RULES.ko,true);
assert.equal(INVITATION_GROUP_RULES.half,40);assert.equal(INVITATION_GROUP_RULES.subs,7);
console.log('OK 招待杯: 184校・23組・前年優勝の昇格・日程・総当たり・同順位の組合せ');

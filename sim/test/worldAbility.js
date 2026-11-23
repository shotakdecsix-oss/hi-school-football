import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {ownPlayers,roleScore,roleAbilityKeys} from '../players.js';
import {AB} from '../../engine/abil.js';
import {generateYouthAbility,developmentRate,ensureDevelopment} from '../youthAbility.js';
import {playerBreakthrough} from '../growthTracking.js';
import {advanceDay} from '../advance.js';
import {createSeason,nextOwnMatch,previewLineups,prepareOfficial} from '../competitions.js';
import {baseSetup} from '../friendly.js';
import {serialize,deserialize,unpack} from '../save.js';
import {graduateCareer} from '../generation.js';

const raw=JSON.parse(await readFile(new URL('../fixtures/v16.json',import.meta.url),'utf8'));
const up=unpack(raw);
assert.equal(up.meta.schemaVersion,SCHEMA_VERSION);
assert.deepEqual(up.persons,raw.world.persons);
assert.deepEqual(up.matches,raw.world.matches);
assert.deepEqual(up.schools,{...raw.world.schools,[up.ownSchool]:{...raw.world.schools[up.ownSchool],facility:up.schools[up.ownSchool].facility}});
const oldPlayer=ownPlayers(up)[0],before=oldPlayer.play.ab.slice();
ensureDevelopment(up,oldPlayer);
assert.deepEqual(oldPlayer.play.ab,before);
assert.ok(oldPlayer.play.development.ceiling.every((v,i)=>v>=before[i]));

const report={};
for(const level of ['weak','standard','strong']){
  const scores=[],experience={},max=[];
  for(let seed=1;seed<=30;seed++){
    const s=newGame(seed,{pref:'kanagawa',schoolKind:'public',level});
    for(const p of ownPlayers(s)){
      scores.push(roleScore(p)/10);
      experience[p.play.development.experience]=(experience[p.play.development.experience]||0)+1;
      max.push(Math.max(...p.play.ab));
      assert.ok(p.play.development.ceiling.every((v,i)=>v>=p.play.ab[i]&&v<=200));
    }
  }
  const mean=scores.reduce((a,b)=>a+b,0)/scores.length;
  report[level]={mean,sd:Math.sqrt(scores.reduce((sum,v)=>sum+(v-mean)**2,0)/scores.length),beginners:experience.beginner||0};
  assert.ok(Math.max(...max)>=130);
}
assert.ok(report.strong.mean>report.standard.mean&&report.standard.mean>report.weak.mean);
assert.ok(report.strong.beginners<report.weak.beginners);
assert.ok(report.weak.sd>1.2); // 弱小スタートは下限（10）に近い選手が多く、ばらつきが少し小さい（実測 約1.39）
const example=newGame(20);
assert.deepEqual(deserialize(serialize(example)),example);
assert.deepEqual(newGame(20),example);
const p=structuredClone(ownPlayers(example)[1]);
p.play.development.maturity='early';p.grade=3;
const early=developmentRate(p,AB.STR);
p.play.development.maturity='late';
assert.ok(developmentRate(p,AB.STR)>early);
p.grade=1;const young=developmentRate(p,AB.DEC);p.grade=3;
assert.ok(developmentRate(p,AB.DEC)>young);
p.play.development.ceiling=p.play.ab.slice();
assert.equal(playerBreakthrough(example,p,{points:[100000],weekMinutes:90},5),null);
for(let i=0;i<9;i++)Object.assign(example,advanceDay(example,{force:true}).state);
assert.ok(ownPlayers(example).every(p=>p.play.ab.every((v,i)=>v<=p.play.development.ceiling[i])));
assert.deepEqual(deserialize(serialize(example)),example);

const world=createSeason(newGame(8)),fixture=nextOwnMatch(world),setup=baseSetup(world);
const preview=previewLineups(world,fixture,setup),other=preview.other;
world.clock.day=fixture.day;
assert.deepEqual(other,prepareOfficial(world,setup,fixture.id).input.teams[1].players.map(p=>p.ab));
assert.ok(other[0][AB.GKR]>other[1][AB.GKR]);
assert.ok(other.some(ab=>Math.max(...ab)-Math.min(...ab)>5));
const pro=structuredClone(p);pro.play.ab.fill(110);pro.play.development.ceiling.fill(150);pro.pers.amb=70;
assert.equal(graduateCareer(pro).role,'professionalFootball');
const college=structuredClone(p);college.play.ab.fill(60);college.play.development.ceiling.fill(125);college.pers.amb=70;
assert.equal(graduateCareer(college).role,'universityFootball');
console.log('OK 世界共通尺度、30種×3校種の分布、能力別上限、成熟別成長、将来性、進路、旧v16保持、対戦比較一致',JSON.stringify(report));

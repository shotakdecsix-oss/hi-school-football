import assert from 'node:assert/strict';
import {PREFS} from '../../data/prefs/index.js';
import {newSeasonState,prepareStart} from '../session.js';
import {practiceCandidates} from '../coach.js';
import {serialize,deserialize} from '../save.js';

for(const {code} of PREFS){
  const start={pref:code,schoolKind:'public',level:'standard'};
  const pref=await prepareStart(start),s=newSeasonState(7,start);
  const schools=Object.values(s.schools), local=schools.filter(x=>!x.nationalGuest), guests=schools.filter(x=>x.invitationGuest);
  const expected=pref.schools.length+1,fill=(8-expected%8)%8;
  assert.equal(local.length,expected,`${code}: 県内校数`);
  assert.equal(guests.length,fill,`${code}: 県外校数`);
  assert.ok(guests.every(x=>x.nationalGuest&&x.pref!==code),`${code}: 県外校`);
  const ids=new Set(guests.map(x=>x.id));
  // 招待杯の採番で、既存大会・学校・試合の採番を進めない。
  for(const [kind,table] of [['s',s.schools],['c',s.comps],['m',s.matches]]){
    const ordinary=Object.keys(table).filter(id=>new RegExp(`^${kind}[0-9a-z]+$`).test(id)).map(id=>parseInt(id.slice(1),36));
    assert.equal(s.meta.nextId[kind],Math.max(0,...ordinary)+1,`${code}: ${kind} の採番`);
  }
  assert.equal(new Set(schools.map(x=>x.name)).size,schools.length,`${code}: 重複校名`);
  for(const c of Object.values(s.comps).filter(c=>c.code!=='invitation'))assert.ok(c.teams.every(id=>!ids.has(id)),`${code}: ${c.code} に招待校`);
  assert.ok(practiceCandidates(s).every(x=>!ids.has(x.id)),`${code}: 練習試合候補`);
  const cups=Object.values(s.comps).filter(c=>c.code==='invitation');
  assert.equal(new Set(cups.flatMap(c=>c.teams)).size,expected+fill,`${code}: 招待杯への参加`);
  assert.ok(guests.every(x=>cups.some(c=>c.invitation.level===0&&c.teams.includes(x.id))),`${code}: 強豪の組`);
  const loaded=deserialize(serialize(s));
  assert.deepEqual(Object.values(loaded.schools).filter(x=>x.invitationGuest),guests,`${code}: セーブの招待校`);
}
console.log('OK 招待校: 47都道府県の県内校・県外校・他大会・練習相手・セーブ');

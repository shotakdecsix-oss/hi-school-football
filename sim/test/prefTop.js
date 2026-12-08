// B92 N4a: 47県の上位校 top
import assert from 'node:assert/strict';
import { PREFS } from '../../data/prefs/index.js';
import { loadPref } from '../prefs.js';

const names=PREFS.flatMap(p=>p.top.map(t=>t[0]));
assert.equal(new Set(names).size,names.length,'校名が重複していない');
for(const p of PREFS){
  assert.ok(p.top.length>=Math.max(2,p.quota.championship,p.quota.interhigh)&&p.top.length<=12,`${p.code}: 校数`);
  for(const [name,power] of p.top)assert.ok(typeof name==='string'&&name&&power>=4&&power<=9.8,`${p.code}: ${name}`);
}
// 詳細データのある県は学校一覧の校名・power と一致する
for(const p of PREFS.filter(p=>p.detail)){
  const schools=new Map((await loadPref(p.code)).schools.map(s=>[s[0],s[3]]));
  for(const [name,power] of p.top)assert.equal(schools.get(name),power,`${p.code}: ${name}`);
}
console.log('prefTop OK');

// 練習風景アニメーション（絵柄B）の組み立てを DOM なしで確かめる。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildScene,trackKeyframes} from '../../ui/trainingSceneArt.js';

const ARTS=['run','shoot','pass','dribble','defense','setpiece','tactics','physical','recovery','scrimmage','camp','newyear'];
const css=await readFile(new URL('../../ui/trainingScene.css',import.meta.url),'utf8');
const frames=new Set([...(css+trackKeyframes()).matchAll(/@keyframes (tr-[\w-]+)/g)].map(m=>m[1]));
const bodies=new Set();
for(const art of ARTS)for(const intensity of ['light','normal','hard']){
  const skins=['#111111','#222222','#333333','#444444','#555555','#666666'];
  const svg=buildScene(art,{intensity,skins,pat:'v'});
  assert.ok(svg.length>1000,`${art}: 絵が空`);
  assert.ok(!/undefined|NaN|\[object/.test(svg),`${art}: 壊れた値`);
  assert.ok((svg.match(/data-person/g)||[]).length<=6,`${art}: 6人を超える`);
  for(const [,n] of svg.matchAll(/data-face="(-?\d+)"/g))assert.ok(+n>=0&&+n<skins.length,`${art}: 顔の番号`);
  assert.ok(svg.includes('data-face="0"'),`${art}: 自校の選手の顔の枠がない`);
  for(const [,name] of svg.matchAll(/animation:(tr-[\w-]+)/g))assert.ok(frames.has(name),`${art}: keyframes ${name} がない`);
  if(intensity==='normal')bodies.add(svg.replace(/trb_\w+?_\d+/g,''));
}
assert.equal(bodies.size,ARTS.length,'場面が重複している');
for(const [,name] of css.matchAll(/animation: ?(tr-[\w-]+)/g))assert.ok(frames.has(name),`CSS: keyframes ${name} がない`);
assert.ok(!buildScene('pass').includes('data-face'),'選手なしでは顔の差し込み枠を作らない');
console.log('PASS training scene art');

import assert from 'node:assert/strict';
import {AB} from '../../engine/abil.js';
import {playerType} from '../playerPresentation.js';

const p={play:{ab:Array(32).fill(50),pos:{FW:20},mainPosition:'FW'}};
assert.equal(playerType(p),'バランス型 FW');
for(const key of ['SPD','ACC','AGI']) p.play.ab[AB[key]]=60;
assert.equal(playerType(p),'スピード系 FW');
for(const key of ['SHT','DRI','OFF','CRS']) p.play.ab[AB[key]]=60;
assert.equal(playerType(p),'攻撃的バランス型 FW');
for(const key of ['SHT','DRI','OFF','CRS']) p.play.ab[AB[key]]=50;
for(const key of ['TCK','MRK','POS','ANT']) p.play.ab[AB[key]]=60;
assert.equal(playerType(p),'守備的バランス型 FW');
console.log('選手タイプ: 境界と攻守の判定 OK');



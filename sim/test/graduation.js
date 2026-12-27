// 卒業式の1枚（SHO 2026-12-26）。
import assert from 'node:assert/strict';
import {newSeasonState} from '../session.js';
import {retireSeniors} from '../generation.js';
import {graduationCards} from '../ceremonies.js';
import {ownPlayers} from '../players.js';
import {calendar,dayFromDate} from '../clock.js';
const s=newSeasonState(20261226),year=calendar(s.clock.day).season;s.clock.day=dayFromDate(year,6,14);retireSeniors(s);
const ids=ownPlayers(s).filter(p=>p.grade===3).map(p=>p.id);
const cards=graduationCards(s,{day:s.clock.day,params:{year:year+1,graduates:ids}});
assert.equal(cards.length,ids.length);
assert.ok(cards.every(c=>Number.isInteger(c.no)&&c.apps===0&&c.current>0));
assert.ok(cards.filter(c=>c.captain).length<=1);
console.log('OK 卒業式の1枚');

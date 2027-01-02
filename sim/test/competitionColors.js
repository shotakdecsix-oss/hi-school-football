import assert from 'node:assert/strict';
import {COMPETITION_COLORS,COMPETITION_KINDS,competitionColor} from '../../ui/competitionColors.js';
import {contrastRatio} from '../../ui/onAccent.js';
import {PROFILES,TEST_PROFILE,WINTER_CUPS} from '../seasonProfile.js';

for(const [kind,color] of Object.entries(COMPETITION_COLORS))assert.ok(contrastRatio(color,'#FFFFFF')>=4.5,`白文字が読みにくい: ${kind} ${color}`);
assert.equal(new Set(Object.values(COMPETITION_COLORS)).size,Object.keys(COMPETITION_COLORS).length,'同じ色の種類がある');
// 実際のデータにある大会のコードは、すべて種類に入っている
const codes=new Set([...Object.keys(WINTER_CUPS),'regional','league','invitation','friendly']);
for(const profile of [TEST_PROFILE,...Object.values(PROFILES)])for(const cup of profile.cups)codes.add(cup.code);
for(const code of codes)assert.ok(COMPETITION_KINDS[code],`色の種類が無い: ${code}`);
assert.equal(competitionColor('national'),competitionColor('championship'));
assert.notEqual(competitionColor('interhigh'),competitionColor('championship'));
console.log(`PASS competition colors (${codes.size} codes)`);

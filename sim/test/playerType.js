import assert from 'node:assert/strict';
import {AB} from '../../engine/abil.js';
import {playerType,playerTypeReference} from '../playerPresentation.js';
import {newGame} from '../state.js';
import {ownPlayers} from '../players.js';

const p={play:{ab:Array(32).fill(50),pos:{FW:20},mainPosition:'FW'}};
assert.equal(playerType(p),'バランス型 FW');
for(const key of ['SPD','ACC','AGI']) p.play.ab[AB[key]]=60;
assert.equal(playerType(p),'スピード系 FW');
for(const key of ['SHT','DRI','OFF','CRS']) p.play.ab[AB[key]]=60;
assert.equal(playerType(p),'攻撃的バランス型 FW');
for(const key of ['SHT','DRI','OFF','CRS']) p.play.ab[AB[key]]=50;
for(const key of ['TCK','MRK','POS','ANT']) p.play.ab[AB[key]]=60;
assert.equal(playerType(p),'守備的バランス型 FW');

const state = newGame(1), weak = playerTypeReference(state);
assert.notDeepEqual(weak.means[0], weak.means[2], '学年ごとの基準を使う');
const school = state.schools[state.ownSchool];
school.rep.std = 100;
const strong = playerTypeReference(state);
assert.notDeepEqual(weak.means[0], strong.means[0], '現在の学校の格を使う');
school.rep.std = 50;
const standard = playerTypeReference(state);
school.rep.std = 25;
assert.equal(playerTypeReference(state).means[0][0], (weak.means[0][0] + standard.means[0][0]) / 2);
school.rep.std = 0;
delete school.rep.sh;
assert.notDeepEqual(playerTypeReference(state).means[0], weak.means[0], '開始時の能力補正がない記録も読める');
assert.equal(playerType(p, weak), playerType(p), '自校に所属していない選手の判定は従来どおり');

const counts = {};
for (let seed = 1; seed <= 20; seed++) {
  const game = newGame(seed), reference = playerTypeReference(game);
  for (const player of ownPlayers(game)) {
    const type = playerType(player, reference).split(' ')[0].replace(/^(攻撃的|守備的)/, '');
    counts[type] = (counts[type] ?? 0) + 1;
  }
}
assert.equal(Object.keys(counts).length, 6, '弱小校のサンプルで全タイプが出る');
assert.ok(Math.max(...Object.values(counts)) < 360, '弱小校のサンプルで一つのタイプが過半数を占めない');
console.log('弱小校20種の持ち味:', counts);
console.log('選手タイプ: 境界と攻守の判定 OK');



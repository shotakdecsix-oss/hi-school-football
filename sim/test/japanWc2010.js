import assert from 'node:assert/strict';
import { AB, NAB } from '../../engine/abil.js';
import { JAPAN_WC2010 } from '../../data/japanWc2010.js';
import { MAX_TRAITS, TRAIT_BIT } from '../../data/traits.js';
import { POSITIONS, roleAbilityAverage } from '../players.js';
import { createTeammates } from '../success/club.js';
import { overall } from '../success/player.js';
import { ntStrength } from '../national/call.js';
import { THRESH, TIER, CLUB_CENTER } from '../success/consts.js';

const integerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const filled = (value) => typeof value === 'string' && value.trim().length > 0;
const sum = (list, field) => list.reduce((total, item) => total + item.records[field], 0);
assert.equal(JAPAN_WC2010.length, 23);
for (const key of ['id', 'name', 'displayName', 'no']) {
  assert.equal(new Set(JAPAN_WC2010.map((p) => p[key])).size, 23, key);
}
assert.deepEqual(JAPAN_WC2010.map((p) => p.no), Array.from({ length: 23 }, (_, i) => i + 1));
assert.equal(sum(JAPAN_WC2010, 'starts'), 44);
assert.equal(sum(JAPAN_WC2010, 'apps'), 56);
assert.equal(sum(JAPAN_WC2010, 'g'), 4);
assert.equal(JAPAN_WC2010.filter((p) => p.pos[0] === 'GK').length, 3);
for (const p of JAPAN_WC2010) {
  const { id, name, displayName, wc, no, pos, age, foot, h, traits, records, ab, src } = p;
  assert.equal(wc, 2010);
  assert.equal(id, `wc${wc}-${String(no).padStart(2, '0')}`);
  assert.ok(filled(name) && filled(displayName), id);
  assert.ok(integerIn(age, 22, 34) && integerIn(h, 170, 187), id);
  assert.ok(['left', 'right', null].includes(foot), id);
  assert.ok(pos.length > 0 && pos.every((role) => POSITIONS.includes(role)), id);
  assert.equal(new Set(pos).size, pos.length, id);
  assert.ok(traits.length <= MAX_TRAITS && traits.every((trait) => Object.hasOwn(TRAIT_BIT, trait)), id);
  assert.equal(ab.length, NAB, id);
  assert.ok([...ab].every((value) => integerIn(Math.round(value * 10), 10, 200) && value === Math.round(value * 10) / 10), id);
  assert.ok(src.length >= 3 && src.every((entry) => /^.+ https:\/\/\S+（\d{4}-\d{2}-\d{2}確認）$/.test(entry)), id);
  const { club, league, apps, starts, min, g, caps, nationalGoals, awards, outstanding } = records;
  assert.ok(filled(club) && ['J1', '欧州主要1部', 'その他1部'].includes(league), id);
  assert.ok(integerIn(apps, 0, 4) && integerIn(starts, 0, apps) && integerIn(min, apps, 390), id);
  assert.equal(apps === 0, min === 0, id);
  assert.ok(integerIn(g, 0, 2) && integerIn(caps, 0, 117) && integerIn(nationalGoals, 0, 24), id);
  assert.ok(Array.isArray(awards) && awards.every(filled) && typeof outstanding === 'boolean', id);
  if (pos[0] === 'GK') assert.ok(Math.min(...ab.slice(AB.GKR)) > Math.max(...ab.slice(0, AB.GKR)), id);
  else assert.deepEqual(ab.slice(AB.GKR), [2, 2, 2, 2, 2], id);
}
assert.equal(JAPAN_WC2010[17].records.g, 2);
assert.equal(JAPAN_WC2010[20].records.min, 390);
console.log('OK B23 歴代代表 2010年の登録・実績・能力・出典');

if (process.argv.includes('--balance')) {
  const samples = (name, strength) => Array.from({ length: 100 }, (_, i) =>
    createTeammates(100000 + i, name, strength)).flat().map((p) => ({
    pos: p.play.mainPosition, score: overall(p),
  }));
  const historical = JAPAN_WC2010.map((p) => ({
    pos: p.pos[0], score: roleAbilityAverage(p.ab.map((n) => Math.round(n * 10)), p.pos[0]),
  }));
  const j1 = samples('J1比較用', THRESH[TIER.J1] + CLUB_CENTER);
  const national = samples('日本代表:a', ntStrength('a'));
  const stats = (rows) => {
    if (!rows.length) return '—';
    const sorted = rows.map((p) => p.score).sort((a, b) => a - b);
    const middle = (sorted.length - 1) / 2;
    const median = (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
    return [rows.length, median.toFixed(1), [sorted[0], sorted.at(-1)].map((n) => n.toFixed(1)).join('–')].join(' / ');
  };
  for (const pos of ['全体', ...POSITIONS]) {
    const cells = [historical, j1, national].map((pool) => stats(pool.filter((p) => pos === '全体' || pos === p.pos)));
    console.log(`| ${pos} | ${cells.join(' | ')} |`);
  }
  console.log('2010年の122以上:', historical.filter((p) => p.score >= 122).length);
}

import assert from 'node:assert/strict';
import { AB, NAB } from '../../engine/abil.js';
import { JAPAN_WC1998 } from '../../data/japanWc1998.js';
import { JAPAN_WC2002 } from '../../data/japanWc2002.js';
import { JAPAN_WC2006 } from '../../data/japanWc2006.js';
import { JAPAN_WC2010 } from '../../data/japanWc2010.js';
import { JAPAN_WC2014 } from '../../data/japanWc2014.js';
import { JAPAN_WC2018 } from '../../data/japanWc2018.js';
import { JAPAN_WC2022 } from '../../data/japanWc2022.js';
import { JAPAN_WC2026 } from '../../data/japanWc2026.js';
import { makeJapanWcCards } from '../../data/japanWcCard.js';
import { MAX_TRAITS, TRAIT_BIT } from '../../data/traits.js';
import { WC_PLAY_TRAITS, withPlayTraits } from '../../data/japanWcPlayTraits.js';
import { POSITIONS, roleAbilityAverage } from '../players.js';
import { createTeammates } from '../success/club.js';
import { overall } from '../success/player.js';
import { ntStrength } from '../national/call.js';

// 大会年、名簿、登録数、日本の試合時間、実出場人数、出場延べ数、先発、分、得点。
const tournaments = [
  [1998, JAPAN_WC1998, 22, 270, 17, 41, 33, 2970, 1],
  [2002, JAPAN_WC2002, 23, 360, 20, 56, 44, 3960, 5],
  [2006, JAPAN_WC2006, 23, 270, 20, 42, 33, 2971, 2],
  [2010, JAPAN_WC2010, 23, 390, 18, 56, 44, 0, 4],
  [2014, JAPAN_WC2014, 23, 270, 17, 41, 33, 2970, 2],
  [2018, JAPAN_WC2018, 23, 360, 18, 55, 44, 3960, 6],
  [2022, JAPAN_WC2022, 26, 390, 22, 64, 44, 4290, 5],
  [2026, JAPAN_WC2026, 26, 360, 24, 64, 44, 3961, 8],
];
const allCards = tournaments.flatMap(([, cards]) => cards);
const keys = Object.keys(JAPAN_WC2010[0]).sort();
const recordKeys = Object.keys(JAPAN_WC2010[0].records).sort();
const sum = (list, field) => list.reduce((total, p) => total + p.records[field], 0);
const integerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const filled = (value) => typeof value === 'string' && value.trim().length > 0;
const leagues = ['Jリーグ（1部制）', 'J1', 'J2', '欧州主要1部', '欧州主要2部', 'その他1部'];
assert.equal(allCards.length, 189);
assert.equal(new Set(allCards.map((p) => p.id)).size, allCards.length);

for (const [year, cards, size, duration, players, apps, starts, minutes, goals] of tournaments) {
  assert.deepEqual(cards.map((p) => p.no), Array.from({ length: size }, (_, i) => i + 1), year);
  assert.equal(new Set(cards.map((p) => p.name)).size, size, year);
  assert.equal(cards.filter((p) => p.pos[0] === 'GK').length, 3, year);
  assert.equal(cards.filter((p) => p.records.apps > 0).length, players, year);
  assert.equal(sum(cards, 'apps'), apps, year);
  assert.equal(sum(cards, 'starts'), starts, year);
  assert.equal(sum(cards, 'g'), goals, year);
  if (year !== 2010) assert.equal(sum(cards, 'min'), minutes, year);
  for (const p of cards) {
    const { id, wc, no, name, displayName, age, h, foot, pos, traits, records, ab, src } = p;
    assert.deepEqual(Object.keys(p).sort(), keys, id);
    assert.deepEqual(Object.keys(records).sort(), recordKeys, id);
    assert.equal(wc, year, id);
    assert.equal(id, `wc${year}-${String(no).padStart(2, '0')}`);
    assert.ok(filled(name) && filled(displayName), id);
    assert.ok(integerIn(age, 18, 40) && integerIn(h, 160, 200), id);
    assert.ok(['left', 'right', null].includes(foot), id);
    assert.ok(pos.length && pos.every((role) => POSITIONS.includes(role)), id);
    assert.equal(new Set(pos).size, pos.length, id);
    assert.ok(traits.length <= MAX_TRAITS && traits.every((t) => Object.hasOwn(TRAIT_BIT, t)), id);
    assert.equal(ab.length, NAB, id);
    assert.ok(ab.every((v) => integerIn(Math.round(v * 10), 10, 200) && v === Math.round(v * 10) / 10), id);
    if (pos[0] === 'GK') {
      assert.equal(records.nationalGoals, 0, id);
      assert.ok(Math.min(...ab.slice(AB.GKR)) > Math.max(...ab.slice(0, AB.GKR)), id);
    } else {
      assert.deepEqual(ab.slice(AB.GKR), [2, 2, 2, 2, 2], id);
    }
    const { club, league, caps, nationalGoals, awards, outstanding, min, g } = records;
    assert.ok(filled(club) && leagues.includes(league), id);
    assert.ok(integerIn(records.apps, 0, starts / 11) && integerIn(records.starts, 0, records.apps), id);
    assert.ok(integerIn(min, records.apps, Math.min(duration, records.apps * 120)), id);
    assert.equal(records.apps === 0, min === 0, id);
    assert.ok(integerIn(g, 0, goals) && integerIn(nationalGoals, 0, 200), id);
    assert.ok(Array.isArray(awards) && awards.every(filled) && typeof outstanding === 'boolean', id);
    assert.ok(src.length >= 3 && src.every((entry) => /^.+ https:\/\/\S+（\d{4}-\d{2}-\d{2}確認）$/.test(entry)), id);
    assert.ok(integerIn(caps, 0, 200), id);
    if (year === 2026) assert.ok(src.some((entry) => entry.includes('非公式値（Wikipedia・ESPN）')), id);
  }
}
assert.equal(JAPAN_WC2002[0].records.league, '欧州主要2部');
assert.equal(JAPAN_WC2002[7].records.league, 'J2');
assert.equal(JAPAN_WC2006[6].records.club, 'ボルトン・ワンダラーズ');
assert.equal(JAPAN_WC2014[5].pos[0], 'CB');
assert.equal(JAPAN_WC2018[7].h, 177);
assert.equal(JAPAN_WC2018[13].records.club, 'レアル・ベティス');
assert.equal(JAPAN_WC2018[14].records.club, 'ヴェルダー・ブレーメン');
assert.equal(JAPAN_WC2022[25].pos[0], 'CB');
assert.equal(JAPAN_WC2022[19].displayName, '町野修斗');
assert.equal(JAPAN_WC2026[5].displayName, '町野修斗');
assert.ok(JAPAN_WC2026.every((p) => p.name !== '遠藤航'));

const score = (p) => roleAbilityAverage(p.ab.map((v) => Math.round(v * 10)), p.pos[0]);
for (const [no, caps, nationalGoals, total] of [[14, 6, 1, 123], [17, 11, 0, 127], [19, 6, 0, 121]]) {
  const player = JAPAN_WC2002[no - 1];
  assert.equal(player.records.caps, caps, player.id);
  assert.equal(player.records.nationalGoals, nationalGoals, player.id);
  assert.equal(score(player), total, player.id);
}
assert.ok(JAPAN_WC2002[16].src.some((entry) => entry.includes('12の可能性あり・未確認')));
assert.equal(JAPAN_WC2022[11].records.min, 390);
assert.equal(score(JAPAN_WC2022[11]), 129);

// 大会時間を一致させると第1段の配分を再現する。
for (const i of [0, 1, 3, 8, 11, 12, 14, 15, 16, 18, 19, 20, 22]) {
  const { no, name, displayName, age, h, pos, foot, records, ab } = JAPAN_WC2010[i];
  const { club, league, apps, starts, min, g, caps, nationalGoals, awards, outstanding } = records;
  const row = [no, name, displayName, age, h, pos.join(' '), club, league,
    [apps, starts, min, g, caps, nationalGoals], foot, { awards, outstanding }];
  assert.deepEqual(makeJapanWcCards(2010, 390, [], [row])[0].ab, ab, name);
}
console.log('OK B23 歴代代表8大会の固定カード・実績・能力・出典');

if (process.argv.includes('--balance')) {
  const national = Array.from({ length: 100 }, (_, i) =>
    createTeammates(100000 + i, '日本代表:a', ntStrength('a'))).flat().map((p) => ({
    pos: p.play.mainPosition, score: overall(p),
  }));
  const measure = (cards) => cards.map((p) => ({ pos: p.pos[0], score: score(p) }));
  const historical = measure(allCards);
  const stats = (rows) => {
    if (!rows.length) return '—';
    const sorted = rows.map((p) => p.score).sort((a, b) => a - b);
    const middle = (sorted.length - 1) / 2;
    const median = (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
    return `${rows.length} / ${median.toFixed(1)} / ${sorted[0].toFixed(1)}–${sorted.at(-1).toFixed(1)}`;
  };
  const groups = [['全大会', historical], ...tournaments.map(([year, cards]) => [year, measure(cards)]), ['サクセスA代表', national]];
  for (const [label, rows] of groups) {
    console.log(`| ${label} | ${stats(rows)} | ${rows.filter((p) => p.score >= 122).length} |`);
  }
  console.log('\nポジション別（全大会 / 2010 / サクセスA代表）');
  for (const pos of POSITIONS) {
    const cells = [historical, measure(JAPAN_WC2010), national].map((pool) => stats(pool.filter((p) => p.pos === pos)));
    console.log(`| ${pos} | ${cells.join(' | ')} |`);
  }
  console.log('\n大会×ポジション');
  for (const [year, cards] of tournaments) {
    const rows = measure(cards);
    console.log(`| ${year} | ${POSITIONS.map((pos) => stats(rows.filter((p) => p.pos === pos))).join(' | ')} |`);
  }
  const order = allCards.toSorted((a, b) => score(a) - score(b));
  for (const p of [...order.slice(0, 5), ...order.slice(-5)]) {
    console.log(p.id, p.name, p.pos[0], score(p).toFixed(1));
  }
}

// B23 プレー特性（59枚）: 表のIDが実在し、カードに入り、重複なく4個まで
{
  const byId = new Map([JAPAN_WC1998, JAPAN_WC2002, JAPAN_WC2006, JAPAN_WC2010, JAPAN_WC2014, JAPAN_WC2018, JAPAN_WC2022, JAPAN_WC2026].flat().map((c) => [c.id, c]));
  assert.equal(Object.keys(WC_PLAY_TRAITS).length, 59);
  for (const [id, traits] of Object.entries(WC_PLAY_TRAITS)) {
    assert.ok(traits.every((t) => byId.get(id)?.traits.includes(t)), id);
    assert.equal(new Set(byId.get(id).traits).size, byId.get(id).traits.length, id);
  }
  assert.deepEqual(withPlayTraits('wc2002-17', ['captain']), ['captain']);
  assert.throws(() => withPlayTraits('wc2022-08', ['curve', 'captain']), /特性が多すぎます/);
  console.log('OK 日本代表カードのプレー特性: 59枚');
}

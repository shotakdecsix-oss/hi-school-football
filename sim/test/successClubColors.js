// サクセスのプロクラブのチームカラー（data/clubColors.js）。エンジンは回さない。
import assert from 'node:assert/strict';
import { UNIVERSITIES, COMMUNITY, J1, J2, J3, OVERSEAS_MID, OVERSEAS_TOP, OVERSEAS_GIANT } from '../../data/destinations.js';
import { CLUB_COLORS, CLUB_UNVERIFIED, clubKit } from '../../data/clubColors.js';
import { validKit, matchKits, dist, schoolKit } from '../../data/kits.js';
import { CLUB_KITS, NATION_KITS } from '../../data/teamKits.js';
import { NATIONS } from '../../data/nations.js';
import { newSuccess, prepareMatch, setTraining } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { CLUB_RENAMES, RETIRED_CLUBS } from '../../data/clubNames.js';
import { SCENES } from '../success/scenes.js';

const oldKey = (n) => Object.keys(CLUB_RENAMES).find((o) => CLUB_RENAMES[o] === n) ?? n; // 色の表は旧表記のキーも持つ
const clubs = [...J1, ...J2, ...J3, ...COMMUNITY, ...OVERSEAS_MID, ...OVERSEAS_TOP, ...OVERSEAS_GIANT];
for (const name of clubs) assert.ok(validKit(clubKit(name)), `色が無い: ${name}`);
assert.equal(Object.keys(CLUB_COLORS).length, new Set([...clubs.map(oldKey), ...RETIRED_CLUBS]).size, '表に余分な名前（旧表記・名簿から消えた名前の色は古いセーブのために残す）');
assert.equal(clubKit(UNIVERSITIES[0]), null);
for (const name of [...J1, ...J2, ...J3]) assert.ok(CLUB_COLORS[oldKey(name)][2] || CLUB_UNVERIFIED.includes(oldKey(name)));
for (const n of ['ガンバ大阪', 'FC東京', '北海道コンサドーレ札幌']) assert.equal(matchKits([clubKit(n), clubKit(J1[0])], 0)[0].pat, 'v', n);
// data/teamKits.js の表が優先（色のあるクラブは全部）
for (const [n, k] of Object.entries(CLUB_KITS)) { assert.deepEqual(clubKit(n), k, n); assert.ok(CLUB_COLORS[n], `名簿に無い: ${n}`); assert.ok(validKit(k), n); }
for (const [id, k] of Object.entries(NATION_KITS)) assert.ok(NATIONS.some((x) => x.id === id) && validKit(k), id);
for (const k of [...Object.values(CLUB_KITS), ...Object.values(NATION_KITS)]) assert.deepEqual(schoolKit({ kit: k }), k, '無効な項目が無い');
assert.equal(Object.keys(CLUB_KITS).length + Object.keys(NATION_KITS).length, 195);
// 柄は2色の平均で比べる（data/kits.js と同じ）
const avg = (o) => (o.pat ? '#' + [1, 3, 5].map((i) => Math.round((parseInt(o.shirt.slice(i, i + 2), 16) + parseInt(o.sub.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('') : o.shirt);
// Jの全対戦で、シャツと GK が見分けられる
const pro = [...J1, ...J2, ...J3];
for (const h of pro) for (const a of pro) {
  if (h === a) continue;
  const [x, y] = matchKits([clubKit(h), clubKit(a)], 0);
  assert.ok(dist(avg(x), avg(y)) >= 175, `${h} - ${a}`);
}
// 試合の準備に自クラブ・相手の色が入り、エンジンの入力には入らない
let s = newSuccess(11);
s = joinClub(s, s.offers[0].id);
const p = prepareMatch(setTraining(s, { scene: Object.keys(SCENES)[0], intensity: 'normal' }));
assert.deepEqual(p.kits, [clubKit(s.club.name), clubKit(p.opponent)]);
assert.ok(!('kits' in p.input));
console.log(`OK サクセスのチームカラー（${clubs.length}クラブ・未確認 ${CLUB_UNVERIFIED.length}）`);

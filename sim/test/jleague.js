// J1〜J3 の実名名簿: 生成物が元の CSV と一致・新規開始から実名・印の無いセーブは架空のまま・移籍の差分の形。エンジンは回さない。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../tools/jleague.mjs';
import { PRO_DIVISIONS } from '../../data/proClubs.js';
import { japanWcFaceParts } from '../../data/japanWcFaceParts.js';
import { faceFeatures } from '../../data/faceparts.js';
import { REAL_SQUADS, REAL_COVERAGE } from '../../data/jleaguePlayers.js';
import { newRealMark, realRows, realPlayers, realStrength, pickBalanced, validRealMark, PERS_STD, WEAK_STD } from '../realRoster.js';
import { createTeammates } from '../success/club.js';
import { SQUAD_COUNT } from '../success/consts.js';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { opponentSquad } from '../success/match.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { newPro } from '../pro/state.js';
import { prepareMatch } from '../pro/match.js';
import { serialize as proSer, deserialize as proDes } from '../pro/save.js';
import { QUOTA, SQUAD_SIZE } from '../pro/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK 実名名簿: ${name}`); passed++; }
const all = Object.values(REAL_SQUADS).flat(), ids = new Set(all.map((r) => r[0])), isReal = (p) => ids.has(p.id.replace(/^pro:/, ''));

await test('生成物が docs/research/J/ と一致し、60クラブ・idの重複なし', () => {
  const { errors, files, coverage } = build();
  assert.deepEqual(errors, []);
  for (const [path, text] of Object.entries(files)) assert.ok(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8') === text, `${path} を作り直す（node sim/tools/jleague.mjs）`);
  assert.deepEqual(Object.keys(REAL_SQUADS).sort(), PRO_DIVISIONS.flat().sort());
  assert.equal(ids.size, all.length);
  assert.deepEqual(coverage, REAL_COVERAGE);
  console.log(`   届いている分: ${coverage.total}人中 顔 ${coverage.face}・特性 ${coverage.trait}・体重 ${coverage.weight}`);
});
await test('能力は CSV の10倍のまま・生年月日どおりの年齢・顔の指定が描ける', () => {
  const csv = readFileSync(new URL('../../docs/research/J/J1_能力.csv', import.meta.url), 'utf8').split('\n');
  const head = csv[0].replace(/^\uFEFF/, '').trim().split(','), row = csv[1].trim().split(',');
  const p = realPlayers(row[head.indexOf('クラブ')]).find((x) => x.name.join(' ') === row[head.indexOf('選手名')]);
  assert.equal(p.play.ab[0], Math.round(Number(row[head.indexOf('パス')]) * 10));
  assert.equal(p.play.body.h, Number(row[head.indexOf('身長')]));
  for (const r of all) { const parts = japanWcFaceParts(r[0]); if (parts) assert.deepEqual(japanWcFaceParts(`pro:${r[0]}`), parts); faceFeatures(1, parts); }
  for (const club of PRO_DIVISIONS.flat()) for (const x of realPlayers(club)) assert.ok(x.play.no >= 1 && x.play.no <= 99 && x.play.ab.every(Number.isInteger) && Number.isInteger(x.born));
});
await test('空欄はゲームの標準値（性格50・逆足5・体重は身長から）。利き足の空欄は埋めない', () => {
  const raw = PRO_DIVISIONS.flat().flatMap((c) => REAL_SQUADS[c].map((r) => [r, realPlayers(c).find((p) => p.id === r[0])]));
  for (const [r, p] of raw) {
    if (!r[14]) assert.ok(Object.values(p.pers).every((v) => v === PERS_STD), p.id);
    if (!r[15]) assert.equal(p.play.body.weak, WEAK_STD);
    if (!r[13]) assert.equal(p.play.body.w, Math.round((p.play.body.h - 100) * 0.9));
    assert.equal(p.play.body.foot, r[9]);
  }
});
await test('28人・24人の選び方: GK2人以上・先発11を含む', () => {
  for (const club of PRO_DIVISIONS.flat()) {
    const starters = realRows(club).filter((r) => r[11] === 1).map((r) => r[0]);
    for (const [size, quota] of [[SQUAD_SIZE, QUOTA], [24, SQUAD_COUNT]]) {
      const picked = pickBalanced(club, realPlayers(club), size, quota);
      assert.equal(picked.length, size); assert.equal(new Set(picked.map((p) => p.id)).size, size);
      assert.ok(starters.every((id) => picked.some((p) => p.id === id)), `${club} 先発11`);
      assert.ok(picked.filter((p) => p.play.mainPosition === 'GK').length >= 2);
    }
  }
});
await test('Jリーグモード: 新規は自クラブも相手も実名、保存して読める', () => {
  const s = newPro(5, { pick: PRO_DIVISIONS[2][0] });
  assert.equal(s.players.length, SQUAD_SIZE); assert.ok(s.players.every(isReal));
  assert.deepEqual(s.league.clubs.map((c) => c.strength), PRO_DIVISIONS[2].map(realStrength));
  const m = prepareMatch(s);
  assert.ok(m.rosters[1].every(isReal));
  assert.equal(proSer(proDes(proSer(s))), proSer(s));
  const custom = newPro(5, { clubName: 'テストFC' });
  assert.ok(!custom.players.some(isReal)); assert.ok(prepareMatch(custom).rosters[1].every(isReal));
});
await test('Jリーグモード: 印の無いセーブは架空の選手のまま', () => {
  const s = newPro(5, { pick: PRO_DIVISIONS[2][0] });
  const old = structuredClone(s); delete old.real;
  const read = proDes(proSer(old));
  assert.equal(read.real, undefined);
  assert.ok(!prepareMatch(read).rosters[1].some(isReal));
});
await test('サクセス: 同じ名簿・背番号が重ならない・印の無いセーブは架空のまま', () => {
  for (const seed of [1, 2, 3]) {
    const n = newSuccess(seed), s = joinClub(n, n.offers[0].id);
    assert.deepEqual(checkSuccess(s), []);
    assert.equal(s.club.players.length, 24); assert.ok(s.club.players.every(isReal));
    assert.equal(new Set([...s.club.players, s.hero].map((p) => p.play.no)).size, 25);
    assert.equal(serialize(deserialize(serialize(s))), serialize(s));
    const index = s.league.clubs.findIndex((c) => c.name !== s.club.name);
    assert.ok(opponentSquad(s, index).every(isReal));
    const old = structuredClone(s); delete old.real;
    assert.ok(!opponentSquad(old, index).some(isReal));
  }
  assert.ok(!createTeammates(1, '日本代表:a', 140).some(isReal));
});
await test('移籍の差分: 抜ける・入る。知らない選手や版は弾く', () => {
  const [from, to] = PRO_DIVISIONS[0], id = REAL_SQUADS[from][0][0];
  const mark = { ...newRealMark(), moves: { [id]: to } };
  assert.ok(validRealMark(mark) && validRealMark(undefined) && validRealMark(newRealMark()));
  assert.ok(!realRows(from, mark).some((r) => r[0] === id) && realRows(to, mark).some((r) => r[0] === id));
  assert.equal(realRows(to, mark).length, REAL_SQUADS[to].length + 1);
  assert.ok(!validRealMark({ ...mark, data: 'x' }) && !validRealMark({ ...mark, moves: { nobody: to } }) && !validRealMark({ ...mark, moves: { [id]: 'ない' } }));
});
console.log(`実名名簿 ${passed}件`);

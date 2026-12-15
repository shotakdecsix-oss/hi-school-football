// B23 H-4: 殿堂と日本代表の接続。殿堂の選手でプールを作る・同じ人（名前＋学校＋卒業年度）は招集で1枚まで・開始→招集→1試合。
import assert from 'node:assert/strict';
import { hallEntry } from '../hall/save.js';
import { newNational, squadPool, setSquad, pack, unpack } from '../national/save.js';
import { cardById, personKey } from '../national/cards.js';
import { poolProblem } from '../national/pool.js';
import { squadProblem, pickBlock, autoCall, ruleOf } from '../national/squad.js';
import { beginCycle, simOne, nextGame } from '../national/cycle.js';

let passed = 0;
const test = async (name, fn) => { await fn(); console.log(`OK 殿堂と代表: ${name}`); passed++; };

// 歴代カードの選手を元に、殿堂の写しを作る（GK 3人＋外野手。高校・サクセスが混ざる）
const base = squadPool(newNational(5, { mode: 'history' }));
const gks = base.filter((p) => p.play.mainPosition === 'GK'), outs = base.filter((p) => p.play.mainPosition !== 'GK');
const entry = (p, i, from, school, year) => hallEntry({ ...p, id: `${from}:${i}`, play: { ...p.play, no: 1 + (i % 25) } }, { from, school, year, age: 22, at: 'peak' });
const hall = (n = 25) => [...gks.slice(0, 3), ...outs.slice(0, n - 3)].map((p, i) => entry(p, i, i % 3 ? 'hs' : 'sx', i % 3 ? '試験高校' : null, i % 3 ? 2030 + i : null));

await test('殿堂のみ: 25人で始められ、選手に出どころ（record）が残る。足りなければ理由を出す', () => {
  const s = newNational(1, { mode: 'success', successPlayers: hall() });
  assert.equal(poolProblem(s.pool), null);
  const players = squadPool(s);
  assert.equal(players.length, 25);
  assert.ok(players.every((p) => ['hs', 'sx'].includes(p.record.from)));
  assert.ok(players.some((p) => p.id.startsWith('sx:hs:')) && players.some((p) => p.id === 'sx:0'));
  assert.deepEqual(s.pool.cardIds, []); // GK がいて23人以上なら補わない
  assert.throws(() => newNational(1, { mode: 'success', successPlayers: [] }), /殿堂に選手がいません/);
});
await test('GK補充: 足りない分だけ歴代のGKで補う（GK最低1人・23人以上）。補ったカードは歴代のGK・同じ人は1枚', () => {
  const noGk = hall().filter((e) => e.play.mainPosition !== 'GK'); // 22人・GKなし
  const a = newNational(4, { mode: 'success', successPlayers: noGk });
  assert.equal(a.pool.cardIds.length, 1);
  const few = newNational(4, { mode: 'success', successPlayers: hall().slice(0, 8) }); // GK3人を含む8人 → 15人補う
  assert.equal(few.pool.cardIds.length, 15);
  assert.equal(squadPool(few).length, 23);
  for (const s of [a, few]) {
    const added = squadPool(s).filter((p) => s.pool.cardIds.includes(p.id));
    assert.ok(added.every((p) => p.play.mainPosition === 'GK' && cardById(p.id)));
    assert.equal(new Set(added.map((p) => personKey(cardById(p.id)))).size, added.length);
    assert.equal(poolProblem(s.pool), null);
    assert.equal(squadProblem(s.pool, autoCall(s.pool, 'friendly'), 'friendly'), null);
  }
  assert.deepEqual(newNational(4, { mode: 'success', successPlayers: noGk }).pool, a.pool); // 決まった選び方
  assert.equal(unpack(pack(a)).pool.cardIds.length, 1); // 保存して読み直せる（保存の形は変えない）
});
await test('殿堂のみ（GK補充あり）: 開始→招集→1試合が通る', () => {
  const s = newNational(8, { mode: 'success', successPlayers: hall().filter((e) => e.play.mainPosition !== 'GK'), managerName: '試験' });
  const ids = autoCall(s.pool, 'friendly');
  assert.equal(squadProblem(s.pool, ids, 'friendly'), null);
  assert.ok(ids.some((id) => s.pool.cardIds.includes(id)));
  assert.notDeepEqual(simOne(beginCycle(setSquad(s, ids, 'friendly'))), beginCycle(setSquad(s, ids, 'friendly')));
});
await test('同じ人: 高校の卒業生とそのサクセスの2枚は招集で1枚まで（名前・学校・卒業年度が同じとき）', () => {
  const list = hall();
  const twin = entry(list[4], 99, 'sx', '試験高校', list[4].record.year); // 別ID・同じ名前・同じ学校と年度
  list[4] = { ...list[4], record: { ...list[4].record, school: '試験高校', year: 2034 } };
  const twin2 = { ...twin, record: { ...twin.record, year: 2034 } };
  const s = newNational(2, { mode: 'success', successPlayers: [...list, twin2] });
  const a = squadPool(s).find((p) => p.id === `sx:${list[4].id}`), b = squadPool(s).find((p) => p.id === twin2.id);
  assert.ok(a && b);
  assert.equal(pickBlock(s.pool, [a.id], b.id), '同じ人を選択済み');
  assert.equal(squadProblem(s.pool, [a.id, b.id]), '同じ人を2枚招集できません');
  assert.equal(ruleOf(s.pool).min, 23);
  const ids = autoCall(s.pool); // おまかせでも2枚入らない
  assert.ok(!(ids.includes(a.id) && ids.includes(b.id)));
  assert.equal(squadProblem(s.pool, ids), null);
});
await test('同じ人でない: 学校か卒業年度が違う・無いときは別人（名前が同じでも2枚招集できる）', () => {
  const list = hall(), p = list[5];
  let n = 90;
  const other = (school, year) => ({ ...entry(list[5], n++, 'hs', school, year), name: p.name });
  const s = newNational(3, { mode: 'success', successPlayers: [{ ...p, record: { ...p.record, school: '試験高校', year: 2035 } }, other('別の高校', 2035), other('試験高校', 2036), other(null, null)].concat(list.filter((x) => x.id !== p.id)) });
  const [x, ...rest] = squadPool(s).filter((q) => q.name.join() === p.name.join());
  assert.ok(rest.length >= 3);
  for (const y of rest) assert.equal(pickBlock(s.pool, [x.id], y.id), null);
});
for (const mode of ['success', 'both']) {
  await test(`${mode}: 開始→招集→1試合が通る`, () => {
    const s = newNational(7, { mode, successPlayers: hall(), managerName: '試験' });
    const ids = autoCall(s.pool, 'friendly');
    assert.equal(squadProblem(s.pool, ids, 'friendly'), null);
    let state = beginCycle(setSquad(s, ids, 'friendly'));
    assert.ok(nextGame(state));
    state = simOne(state);
    assert.notDeepEqual(state, beginCycle(setSquad(s, ids, 'friendly'))); // 1試合進んだ
  });
}
console.log(`殿堂と代表の試験 ${passed} 件 OK`);

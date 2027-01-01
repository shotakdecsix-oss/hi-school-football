// B69 段階1: 卒業時の能力の記録（grad.ab）と、読むだけの読み込み（store.peek）。状態を直接作る。
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { ownPlayers } from '../players.js';
import { startAlumni, advanceAlumni } from '../careers.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';
import { createStore } from '../store.js';

// 卒業させた状態を直接作る
const graduate = () => {
  const s = newGame(61, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' }), p = ownPlayers(s)[0];
  p.play.ab = p.play.ab.map(v => Math.min(200, Math.round(v * 2.2))); p.pers.amb = 90; p.play.development.ceiling = p.play.ab.map(v => Math.min(200, v + 40));
  startAlumni(s, p, 2026);
  p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role: s.archive.alumni[p.id].grad.role };
  s.schools[s.ownSchool].roster = s.schools[s.ownSchool].roster.filter(i => i !== p.id);
  return { s, id: p.id };
};

// 1. 記録は複製。年度を進めても変わらない
{
  const { s, id } = graduate(), grad = s.archive.alumni[id].grad, at = [...s.persons[id].play.ab];
  assert.deepEqual(grad.ab, at); assert.notEqual(grad.ab, s.persons[id].play.ab);
  for (let y = 2027; y <= 2032; y++) advanceAlumni(s, y);
  assert.notDeepEqual(s.persons[id].play.ab, at); assert.deepEqual(grad.ab, at);
  assert.deepEqual(checkState(s), []); assert.deepEqual(deserialize(serialize(s)), s);
}
// 2. 無くてもよい。あれば32個の整数10〜200
{
  const { s, id } = graduate();
  const chk = ab => { const t = structuredClone(s); if (ab === undefined) delete t.archive.alumni[id].grad.ab; else t.archive.alumni[id].grad.ab = ab; return checkState(t); };
  const full = v => Array(32).fill(v);
  for (const ab of [undefined, full(10), full(200)]) assert.deepEqual(chk(ab), []);
  for (const ab of [null, {}, [], full(9), full(201), full(50.5), full('50'), Array(31).fill(50), Array(33).fill(50)]) assert.notDeepEqual(chk(ab), [], JSON.stringify(ab));
}
// 3. peek: load と同じ結果で、何も書かない。版21・22はメモリ上で移行
function fakeIdb() {
  const stores = new Map(); let writes = 0, fresh = true;
  const open = () => {
    const req = {};
    queueMicrotask(() => {
      req.result = {
        createObjectStore: (n, { keyPath }) => stores.set(n, { keyPath, rows: new Map() }), close() {},
        transaction() {
          const tx = { abort() { tx.aborted = true; } };
          tx.objectStore = n => {
            const s = stores.get(n), request = value => { const r = {}; queueMicrotask(() => { r.result = value(); r.onsuccess?.(); }); return r; };
            return {
              getAll: () => request(() => structuredClone([...s.rows.values()])),
              get: key => request(() => structuredClone(s.rows.get(JSON.stringify(key)))),
              put: v => { writes++; s.rows.set(JSON.stringify(v[s.keyPath]), structuredClone(v)); },
              delete: key => { writes++; s.rows.delete(JSON.stringify(key)); },
            };
          };
          setTimeout(() => (tx.aborted ? tx.onabort?.() : tx.oncomplete?.()), 0);
          return tx;
        },
      };
      if (fresh) { fresh = false; req.onupgradeneeded?.(); }
      req.onsuccess();
    });
    return req;
  };
  return { open, stores, writes: () => writes, snapshot: () => structuredClone(stores) };
}
for (const version of [SCHEMA_VERSION, 33, 32, 22, 21]) {
  const idb = fakeIdb(), store = createStore(idb), { s, id } = graduate();
  await store.save(s, 'manual1');
  if (version < SCHEMA_VERSION) { // 保存先の中身を古い版の形にする
    const slot = idb.stores.get('slots').rows.get('"manual1"'); slot.schema = version;
    const world = idb.stores.get('chunks').rows.get(JSON.stringify(['manual1', 'world', slot.cur])).value;
    world.meta.schemaVersion = version;
    if (version === 21) { delete world.world.club.captain; delete world.world.club.fmgr; }
  }
  const before = idb.snapshot(), count = idb.writes();
  const got = await store.peek('manual1');
  assert.equal(idb.writes(), count, `版${version}: peek は書かない`); assert.deepEqual(idb.snapshot(), before);
  assert.equal(got.recovered, false); assert.equal(got.state.meta.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(got.state.archive.alumni[id], s.archive.alumni[id]);
  // load は従来どおり: 古い版は退避を書く。結果は peek と同じ
  assert.deepEqual(await store.load('manual1'), got);
  assert.equal(idb.stores.get('chunks').rows.has(JSON.stringify(['manual1', 'backup', version])), version < SCHEMA_VERSION);
  if(version===33){
    const backup=idb.stores.get('chunks').rows.get(JSON.stringify(['manual1','backup',33])).value;
    const original=before.get('chunks').rows;
    for(const chunk of backup.chunks)assert.deepEqual(chunk.value,original.get(JSON.stringify(chunk.key)).value);
    await store.save(got.state,'manual1');
    assert.deepEqual((await store.load('manual1')).state,got.state);
    assert.deepEqual(idb.stores.get('chunks').rows.get(JSON.stringify(['manual1','backup',33])).value,backup);
  }
}
// 4. peek も、読めないときは前の日の保存へ戻って知らせる。版違い・空の枠はエラー
{
  const idb = fakeIdb(), store = createStore(idb), { s } = graduate();
  await store.save(s, 'manual1');
  const next = structuredClone(s); next.clock.day++; await store.save(next, 'manual1');
  const slot = idb.stores.get('slots').rows.get('"manual1"');
  idb.stores.get('chunks').rows.delete(JSON.stringify(['manual1', 'world', slot.cur]));
  const before = idb.snapshot(), got = await store.peek('manual1');
  assert.equal(got.recovered, true); assert.equal(got.day, s.clock.day); assert.deepEqual(idb.snapshot(), before);
  await assert.rejects(store.peek('manual2'), /保存データがありません/);
  slot.layout = 1;
  await assert.rejects(store.peek('manual1'), e => e.name === 'SaveVersionError');
}
console.log('OK 卒業時の能力の記録と peek（B69 段階1）');

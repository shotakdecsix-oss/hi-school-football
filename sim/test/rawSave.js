import assert from 'node:assert/strict';
import { createStore } from '../store.js';
import { newGame } from '../state.js';
import { decodeRaw } from '../rawSave.js';
import { fakeIdb } from './fakeIdb.js';

const idb = fakeIdb();
await createStore(idb).save(newGame(123), 'manual1');
const stores = idb.dbs.get('hsf-game');
const chunks = stores.get('chunks').rows;
const world = chunks.get(JSON.stringify(['manual1', 'world', 'a'])).value.world;
const [home, away] = Object.keys(world.schools);
world.matches.broken = { id: 'broken', day: 0, comp: Object.keys(world.comps)[0], home, away, own: { check: null } };
await assert.rejects(createStore(idb).exportAll(), /試合記録が不正です/);

const bytes = Uint8Array.from({ length: 120003 }, (_, i) => i % 251);
const value = {
  blob: new Blob([bytes], { type: 'application/x-test' }),
  buffer: bytes.buffer.slice(1),
  views: [bytes.subarray(1), new Float32Array([1, -0, -0.125]), new Int16Array([-7, 380])],
  scalars: [undefined, NaN, Infinity, -Infinity, -0],
};
chunks.set(JSON.stringify(['orphan', 'backup']), { key: ['orphan', 'backup'], value });
const snapshot = () => structuredClone(Object.fromEntries([...stores].map(([name, { rows }]) => [name, [...rows.values()]])));
const before = snapshot();
const transactions = [];
const store = createStore({
  open(...args) {
    const request = idb.open(...args);
    queueMicrotask(() => {
      const db = request.result, transact = db.transaction;
      db.transaction = (names, mode) => {
        transactions.push([names, mode]);
        assert.equal(mode, 'readonly');
        const tx = transact(names, mode), objectStore = tx.objectStore;
        tx.objectStore = name => ({ getAll: objectStore(name).getAll });
        return tx;
      };
    });
    return request;
  },
});
const json = await store.exportRaw();
assert.deepEqual(transactions, [[['slots', 'chunks'], 'readonly']]);
const wire = JSON.parse(json).chunks.at(-1).value;
assert.deepEqual(wire.blob, { $blob: Buffer.from(bytes).toString('base64'), type: value.blob.type });
assert.deepEqual(wire.buffer, { $ab: Buffer.from(value.buffer).toString('base64') });
assert.deepEqual(wire.views[0], { $u8: Buffer.from(value.views[0]).toString('base64'), t: 'Uint8Array' });
const restored = decodeRaw(json);
const blob = restored.chunks.at(-1).value.blob;
assert.ok(blob instanceof Blob);
assert.equal(blob.type, value.blob.type);
assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes);
assert.deepEqual(restored, before);
assert.deepEqual(snapshot(), before);
console.log('OK 緊急セーブ書き出し: 整合性エラーでも原本とバイナリを復元でき、保存領域は不変');

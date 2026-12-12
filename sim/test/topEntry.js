// トップ画面の入口: ?go= の読み取り、「続きから」の有無（読むだけ）、上書きの確認が要るか。
import assert from 'node:assert/strict';
import { fakeIdb } from './fakeIdb.js';
import { createProStore } from '../pro/store.js';
import { createSuccessStore } from '../success/store.js';
import { createNationalStore } from '../national/store.js';
import { newNational } from '../national/save.js';
import { newPro } from '../pro/state.js';
import { newSuccess } from '../success/state.js';
import { entryOf, continuable, latestSchoolSlot, autoSave, versionReason } from '../../ui/topEntry.js';

assert.deepEqual(['?go=new', '?go=continue', '?go=load', '?go=x', ''].map(entryOf), ['new', 'continue', 'load', null, null]);

const school = (...rows) => ({ list: async () => rows });
assert.equal((await latestSchoolSlot(school({ id: 'manual2' }, { id: 'manual1' }))).id, 'manual2');
assert.equal(await latestSchoolSlot(school({ id: 'manual2', unusable: true }, { id: 'manual1' })), null);
assert.equal(await latestSchoolSlot(school({ id: 'auto', unusable: true })), null);

const success = createSuccessStore(fakeIdb()), league = createProStore(fakeIdb()), national = createNationalStore(fakeIdb());
const stores = { hs: school(), success, league, national };
const none = { hs: null, success: null, league: null, national: null };
assert.deepEqual(await continuable(stores), { hs: false, success: false, league: false, national: false, why: none });
assert.equal(await autoSave(success), null);
// 手動枠だけでは「続きから」は押せず、上書きの確認も要らない
await success.save(newSuccess(1), 'manual1');
assert.equal((await continuable(stores)).success, false);
assert.equal(await autoSave(success), null);
await success.save(newSuccess(2));
await league.save(newPro(3, { school: null, ids: [], clubName: 'テストFC' }));
const before = [await success.list(), await league.list()];
assert.deepEqual(await continuable({ ...stores, hs: school({ id: 'manual1' }) }), { hs: true, success: true, league: true, national: false, why: none });
await national.save(newNational(4, { mode: 'history' }));
assert.equal((await continuable({ ...stores, hs: school({ id: 'manual1' }) })).national, true);
assert.ok((await autoSave(success)).name);
assert.equal((await autoSave(league)).name, 'テストFC');
assert.deepEqual([await success.list(), await league.list()], before); // 調べても書き換わらない
// 版違い: 理由が出る（使えるときは出ない）
const stuck = (...rows) => ({ list: async () => rows, latest: async () => { throw new Error('版'); } });
const old = { id: 'auto0', unusable: true, schema: 1 }, newer = { id: 'manual1', unusable: true, newer: true, schema: 99 };
const out = await continuable({ hs: school(newer), success: stuck(old), league: stuck({ id: 'manual1' }), national: stuck(old) });
assert.match(out.why.hs, /新しい版/); assert.match(out.why.success, /版1/); assert.equal(out.why.league, null); assert.match(out.why.national, /版1/);
assert.equal(versionReason({ id: 'auto0' }), null);
console.log('OK トップ画面の入口（?go=・続きの有無・版違いの理由・上書き確認の判定・読むだけ）');

// トップ画面の入口: ?go= の読み取り、「続きから」の有無（読むだけ）、上書きの確認が要るか。
import assert from 'node:assert/strict';
import { fakeIdb } from './fakeIdb.js';
import { createProStore } from '../pro/store.js';
import { createSuccessStore } from '../success/store.js';
import { newPro } from '../pro/state.js';
import { newSuccess } from '../success/state.js';
import { entryOf, continuable, latestSchoolSlot, hasAutoSave } from '../../ui/topEntry.js';

assert.deepEqual(['?go=new', '?go=continue', '?go=load', '?go=x', ''].map(entryOf), ['new', 'continue', 'load', null, null]);

const school = (...rows) => ({ list: async () => rows });
assert.equal((await latestSchoolSlot(school({ id: 'manual2' }, { id: 'manual1' }))).id, 'manual2');
assert.equal(await latestSchoolSlot(school({ id: 'manual2', unusable: true }, { id: 'manual1' })), null);
assert.equal(await latestSchoolSlot(school({ id: 'auto', unusable: true })), null);

const success = createSuccessStore(fakeIdb()), league = createProStore(fakeIdb());
const stores = { hs: school(), success, league };
assert.deepEqual(await continuable(stores), { hs: false, success: false, league: false });
assert.equal(await hasAutoSave(success), false);
// 手動枠だけでは「続きから」は押せず、上書きの確認も要らない
await success.save(newSuccess(1), 'manual1');
assert.equal((await continuable(stores)).success, false);
assert.equal(await hasAutoSave(success), false);
await success.save(newSuccess(2));
await league.save(newPro(3, { school: null, ids: [], clubName: 'テストFC' }));
const before = [await success.list(), await league.list()];
assert.deepEqual(await continuable({ ...stores, hs: school({ id: 'manual1' }) }), { hs: true, success: true, league: true });
assert.equal(await hasAutoSave(success), true);
assert.equal(await hasAutoSave(league), true);
assert.deepEqual([await success.list(), await league.list()], before); // 調べても書き換わらない
console.log('OK トップ画面の入口（?go=・続きの有無・上書き確認の判定・読むだけ）');

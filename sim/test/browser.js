import {changeDay,changeRestThreshold} from '../training.js';
import {isPlaceholderSchool} from '../schoolNames.js';
import { createStore } from '../store.js?v=2';
import { newGame ,SCHEMA_VERSION} from '../state.js';
import { advanceDay } from '../advance.js';
import { pack, exportSave, readSaveFile } from '../save.js';
import { ownPlayers } from '../players.js';
import {readReports} from './reportHelpers.js';
import {tabTo6} from '../../render/zoneedit.js';

const output = document.getElementById('result');
const lines = [];
const assert = (ok, name) => { if (!ok) throw new Error(name); lines.push(`OK ${name}`); output.textContent = lines.join('\n'); };
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const dbName = 'hsf-stage3-test';
const store = createStore({ open: (_name, version) => indexedDB.open(dbName, version) });
async function corruptLatest() {
  const latest = (await store.list()).find(s => s.id.startsWith('auto'));
  const req = indexedDB.open(dbName, 1);
  await new Promise((resolve, reject) => {
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction('chunks', 'readwrite');
      tx.objectStore('chunks').put({ key: [latest.id, 'world'], value: {} });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onabort = () => reject(tx.error);
    };
  });
}
try {
  let state = newGame(987);
  await store.save(state);
  const firstSlot = (await store.list()).find(s => s.id.startsWith('auto')).id;
  state = advanceDay(state).state; await store.save(state);
  const secondSlot = (await store.list()).find(s => s.id.startsWith('auto')).id;
  assert(firstSlot !== secondSlot, '自動2枠を交互に更新');
  assert(equal((await store.latest()).state, state), 'IndexedDB world/archiveの復元');
  await store.save(state, 'manual1'); await store.save(state, 'manual2'); await store.save(state, 'manual3');
  assert(equal(await store.load('manual2'), state), '手動3枠の保存・読み込み');
  const original = structuredClone(state);
  for (let i = 0; i < 364; i++) { state = advanceDay(readReports(state)).state; await store.save(state); }
  assert((await store.latest()).state.clock.day === 365, '365日進行と毎日の実保存');
  assert(equal(await store.load('manual1'), original), '自動保存で手動枠を変えない');
  await corruptLatest();
  const recovered = await store.latest();
  assert(recovered.recovered && recovered.state.clock.day === 364, '最新破損時にもう一方へ復旧');
  await store.save(state);
  const zip = await exportSave(state), data = await readSaveFile(zip);
  assert(equal(await store.importData(data), state), 'gzip書き出し・読み込み・保存');
  const before = await store.list(), future = pack(state);
  future.schemaVersion = future.meta.schemaVersion = 99;
  let rejected = false;
  try { await store.importData(future); } catch { rejected = true; }
  assert(rejected && equal(await store.list(), before), '未来版は保存枠を変更せず拒否');
  const broken = pack(state); broken.world.ownSchool = 's404'; rejected = false;
  try { await store.importData(broken); } catch { rejected = true; }
  assert(rejected && equal(await store.list(), before), '参照破損は保存枠を変更せず拒否');
  const batch = [advanceDay(state).state]; batch.push(advanceDay(batch[0]).state);
  await Promise.all(batch.map(s => store.save(s)));
  assert(equal((await store.latest()).state, batch[1]), '連続書き込みの順序を維持');
  const legacy = await (await fetch('../fixtures/v1.json')).json();
  legacy.world.clock.day = 120;
  const migrated = await store.importData(legacy);
  assert(migrated.clock.day === 120 && ownPlayers(migrated).length === 36, 'v1から日付を保ち36人を追加');
  const req = indexedDB.open(dbName, 1);
  const backup = await new Promise((resolve, reject) => {
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result, tx = db.transaction('chunks');
      const row = tx.objectStore('chunks').get(['backup', 'world']);
      tx.oncomplete = () => { db.close(); resolve(row.result.value); };
      tx.onabort = () => reject(tx.error);
    };
  });
  assert(backup.schemaVersion === 1 && backup.world.clock.day === 120 && Object.keys(backup.world.persons).length === 0, '移行前の原本をbackupへ退避');
  assert(equal((await store.latest()).state, migrated), '移行後の部員と日付を再読込');
  let connection, opens = 0, rejectConnections = false;
  const reconnectStore = createStore({ open: (_name, version) => {
    const request = indexedDB.open('hsf-stage3-reconnect-test', version);
    request.addEventListener('success', () => {
      connection = request.result; opens++;
      if (rejectConnections) {
        const nativeTransaction = connection.transaction.bind(connection), db = connection;
        connection.transaction = (...args) => { db.close(); return nativeTransaction(...args); };
      }
    });
    return request;
  } });
  await reconnectStore.save(migrated);
  let count = opens;
  connection.close(); // 明示closeはcloseイベントを出さない。実際のInvalidStateErrorを再現。
  assert((await reconnectStore.list()).length > 0 && opens === count + 1, 'close通知なしでも保存一覧を再接続');
  count = opens; connection.close();
  assert(equal(await reconnectStore.load((await reconnectStore.list()).find(s => s.id.startsWith('auto')).id), migrated) && opens === count + 1, '閉じた接続から読込を復旧');
  count = opens; connection.close();
  await reconnectStore.save(migrated);
  assert(opens === count + 1 && equal((await reconnectStore.latest()).state, migrated), '閉じた接続から保存を復旧');
  connection.close(); connection.dispatchEvent(new Event('close'));
  count = opens; await reconnectStore.list();
  assert(opens === count + 1, 'closeイベントで接続キャッシュを破棄');
  connection.dispatchEvent(new Event('versionchange'));
  count = opens; await reconnectStore.list();
  assert(opens === count + 1, 'versionchangeで接続キャッシュを破棄');
  const beforeFailure = await reconnectStore.list();
  connection.close(); connection.dispatchEvent(new Event('close')); rejectConnections = true; count = opens;
  let connectionRejected = false;
  try { await reconnectStore.save(migrated); } catch (e) { connectionRejected = e.message.includes('接続を再開できません'); }
  assert(connectionRejected && opens === count + 2, '再接続も失敗したら1回で打ち切る');
  rejectConnections = false;
  assert(equal(await reconnectStore.list(), beforeFailure), '開始できなかった保存で枠を変更しない');
  await reconnectStore.save(migrated);
  assert(equal((await reconnectStore.latest()).state, migrated), '接続障害後も次の保存を実行できる');
  const legacy4=await(await fetch('../fixtures/v4.json')).json(),v5=await store.importData(legacy4);
  assert(v5.meta.schemaVersion===SCHEMA_VERSION&&equal(v5.persons,legacy4.world.persons)&&equal(v5.matches,legacy4.world.matches)&&v5.clock.day===legacy4.world.clock.day,'v4からv6へ人物・過去試合・日付を保持して移行');
  const backupRequest=indexedDB.open(dbName,1);
  const v4Backup=await new Promise((resolve,reject)=>{
    backupRequest.onerror=()=>reject(backupRequest.error);
    backupRequest.onsuccess=()=>{
      const db=backupRequest.result,tx=db.transaction('chunks'),row=tx.objectStore('chunks').get(['backup','world']);
      tx.oncomplete=()=>{db.close();resolve(row.result.value);};tx.onabort=()=>reject(tx.error);
    };
  });
  assert(v4Backup.schemaVersion===4&&equal(v4Backup.world.persons,legacy4.world.persons),'v4の移行前原本をbackupに保持');
  const legacy5=await(await fetch('../fixtures/v5.json')).json(),v6=await store.importData(legacy5);
  assert(v6.meta.schemaVersion===SCHEMA_VERSION&&equal(v6.persons,legacy5.world.persons)&&v6.recruit.year===2026,'v5からv6へ既存人物を保って勧誘年度を追加');
  const request5=indexedDB.open(dbName,1);
  const backup5=await new Promise((resolve,reject)=>{
    request5.onerror=()=>reject(request5.error);
    request5.onsuccess=()=>{const db=request5.result,tx=db.transaction('chunks'),row=tx.objectStore('chunks').get(['backup','world']);
      tx.oncomplete=()=>{db.close();resolve(row.result.value);};tx.onabort=()=>reject(tx.error);};
  });
  assert(backup5.schemaVersion===5&&equal(backup5.world.persons,legacy5.world.persons),'v5の移行前原本をbackupに保持');
  const legacy6=await(await fetch('../fixtures/v6.json')).json(),v7=await store.importData(legacy6);
  assert(v7.meta.schemaVersion===SCHEMA_VERSION&&equal(v7.persons,legacy6.world.persons)&&equal(v7.matches,legacy6.world.matches),'v6→v7で人物と履歴を保持');
  assert(v7.club.training.week.every(e=>equal(e.pm,{menu:e.menu,intensity:e.intensity})),'旧1日予定を同じ午前午後へ変換');
  await store.save(v7);assert(equal(await store.load((await store.list()).find(s=>s.id.startsWith('auto')).id),v7),'午前午後をIndexedDB保存/読込');
  const legacy7=await(await fetch('../fixtures/v7.json')).json(),v8=await store.importData(legacy7);
  assert(v8.meta.schemaVersion===SCHEMA_VERSION&&equal(v8.persons,legacy7.world.persons)&&equal(v8.club.training,{...legacy7.world.club.training,restThreshold:null}),'v7→v8は人物・午前午後の練習を保持');
  assert(v8.club.coach.friendly==='monthly'&&v8.club.coach.goal===null,'月1回の設定と未選択の目標を初期化');
  const legacy8=await(await fetch('../fixtures/v8.json')).json(),v9=await store.importData(legacy8);
  assert(v9.meta.schemaVersion===SCHEMA_VERSION&&equal(v9.club.tactics[0].zones,tabTo6(legacy8.world.club.tactics[0].zones)),'v8の10行配置を公開変換で6行へ移行');
  assert(equal(v9.matches,legacy8.world.matches)&&equal(v9.persons,legacy8.world.persons),'5×6への移行で人物・過去試合を保持');
  const legacy9=await(await fetch('../fixtures/v9.json')).json(),current=await store.importData(legacy9);
  assert(current.meta.schemaVersion===SCHEMA_VERSION&&Object.values(current.schools).every(s=>!isPlaceholderSchool(s.name)),'v9仮校名を置換し学校IDを保持');
  assert(equal(current.persons,legacy9.world.persons)&&equal(current.matches,legacy9.world.matches)&&equal(current.club.training,{...legacy9.world.club.training,restThreshold:null}),'校名移行で人物/過去試合/練習を保持');
  const request9=indexedDB.open(dbName,1);
  const backup9=await new Promise((resolve,reject)=>{request9.onerror=()=>reject(request9.error);request9.onsuccess=()=>{const db=request9.result,tx=db.transaction('chunks'),row=tx.objectStore('chunks').get(['backup','world']);tx.oncomplete=()=>{db.close();resolve(row.result.value);};tx.onabort=()=>reject(tx.error);};});
  assert(backup9.schemaVersion===9&&equal(backup9.world.schools,legacy9.world.schools),'v9の元の仮校名をbackupに保持');
  const advised=changeDay(current,current.clock.day,{menu:'manager',theme:'defense',intensity:'normal',pm:{menu:'pass',intensity:'light'}});
  await store.save(advised,'manual1');assert(equal(await store.load('manual1'),advised),'重点つきおすすめと手動コマをIndexedDB保存/読込');
  const legacy10=await(await fetch('../fixtures/v10.json')).json(),v11=await store.importData(legacy10);
  assert(v11.meta.schemaVersion===SCHEMA_VERSION&&equal(v11.club.training,{...legacy10.world.club.training,restThreshold:null}),'v10の予定・保存パターンを保持し個別休養を初期化');
  const tuned=changeDay(changeRestThreshold(v11,60),v11.clock.day,{menu:'manager',theme:'attack',intensity:'normal',fixedIntensity:'hard'});
  await store.save(tuned,'manual2');assert(equal(await store.load('manual2'),tuned),'個別休養とおすすめの強度指定をIndexedDB保存/読込');
  lines.push(`保存量 ${new TextEncoder().encode(JSON.stringify(pack(migrated))).length} bytes`);
  const times = [];
  for (let i = 0; i < 10; i++) {
    const start = performance.now(); await store.save(migrated); times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  lines.push(`ブラウザ保存10回 中央値 ${((times[4] + times[5]) / 2).toFixed(1)}ms 最大 ${times[9].toFixed(1)}ms（この端末のみ）`);
  lines.push('PASS browser storage'); output.textContent = lines.join('\n');
} catch (e) { output.textContent = `${lines.join('\n')}\nFAIL ${e.message}\n${e.stack}`; }

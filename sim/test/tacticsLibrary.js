import assert from 'node:assert/strict';
import { formationShape, shapeZones } from '../../data/shape.js';
import { shapeSlots } from '../../data/roles.js';
import { normTactics } from '../../data/tactics.js';
import { createTacticsLibrary, LIBRARY_LIMIT, LIBRARY_MODES, previewLibraryTactic } from '../tacticsLibrary.js';
import { fakeIdb } from './fakeIdb.js';

const idb = fakeIdb();
const library = createTacticsLibrary(idb);
const modes = Object.keys(LIBRARY_MODES);
const tactics = normTactics({ line: .5, onLose: 1, risk: -1 });
const base = { formation: '4-4-2', tactics: normTactics({ late: 2 }) };
const target = { ...base, selection: ['mine'], starters: ['starter'], bench: ['reserve'], setp: { fk: 1 }, instr: { mine: { pos: -1 } } };
const keys = ['selection', 'starters', 'bench', 'setp', 'instr'];
const free = formationShape('4-3-3');
free[9][0] += .02;

for (const mode of modes) {
  await createTacticsLibrary(idb).save(mode, mode, { ...target, formation: '4-3-3', tactics: { ...tactics, late: 1 } });
}
const list = await library.list();
assert.equal(list.length, 3);
assert.deepEqual([...idb.dbs.keys()], ['hsf-shared']);
assert.deepEqual([...idb.dbs.get('hsf-shared').keys()], ['tactics']);
for (const source of modes) {
  const entry = list.find((row) => row.mode === source);
  assert.deepEqual(Object.keys(entry).sort(), ['formation', 'id', 'mode', 'name', 'savedAt', 'tactics', 'version', ...(source === 'pro' ? [] : ['zones', 'roles'])].sort());
  assert.equal(entry.name, source);
  assert.ok(Number.isFinite(entry.savedAt));
  assert.deepEqual(entry.tactics, tactics);
  for (const destination of modes) {
    const before = structuredClone(target);
    const result = previewLibraryTactic(entry, destination, target);
    assert.equal(result.warning, destination === 'pro' && source !== 'pro' ? '6局面の配置・役割は反映されません。' : '');
    assert.equal(result.setup.formation, '4-3-3');
    assert.deepEqual(result.setup.tactics, { ...tactics, late: 2 });
    for (const key of keys) assert.deepEqual(result.setup[key], target[key]);
    assert.deepEqual(target, before);
  }
}

const shapeEntry = await library.save('自由配置', 'school', { formation: '4-3-3', shape: free, tactics });
const pro = previewLibraryTactic(shapeEntry, 'pro', target);
assert.equal(pro.setup.formation, target.formation);
assert.equal(pro.setup.shape, undefined);
assert.equal(pro.setup.tactics.line, .5);
assert.match(pro.warning, /陣形は現在のまま/);
for (const mode of ['school', 'national']) {
  const result = previewLibraryTactic(shapeEntry, mode, target);
  assert.deepEqual(result.setup.shape, free);
  assert.notEqual(result.setup.shape, shapeEntry.shape);
}
const zones = shapeZones(free); zones.att[0][0] = '0a';
const slot = shapeSlots(free).findIndex((item, index) => index > 0 && item.opts.includes('WG') && item.std !== 'WG');
assert.ok(slot > 0);
const roles = { [slot]: 'WG' };
const enriched = await library.save('局面', 'school', { formation: '4-3-3', shape: free, tactics, zones, roles });
const carried = previewLibraryTactic(enriched, 'national', target);
assert.deepEqual(carried.setup.zones, zones);
assert.deepEqual(carried.setup.roles, roles);
assert.notEqual(carried.setup.zones, enriched.zones);
const limited = previewLibraryTactic({ ...enriched, shape: undefined }, 'pro', target);
assert.match(limited.warning, /6局面の配置・役割/);
assert.equal(limited.setup.zones, undefined);
assert.throws(() => previewLibraryTactic({ ...enriched, zones: {} }, 'national', target), /ゾーン/);
await library.remove(enriched.id);
const defaults = list.find(row => row.mode === 'school');
const cleared = previewLibraryTactic(defaults, 'national', { ...target, formation: defaults.formation, zones, roles });
assert.equal(cleared.setup.zones, undefined); assert.equal(cleared.setup.roles, undefined);
const unknown = previewLibraryTactic({ ...shapeEntry, shape: undefined, formation: 'unknown' }, 'national', target);
assert.equal(unknown.setup.formation, target.formation);
assert.match(unknown.warning, /陣形は現在のまま/);
for (const bad of [{ line: 1.01 }, { line: Infinity }, { line: '0.5' }, { madeUp: 1 }, { late: 1 }, {}]) {
  assert.throws(() => previewLibraryTactic({ ...shapeEntry, tactics: bad }, 'pro', target), /指示/);
}
assert.throws(() => previewLibraryTactic({ ...shapeEntry, shape: [[0, 0]] }, 'school', target), /shape/);
assert.throws(() => previewLibraryTactic({ ...shapeEntry, version: 2 }, 'pro', target), /形式/);
await assert.rejects(library.save('不正', 'pro', { ...base, tactics: { line: 2 } }), /範囲外/);

await library.rename(shapeEntry.id, ' 改名 ');
assert.equal((await library.list()).find(({ id }) => id === shapeEntry.id).name, '改名');
for (let i = list.length + 1; i < LIBRARY_LIMIT; i++) await library.save('枠' + i, 'pro', base);
await assert.rejects(library.save('満杯', 'pro', base), /30件/);
assert.equal((await library.list()).length, LIBRARY_LIMIT);
await library.remove(shapeEntry.id);
assert.ok(!(await library.list()).some(({ id }) => id === shapeEntry.id));
await library.save('削除後', 'pro', base);
assert.equal((await library.list()).length, LIBRARY_LIMIT);

const unavailable = createTacticsLibrary(null);
assert.equal(unavailable.available, false);
await assert.rejects(unavailable.list(), /IndexedDB/);
await assert.rejects(unavailable.save('保存', 'pro', base), /IndexedDB/);
console.log('OK 戦術ライブラリ: 3モード全9組、自由配置、無効値、改名、上限、削除、IndexedDB なし');

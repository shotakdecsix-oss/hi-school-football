// 戦術プリセットの枠（選んで保存・上書き・削除・12枠・名前）と、古いセーブの互換（2026-12-10）。保存形式（club.tactics の配列・SCHEMA_VERSION）は変えない。
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { baseSetup, saveBaseSetup, loadTacticPreset, deleteTacticPreset, TACTIC_PRESET_LIMIT, tacticSlotId, tacticSlotNo } from '../friendly.js';
import { serialize, deserialize, pack, unpack } from '../save.js';
import { checkState } from '../check.js';

const state = newGame(20261115), setup = baseSetup(state);
assert.equal(TACTIC_PRESET_LIMIT, 12);
assert.deepEqual([1, 2, 3, 12].map(tacticSlotId), ['base', 'preset-2', 'preset-3', 'preset-12']);
assert.deepEqual(['base', 'preset-2', 'preset-12', 'preset-13', 'preset-1', 'x'].map(tacticSlotNo), [1, 2, 12, 13, 0, 0]);

// 古いセーブ（従来の3枠。名前・id は従来のまま）が、そのまま読めて呼び出せる
const old3 = (() => {
  let s = saveBaseSetup(state, setup);
  s = saveBaseSetup(s, { ...setup, formation: '4-3-3', tactics: { line: 1 }, preset: { add: true, name: '前から守る' } });
  return saveBaseSetup(s, { ...setup, preset: { add: true, name: '低く守る' } });
})();
assert.deepEqual(old3.club.tactics.map(t => t.id), ['base', 'preset-2', 'preset-3']);
const loaded = deserialize(serialize(old3)), packed = unpack(pack(old3));
for (const s of [loaded, packed]) {
  assert.equal(s.meta.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(s.club.tactics, old3.club.tactics);
  assert.deepEqual(checkState(s), []);
  const t = s.club.tactics[1];
  assert.equal(loadTacticPreset(s, baseSetup(s), t).formation, '4-3-3');
}

// 空き枠を選んで保存（枠7）。ほかの枠は変わらず、使用中になる。名前が付く
const to7 = saveBaseSetup(old3, { ...setup, formation: '4-2-3-1', preset: { id: 'preset-7', name: '枠七' } });
assert.deepEqual(to7.club.tactics.map(t => t.id), ['base', 'preset-2', 'preset-3', 'preset-7']);
assert.equal(to7.club.tactics[3].name, '枠七'); assert.equal(to7.club.lineup.tactic, 'preset-7');
assert.deepEqual(to7.club.tactics.slice(0, 3), old3.club.tactics);
// 既存の枠への上書き（枠2）。枠の位置・id は変わらず、名前は指定がなければ残る
const over = saveBaseSetup(to7, { ...setup, formation: '4-4-2', preset: { id: 'preset-2' } });
assert.equal(over.club.tactics.length, 4); assert.equal(over.club.tactics[1].name, '前から守る'); assert.equal(over.club.tactics[1].shape.def, '4-4-2');
// 同じ名前・不正な枠・長すぎる名前は拒否（保存されない）
assert.throws(() => saveBaseSetup(to7, { ...setup, preset: { id: 'preset-8', name: '枠七' } }), /同じ名前/);
assert.throws(() => saveBaseSetup(to7, { ...setup, preset: { id: 'preset-13', name: 'x' } }), /枠が不正/);
assert.throws(() => saveBaseSetup(to7, { ...setup, preset: { id: 'abc', name: 'x' } }), /枠が不正/);
assert.throws(() => saveBaseSetup(to7, { ...setup, preset: { id: 'preset-8', name: 'あ'.repeat(25) } }), /1〜24文字/);

// 12枠まで保存でき、13個目は拒否。保存・復元でも同じで、検査も通る
let full = state;
for (let n = 1; n <= TACTIC_PRESET_LIMIT; n++) full = saveBaseSetup(full, { ...setup, preset: { id: tacticSlotId(n), name: `戦術${n}` } });
assert.equal(full.club.tactics.length, 12);
assert.throws(() => saveBaseSetup(full, { ...setup, preset: { add: true, name: '13' } }), /12つまで/);
assert.deepEqual(checkState(deserialize(serialize(full))), []);
assert.deepEqual(unpack(pack(full)).club.tactics, full.club.tactics);
const bytes = serialize(full).length; // 12枠でもセーブの大きさは小さい（目安を報告に書く）
console.log(`  12枠のセーブ ${bytes} 字（3枠 ${serialize(old3).length} 字）`);

// 削除: 使用中でない枠は消えるだけ。使用中の枠は残りの先頭に切り替わり、先発・控えは変わらない。最後の1つ・空き枠は拒否
const del = deleteTacticPreset(to7, 'preset-2');
assert.deepEqual(del.club.tactics.map(t => t.id), ['base', 'preset-3', 'preset-7']); assert.equal(del.club.lineup.tactic, 'preset-7');
assert.deepEqual(del.club.lineup.starters, to7.club.lineup.starters); assert.deepEqual(checkState(del), []);
const delUse = deleteTacticPreset(to7, 'preset-7');
assert.deepEqual(delUse.club.tactics.map(t => t.id), ['base', 'preset-2', 'preset-3']); assert.equal(delUse.club.lineup.tactic, 'base');
assert.deepEqual(delUse.club.lineup.subs, to7.club.lineup.subs); assert.deepEqual(checkState(delUse), []);
assert.deepEqual(checkState(deserialize(serialize(delUse))), []);
assert.throws(() => deleteTacticPreset(to7, 'preset-9'), /空です/);
let one = old3; for (const id of ['preset-2', 'preset-3']) one = deleteTacticPreset(one, id);
assert.throws(() => deleteTacticPreset(one, one.club.tactics[0].id), /最後の1つ/);
// 削除のあとに空いた枠へまた保存できる
assert.equal(saveBaseSetup(del, { ...setup, preset: { id: 'preset-2', name: '戻す' } }).club.tactics.length, 4);
assert.deepEqual(old3.club.tactics.map(t => t.id), ['base', 'preset-2', 'preset-3']); // 元の状態は変えない
console.log('OK 戦術プリセットの枠');

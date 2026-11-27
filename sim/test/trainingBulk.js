// メモ5: ルーチンの「おすすめの重点・強度」は保存して表示し続ける（画面を離れても・再読み込みしても初期値に戻らない）
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { setBulk, bulkChoice, changeWeek, THEMES } from '../training.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';

const state = newGame(20261127), t0 = state.club.training;
assert.equal(t0.bulk, undefined);
assert.deepEqual(bulkChoice(state), { theme: 'balanced', intensity: 'auto' }, '旧データ・未設定は既定');
const theme = Object.keys(THEMES).find(k => k !== 'balanced');
// 重点を選ぶ → 保存され、選び直さなくても表示が続く
let s = setBulk(state, { theme, intensity: 'hard' });
assert.deepEqual(bulkChoice(s), { theme, intensity: 'hard' });
assert.deepEqual(checkState(s), []);
// 14コマをおすすめにしても保持。日が進む・保存→読み込みでも同じ
const rec = { menu: 'manager', theme, intensity: 'normal', fixedIntensity: 'hard' };
s = setBulk(changeWeek(s, Array.from({ length: 7 }, () => ({ ...rec, pm: rec }))), { theme, intensity: 'hard' });
assert.deepEqual(bulkChoice(s), { theme, intensity: 'hard' });
const back = deserialize(serialize(s)); assert.deepEqual(bulkChoice(back), { theme, intensity: 'hard' });
// 選択が無い旧データでも、週のメニューが「おすすめ・攻撃」なら表示はそれに合う（バランスに戻らない）
const legacy = structuredClone(s); delete legacy.club.training.bulk;
assert.deepEqual(bulkChoice(legacy), { theme, intensity: 'hard' });
// 無効な重点は保存せず（例外）、壊れた保存値は表示で無視して週のメニューから決める
assert.throws(() => setBulk(state, { theme: 'x', intensity: 'auto' }));
const broken = structuredClone(s); broken.club.training.bulk = { theme: 'x', intensity: 'auto' };
assert.deepEqual(bulkChoice(broken), { theme, intensity: 'hard' });
assert.ok(checkState(broken).length > 0, '壊れた値は検査で分かる');
// 手でメニューを変えたら選択を外す（null）→ 週のメニューに従う
assert.equal(setBulk(s, null).club.training.bulk, undefined);
console.log('OK trainingBulk: 重点・強度の保存と表示の保持');

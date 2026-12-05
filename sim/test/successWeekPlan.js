// サクセス: 週の選択（練習＋試合指示）。指示は保存に入らず、週の画面で決めた指示が試合前へ渡る／旧セーブ不変
import assert from 'node:assert/strict';
import { newSuccess, prepareMatch, setTraining } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { pack, serialize } from '../success/save.js';
import { seedWhere } from './seedSearch.js';

async function test(name, fn) { await fn(); console.log(`OK successWeekPlan: ${name}`); }
const joined = (seed) => { const s = newSuccess(seed); return joinClub(s, s.offers[0].id); };
const starter = () => joined(seedWhere(1, (seed) => prepareMatch(joined(seed)).status === 'start', { max: 500, label: 'start' }));
const plan = { scene: 'instr_shoot', intensity: 'normal' };

await test('週の指示は試合前に渡る（省略は意識の初期値・null は指示なし）。状態（保存）は変わらない', () => {
  const s = starter(), t = setTraining(s, plan), before = serialize(pack(t));
  const dflt = prepareMatch(t), none = prepareMatch(t, { instr: null }), set = prepareMatch(t, { instr: { stay: 1, shoot: -1 } });
  assert.deepEqual(dflt.instr ?? null, dflt.defaultInstr ?? null);
  assert.equal(none.instr, null);
  assert.deepEqual(set.instr, { stay: 1, shoot: -1 });
  assert.equal(serialize(pack(t)), before, 'prepareMatch は状態を変えない');
});
await test('練習の選択だけの旧い流れ（指示を渡さない）は従来と同じ', () => {
  const s = starter(), t = setTraining(s, plan);
  assert.equal(JSON.stringify(prepareMatch(t, {}).instr), JSON.stringify(prepareMatch(t).instr));
});
await test('不正な指示は拒否される', () => {
  const t = setTraining(starter(), plan);
  assert.throws(() => prepareMatch(t, { instr: { stay: 9 } }));
});

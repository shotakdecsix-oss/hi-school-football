// 出場不可の選手がいても、保存済みのスタメン・控えを残し、欠員の席だけを入れ替える
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { baseSetup, saveBaseSetup, slotAptitude, automaticLineup, selectionSize } from '../friendly.js';
import { ownPlayers, isActivePlayer } from '../players.js';

const state = newGame(20261126), auto = baseSetup(state);
const st = saveBaseSetup(state, auto);                       // 保存済み＝自動のスタメン
const sel0 = baseSetup(st).selection, before = JSON.stringify(st.club.lineup);
const out = ids => p => !ids.includes(p.id);
const diff = (a, b) => a.map((x, i) => (x === b[i] ? -1 : i)).filter(i => i >= 0);
// ④ 全員可なら従来と完全一致
assert.deepEqual(baseSetup(st, out([])).selection, sel0);
// ① 先発1人が出場停止 → その席だけ変わる（控えから適性が最も高い人。控えは玉突きでベンチ外が入る）
const sel1 = baseSetup(st, out([sel0[3]])).selection, d1 = diff(sel0, sel1);
assert.ok(!sel1.includes(sel0[3]) && new Set(sel1).size === selectionSize(state, out([sel0[3]])));
assert.ok(d1.includes(3) && d1.every(i => i === 3 || i >= 11), '先発は欠員の席だけ、残りの変更は控え');
assert.ok(sel0.slice(11).includes(sel1[3]) || !sel0.includes(sel1[3]), '控えかベンチ外から');
// ② 先発2人＋控え1人が負傷
const bad = [sel0[2], sel0[7], sel0[13]], sel2 = baseSetup(st, out(bad)).selection;
assert.ok(bad.every(id => !sel2.includes(id)) && new Set(sel2).size === selectionSize(state, out(bad)));
assert.deepEqual(diff(sel0, sel2).filter(i => i < 11), [2, 7]);
for (let i = 0; i < 11; i++) if (![2, 7].includes(i)) assert.equal(sel2[i], sel0[i]);
// ③ GKが出場不可 → 控えのGK（なければベンチ外のGK）が入る
const gkOut = baseSetup(st, out([sel0[0]])).selection;
assert.notEqual(gkOut[0], sel0[0]); assert.equal(state.persons[gkOut[0]].play.pos.GK >= 15, true);
// 保存データは書き換えない・役割は不変
assert.equal(JSON.stringify(st.club.lineup), before);
// ⑤ 出場可能が11人未満なら従来どおり（例外）
const few = ownPlayers(state).filter(isActivePlayer).slice(0, 10).map(p => p.id);
assert.throws(() => baseSetup(st, p => few.includes(p.id)), /11人未満/);
// eligible なしの呼び出しは従来どおり
assert.deepEqual(baseSetup(st).selection, sel0);
console.log('OK lineupRepair（欠員の席だけ入れ替え）');

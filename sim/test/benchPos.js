// 控え7枠のポジション指定（任意。club.lineup.benchPos）: 設定あり/なし・自動・補充・保存・旧データ
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { baseSetup, saveBaseSetup, automaticLineup, repairLineup, placeBench, normBenchPos, validateSetup, BENCH_POSITIONS } from '../friendly.js';
import { checkState as check } from '../check.js';

const state = newGame(20261127), auto = baseSetup(state), isGK = id => state.persons[id].play.pos.GK === 20;
// 旧データ: benchPos なし → 従来と同じ（automaticLineup の第5引数なしと一致）
assert.deepEqual(auto.selection, automaticLineup(state, auto.formation));
assert.equal(auto.benchPos, undefined);
assert.equal(normBenchPos([null, null, null, null, null, null, null]), undefined);
assert.equal(normBenchPos(['XX', null, null, null, null, null, null]), undefined);
// 自動: 枠のポジションの適性が高い選手が、その枠に入る（未設定の枠は従来）
const bp = ['FW', null, 'CB', null, 'CM', null, 'GK'];
const sel = automaticLineup(state, auto.formation, () => true, 'base', bp);
assert.equal(new Set(sel).size, 18); assert.deepEqual(sel.slice(0, 11), auto.selection.slice(0, 11));
const bench = sel.slice(11), pool = auto.selection.slice(11).concat([]);
for (const [i, pos] of bp.entries()) if (pos && pos !== 'GK') {
  const others = state.persons[bench[i]].play.pos[pos];
  const best = Math.max(...[...new Set([...pool, ...bench])].filter(id => !isGK(id)).map(id => state.persons[id].play.pos[pos]));
  assert.ok(others >= best - 6, `枠${i + 1}(${pos})の適性 ${others} が最良 ${best} から遠い`);
}
assert.ok(isGK(bench[6]), 'GK枠にGKが入る');
// GKの控えを1人含むルールは維持（GK枠なしでも従来どおり控えGKが入る）
const noGK = automaticLineup(state, auto.formation, () => true, 'base', ['FW', 'CB', null, null, null, null, null]);
assert.ok(noGK.slice(11).some(isGK), '控えにGKがいない');
// 保存・読み戻し・チェック
const withPos = { ...auto, selection: sel, benchPos: bp }, st = saveBaseSetup(state, withPos);
assert.deepEqual(st.club.lineup.benchPos, bp);
assert.deepEqual(baseSetup(st).benchPos, bp);
assert.deepEqual(baseSetup(st).selection, sel);
assert.equal(check(st).filter(e => /控えのポジション/.test(e)).length, 0);
const bad = structuredClone(st); bad.club.lineup.benchPos = ['ZZ'];
assert.ok(check(bad).some(e => /控えのポジション/.test(e)));
assert.throws(() => validateSetup(state, { ...auto, benchPos: ['ZZ', null, null, null, null, null, null] }));
// 補充: 控えの欠員（出場不可）は、その枠のポジションの適性順にベンチ外から補う
const gone = sel[11], out = p => p.id !== gone, rep = repairLineup(st, auto.formation, undefined, sel, out, bp);
assert.ok(rep && !rep.includes(gone) && new Set(rep).size === 18);
assert.deepEqual(rep.filter((_, i) => i !== 11), sel.filter((_, i) => i !== 11).map((id, i) => rep.filter((_, k) => k !== 11)[i]));
const repBase = baseSetup(st, out).selection; assert.ok(!repBase.includes(gone) && repBase.slice(0, 11).join() === sel.slice(0, 11).join());
// 枠のポジションを変えると、その枠にスタメン外の適性最上位が入る（他の枠にいれば入れ替え）
const sel2 = placeBench(state, sel, 1, 'DM');
assert.equal(new Set(sel2).size, 18);
const cands = Object.values(state.persons).filter(p => p.school === state.ownSchool && p.play && !sel.slice(0, 11).includes(p.id) && p.play.pos.GK !== 20);
assert.ok(state.persons[sel2[12]].play.pos.DM >= Math.max(...cands.map(p => p.play.pos.DM)) - 4);
assert.deepEqual(placeBench(state, sel, 1, null), sel);
assert.ok(BENCH_POSITIONS.includes('LW'));
console.log('OK benchPos: 設定あり/なし・自動・補充・入れ替え・保存・旧データ');

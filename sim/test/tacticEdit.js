// いま編集中の枠（便A）: 保存先は1つ。元（フォーメーション・お手本・自分の枠）から枠3に保存しても、ほかの枠は1文字も変わらない。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { baseSetup, saveBaseSetup, loadTacticPreset, tacticSlotId } from '../friendly.js';
import { serialize } from '../save.js';
import { previewClassicTactic } from '../tacticsLibrary.js';
import { CLASSIC_TEAM_NAMES, CLASSIC_TEAM_TACTICS } from '../../data/classicTeams.js';
import { FORMATIONS } from '../../data/formations.js';
import { normTactics } from '../../data/tactics.js';
import { slotSetup, formationSource, sourceName, uniqueName, freeSlot } from '../../ui/tactics.js';

const save = (s, setup, n, name) => saveBaseSetup(s, { ...setup, preset: { id: tacticSlotId(n), ...(name ? { name } : {}) } });
const text = (s, n) => JSON.stringify(s.club.tactics.find((t) => t.id === tacticSlotId(n)));
let state = newGame(20261115);
const first = baseSetup(state);
state = save(state, first, 1, '基本戦術');
state = save(state, { ...first, formation: '4-3-3', tactics: normTactics({ line: 1 }) }, 2, '攻める用');
state = save(state, baseSetup(state), 1); // 試合用は枠1
const before = serialize(state);

// 枠を押しただけ・元を選んだだけでは、セーブは変わらない
const s2 = slotSetup(state, 2);
assert.equal(s2.formation, '4-3-3');
assert.deepEqual(s2.selection, first.selection);
const formation = formationSource(state, first, '3-5-2');
assert.equal(formation.formation, '3-5-2');
assert.deepEqual(formation.tactics, normTactics());
for (const k of ['instr', 'zones', 'roles', 'shape']) assert.equal(formation[k], undefined);
assert.deepEqual(formation.selection, first.selection);
const entry = CLASSIC_TEAM_TACTICS.map((e) => ({ ...e, ...CLASSIC_TEAM_NAMES[e.id] })).find((e) => e.modes.includes('school'));
const classic = previewClassicTactic(entry, 'school', first, true).setup;
const ownSlot = loadTacticPreset(state, first, state.club.tactics[0]);
assert.equal(serialize(state), before);

// 枠2を直して保存 → 枠2だけが変わる
const edited = save(state, { ...s2, tactics: normTactics({ line: -1 }) }, 2);
assert.equal(text(edited, 1), text(state, 1));
assert.notEqual(text(edited, 2), text(state, 2));
assert.equal(edited.club.tactics.length, 2);

// 試合で使う: 中身は1文字も変えず、試合用の枠だけが替わる（先発・控えもそのまま）
const used = saveBaseSetup(state, { ...slotSetup(state, 2), preset: { id: tacticSlotId(2) } });
assert.equal(used.club.lineup.tactic, 'preset-2');
assert.equal(JSON.stringify(used.club.tactics), JSON.stringify(state.club.tactics));
assert.deepEqual(used.club.lineup.starters, state.club.lineup.starters);
assert.deepEqual(used.club.lineup.subs, state.club.lineup.subs);
assert.equal(serialize(state), before);

// 元が3種類のどれでも、調整して枠3に保存 → 枠3に入り、ほかの枠は変わらない
assert.equal(freeSlot(state.club.tactics), 3);
for (const [source, label] of [[formation, '3-5-2'], [classic, entry.name], [ownSlot, '基本戦術']]) {
  const adjusted = { ...source, tactics: { ...source.tactics, line: .5 } };
  const name = uniqueName(sourceName(label), state.club.tactics, tacticSlotId(3));
  const out = save(state, adjusted, 3, name);
  const t = out.club.tactics.find((x) => x.id === 'preset-3');
  assert.equal(t.name, name);
  assert.equal(t.shape.def, adjusted.formation);
  assert.deepEqual(t.team, normTactics(adjusted.tactics));
  if (adjusted.instr) assert.deepEqual(t.instr, adjusted.instr);
  assert.equal(text(out, 1), text(state, 1));
  assert.equal(text(out, 2), text(state, 2));
}
// 枠1を直している途中で「別の枠に保存」→ 枠3。枠1は元のまま
const other = save(state, { ...slotSetup(state, 1), tactics: normTactics({ line: 1 }) }, 3, uniqueName('基本戦術', state.club.tactics, 'preset-3'));
assert.equal(text(other, 1), text(state, 1));
assert.equal(other.club.tactics.find((x) => x.id === 'preset-3').name, '基本戦術 2');

// 名前: かっこの中を除く・重なれば番号・24文字まで
assert.equal(sourceName('アーセナル 1930年代（チャップマン）'), 'アーセナル 1930年代');
assert.equal(uniqueName('あ'.repeat(24), [{ id: 'base', name: 'あ'.repeat(24) }], 'preset-2'), 'あ'.repeat(22) + ' 2');
for (const e of Object.values(CLASSIC_TEAM_NAMES)) assert.ok(sourceName(e.name).length >= 1);
assert.equal(Object.keys(FORMATIONS).length, 11);
console.log('OK いま編集中の枠');

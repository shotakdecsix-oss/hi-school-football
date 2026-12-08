// B93: 代表の相手国の選手の表示名。全ての国で作れる・同じ入力は同じ・同名なし・名前以外は変えない・親善と大会の両方で差し替わる。
import assert from 'node:assert/strict';
import { NATIONS } from '../../data/nations.js';
import { NATION_LANG } from '../../data/nation-names.js';
import { nameList, renameForeign } from '../success/ntNames.js';
import { createTeammates } from '../success/club.js';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { debugForceWindow, debugForceCup, debugToOffseason, debugCupIds } from '../success/debugNt.js';
import { setTraining } from '../success/state.js';
import { prepareNtMatch } from '../success/ntMatch.js';
import { prepareNtCupMatch } from '../success/ntCup.js';

const KATAKANA = /^[ァ-ヶー・]+$/;
const foes = NATIONS.filter((n) => n.id !== 'jpn');
assert.deepEqual(Object.keys(NATION_LANG).sort(), foes.map((n) => n.id).sort());
const base = createTeammates(7, 'テスト代表', 100, null);
const rest = (list) => list.map(({ name, kana, ...p }) => p);
for (const n of foes) {
  const all = nameList(n.id);
  assert.ok(all.length >= base.length, n.id);
  for (const name of all) { for (const t of name) assert.match(t, KATAKANA, n.id); assert.ok(name[0].length <= 8, `${n.id} ${name[0]}`); }
  const a = renameForeign(7, 1, n.id, structuredClone(base)), full = a.map((p) => p.name.join(' '));
  assert.equal(new Set(full).size, full.length, `同名 ${n.id}`);
  assert.deepEqual(renameForeign(7, 1, n.id, structuredClone(base)), a);
  assert.notDeepEqual(renameForeign(7, 2, n.id, structuredClone(base)).map((p) => p.name), a.map((p) => p.name));
  assert.deepEqual(rest(a), rest(base));
}
console.log(`OK ntNames: 全${foes.length}か国で名前が作れる・同名なし・名前以外は不変`);

const s = joinClub(newSuccess(11), newSuccess(11).offers[0].id);
const check = (p) => {
  const names = [...p.rosters[1].map((x) => x.name.join(' ')), ...p.input.teams[1].players.map((x) => x.name), ...p.input.teams[1].bench.map((x) => x.name)];
  for (const name of names) assert.match(name, /^[ァ-ヶー・ ]+$/);
  for (const name of names) assert.equal(name, name.trim());
};
const w = debugForceWindow(s, 'u20'), st = setTraining(w.state, w.plan);
for (const g of [0, 1]) check(prepareNtMatch(st, g));
const o = debugToOffseason(s), c = debugForceCup(o, debugCupIds(o)[0]);
check(prepareNtCupMatch(c));
console.log('OK ntNames: 親善試合と大会の相手の名簿・試合の入力がカタカナ名');

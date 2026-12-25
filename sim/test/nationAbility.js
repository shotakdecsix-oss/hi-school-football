// B23 対戦国の能力値 段1: 変換の決定性とデータの形・各国の先発11の強さ（設計 docs/design/B23_対戦国の実在メンバー.md §3・§4）。
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { NATIONS } from '../../data/nations.js';
import { NATION_SQUADS } from '../../data/nationSquads.js';
import { NATION_SQUAD_NAMES, REAL_NAMES } from '../../data/nationSquadNames.js';
import { NAB } from '../../engine/abil.js';
import { squadStrength } from '../national/roster.js';
import { build, ABILITY_COLUMNS, NAME_MAX, POS } from '../tools/nationAbility.mjs';

const ids = Object.keys(NATION_SQUADS), nat = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
assert.equal(typeof REAL_NAMES, 'boolean');
assert.equal(ABILITY_COLUMNS.length, NAB);
assert.ok(ids.length >= 43);
assert.deepEqual(Object.keys(NATION_SQUAD_NAMES), ids, '名前の表と人の表で国が同じ');
const strengthOf = (sq, xiOnly) => squadStrength(sq.filter((p) => !xiOnly || p[7]).map((p) => ({ id: `p${p[0]}`, play: { ab: p[3], mainPosition: p[1] } })));
const off = [];
for (const id of ids) {
  assert.ok(nat[id] && id !== 'jpn', `${id}: data/nations.js に無い`);
  const sq = NATION_SQUADS[id], names = NATION_SQUAD_NAMES[id], nos = sq.map((p) => p[0]);
  assert.equal(sq.length, 26, `${id}: 26人`);
  assert.equal(new Set(nos).size, nos.length, `${id}: 背番号の重複`);
  assert.ok(sq.filter((p) => p[1] === 'GK').length >= 3, `${id}: GK 3人以上`);
  assert.equal(sq.filter((p) => p[7]).length, 11, `${id}: 先発11`);
  assert.deepEqual(Object.keys(names).map(Number).sort((a, b) => a - b), [...nos].sort((a, b) => a - b), `${id}: 名札と背番号が同じ`);
  for (const [no, main, apt, ab, h, foot, tier] of sq) {
    assert.ok(POS.includes(main) && apt.length === 10 && apt.every((v) => Number.isInteger(v) && v >= 0 && v <= 20), `${id} ${no}: 適性`);
    assert.equal(apt[POS.indexOf(main)], Math.max(...apt), `${id} ${no}: 主ポジの適性が最大`);
    assert.ok(ab.length === NAB && ab.every((v) => Number.isInteger(v) && v >= 10 && v <= 200), `${id} ${no}: 能力は 10〜200 の整数32個`);
    assert.ok(h === 0 || (h >= 150 && h <= 210), `${id} ${no}: 身長`);
    assert.ok(['', 'right', 'left', 'both'].includes(foot) && [0, 1, 2].includes(tier), `${id} ${no}: 利き足・主力度`);
    assert.ok([...names[no]].length >= 1 && [...names[no]].length <= NAME_MAX, `${id} ${no}: 名札は${NAME_MAX}文字まで`);
  }
  assert.equal(new Set(Object.values(names)).size, sq.length, `${id}: 名札の重複`);
  const a = nat[id].a, target = a >= 50 ? 140 + 0.4 * (a - 50) : 140 - 0.6 * (50 - a), got = strengthOf(sq, true);
  assert.ok(Math.abs(got - target) <= 0.5, `${id}: 先発11の squadStrength ${got} が目標 ${target} から 0.5 超ずれる`);
  if (Math.abs(got - target) > 0.1) off.push(`${nat[id].name} ${got} (目標 ${target})`);
}
// 変換: 元の資料がある間だけ。公開前に docs/research/B23_対戦国/ を消したあとは、データだけの検査になる。
let note = '';
if (existsSync(new URL('../../docs/research/B23_対戦国/B23_対戦国能力_検算.csv', import.meta.url))) {
  const a = build(), b = build();
  assert.deepEqual(a.errors, [], `変換が止まる:\n${a.errors.join('\n')}`);
  assert.equal(a.squadJs, b.squadJs); assert.equal(a.namesJs, b.namesJs); // 決定的
  assert.equal(Object.keys(a.report.counts).length, ids.length);
  const enc = (s) => `data:text/javascript;base64,${Buffer.from(s).toString('base64')}`;
  assert.deepEqual((await import(enc(a.squadJs))).NATION_SQUADS, NATION_SQUADS, 'data/nationSquads.js が古い（node sim/tools/nationAbility.mjs）');
  assert.deepEqual((await import(enc(a.namesJs))).NATION_SQUAD_NAMES, NATION_SQUAD_NAMES, 'data/nationSquadNames.js が古い');
  // CSV の「検算」（出来上がり＝先発11の平均）とのずれ。ずれは落とさず一覧にする（先発の選び方・適性の扱いの違い）。
  const rows = readFileSync(new URL('../../docs/research/B23_対戦国/B23_対戦国能力_検算.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
  const idOf = Object.fromEntries(NATIONS.map((n) => [n.name, n.id])), gaps = [];
  for (const r of rows) { const id = idOf[r[1]]; if (!id) continue; const d = strengthOf(NATION_SQUADS[id], false) - Number(r[4]) * 10; if (Math.abs(d) > 0.1) gaps.push(`${r[1]} ${d.toFixed(2)}`); }
  note = `・検算CSVとのずれ(>0.1) ${gaps.length}か国${gaps.length ? `: ${gaps.join('、')}` : ''}`;
}
console.log(`OK 対戦国の能力値: ${ids.length}か国×26人・GK3人以上・先発11・背番号重複なし・名札${NAME_MAX}文字以内・先発11の squadStrength が目標±0.5以内（0.1超は ${off.length}か国${off.length ? `: ${off.join('、')}` : ''}）・変換が決定的${note}`);

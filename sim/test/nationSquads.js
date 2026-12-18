// B23 対戦国の実在メンバー 段1: 変換の決定性とデータの形（設計 docs/design/B23_対戦国の実在メンバー.md）。
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { NATIONS } from '../../data/nations.js';
import { NATION_SQUADS } from '../../data/nationSquads.js';
import { NATION_SQUAD_NAMES, REAL_NAMES } from '../../data/nationSquadNames.js';
import { POSITIONS } from '../players.js';
import { build, NAME_MAX, SQUAD_SIZE } from '../tools/nationSquads.mjs';

const ids = Object.keys(NATION_SQUADS), nationIds = new Set(NATIONS.map((n) => n.id));
assert.equal(typeof REAL_NAMES, 'boolean');
assert.ok(ids.length >= 43);
assert.deepEqual(Object.keys(NATION_SQUAD_NAMES), ids, '名前の表と人の表で国が同じ');
for (const id of ids) {
  assert.ok(nationIds.has(id) && id !== 'jpn', `${id}: data/nations.js に無い`);
  const sq = NATION_SQUADS[id], names = NATION_SQUAD_NAMES[id], nos = sq.map((v) => v[0]);
  assert.equal(sq.length, SQUAD_SIZE, `${id}: ${SQUAD_SIZE}人`);
  assert.equal(new Set(nos).size, nos.length, `${id}: 背番号の重複`);
  assert.ok(sq.filter((v) => v[1] === 'GK').length >= 3, `${id}: GK 3人以上`);
  assert.deepEqual(Object.keys(names).map(Number).sort((a, b) => a - b), [...nos].sort((a, b) => a - b), `${id}: 名札と背番号が同じ`);
  for (const [no, main, alt, h, foot, age, d] of sq) {
    assert.ok(POSITIONS.includes(main) && Array.isArray(alt) && alt.every((p) => POSITIONS.includes(p) && p !== main), `${id} ${no}: ポジション`);
    assert.ok(h === 0 || (h >= 150 && h <= 210), `${id} ${no}: 身長`);
    assert.ok(['', 'right', 'left', 'both'].includes(foot) && age >= 15 && age <= 45 && Number.isInteger(d) && d >= -15 && d <= 12, `${id} ${no}: 値の範囲`);
    assert.ok([...names[no]].length >= 1 && [...names[no]].length <= NAME_MAX, `${id} ${no}: 名札は${NAME_MAX}文字まで`);
  }
  assert.equal(new Set(Object.values(names)).size, sq.length, `${id}: 名札の重複`); // 同姓は上書き表で直す
  for (const p of POSITIONS) assert.ok(sq.some((v) => v[1] === p || v[2].includes(p)), `${id}: ${p} の適性15以上が0人（適性の穴）`);
}
// 変換: 元の資料（docs/research/B23_対戦国/）がある間だけ。公開前に消したあとは、データだけの検査になる。
if (existsSync(new URL('../../docs/research/B23_対戦国/clubs.csv', import.meta.url))) {
  const a = build(), b = build();
  assert.deepEqual(a.errors, [], `変換が止まる:\n${a.errors.join('\n')}`);
  assert.equal(a.squadJs, b.squadJs); assert.equal(a.namesJs, b.namesJs); // 決定的
  assert.deepEqual(Object.keys(a.report.counts).length, ids.length);
  assert.equal(a.report.holes.length, 0);
  const { NATION_SQUADS: cur } = await import(`data:text/javascript;base64,${Buffer.from(a.squadJs).toString('base64')}`);
  assert.deepEqual(cur, NATION_SQUADS, 'data/nationSquads.js が古い（node sim/tools/nationSquads.mjs）');
  const { NATION_SQUAD_NAMES: curN } = await import(`data:text/javascript;base64,${Buffer.from(a.namesJs).toString('base64')}`);
  assert.deepEqual(curN, NATION_SQUAD_NAMES, 'data/nationSquadNames.js が古い');
}
console.log(`OK 対戦国の実在メンバー: ${ids.length}か国×${SQUAD_SIZE}人・GK3人以上・背番号重複なし・名札${NAME_MAX}文字以内・適性の穴なし・変換が決定的`);

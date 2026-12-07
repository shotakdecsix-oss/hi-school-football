// B65 テスト用の近道（?debug=nt）: 判定・別の保存枠・能力・窓/オフへの移動・招集の強制。状態を直接作り、特定のシードの結果に頼らない。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSuccess, setTraining, prepareMatch } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { NT, NT_TEAMS } from '../success/consts.js';
import { ntMin } from '../success/ntCall.js';
import { ntWeek } from '../success/nt.js';
import { ntCupActive, prepareNtCupMatch } from '../success/ntCup.js';
import { overall } from '../success/player.js';
import { DB_NAME, DEBUG_DB_NAME } from '../success/store.js';
import { isDebugNt, debugSetAbility, debugToWindow, debugToOffseason, debugForceWindow, debugForceCup, debugCupIds } from '../success/debugNt.js';

const ok = (s) => assert.deepEqual(checkSuccess(s), []);
const base = joinClub(newSuccess(7), newSuccess(7).offers[0].id), before = JSON.stringify(base);

// ?debug=nt のときだけ。画面のパネル・別の保存枠はこの判定の中だけ
assert.ok(isDebugNt('?debug=nt'));
for (const q of ['', '?debug=1', '?debug=', '?nt=1']) assert.ok(!isDebugNt(q), q);
assert.notEqual(DB_NAME, DEBUG_DB_NAME);
const app = readFileSync(new URL('../../ui/successApp.js', import.meta.url), 'utf8');
assert.ok(app.includes('DEBUG ? DEBUG_DB_NAME : DB_NAME') && app.includes('const debug = DEBUG ? {') && app.includes('${debug && ['));
assert.equal(app.split('<${DebugNt}').length, 2);

for (const team of Object.keys(NT_TEAMS)) {
  const s = debugSetAbility(base, team);
  assert.ok(overall(s.hero) >= ntMin(team)); ok(s);
}
const w = debugToWindow(base);
assert.equal(w.round, NT.windows[0]); ok(w);
assert.equal(debugToWindow(w).round, NT.windows[1]);
for (const team of Object.keys(NT_TEAMS)) {
  const f = debugForceWindow(base, team), s = setTraining(f.state, f.plan);
  assert.equal(ntWeek(s).team, team); ok(s);
  assert.equal(prepareMatch(s, { nt: true, game: 0 }).nt.team, team);
}
let off = debugToOffseason(base);
const seen = new Set();
for (let i = 0; i < 4; i++) {
  assert.equal(off.phase, 'offseason'); ok(off);
  for (const id of debugCupIds(off)) {
    seen.add(id);
    const s = debugForceCup(off, id);
    assert.equal(ntCupActive(s).cup.id, id); ok(s);
    assert.equal(prepareNtCupMatch(s).ntCup.id, id);
  }
  if (i < 3) off = debugToOffseason(off);
}
assert.deepEqual([...seen].sort(), ['ac', 'u20wc', 'u23ac', 'wc']);
// 元の状態は変えない
assert.equal(JSON.stringify(base), before);
console.log('successDebugNt: ok');

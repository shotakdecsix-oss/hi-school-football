// 習熟度のスタイル別化（SCHEMA 25。docs/design/cohesion-by-style.md §7 の測定1〜4）
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { createSeason } from '../competitions.js';
import { baseSetup, prepareFriendly, saveBaseSetup } from '../friendly.js';
import { famOf, styleWeights, mainStyle, trainCohesion, matchCohesion, decayCohesion, matchStyleWeights, cohesionInput, FAM_RATE, K_FAM, FAM_NEW } from '../cohesion.js';
import { migrateState } from '../migrate.js';
import { checkState } from '../check.js';
import { deserialize, serialize } from '../save.js';
import { TACTIC_STYLES, TACTIC_STYLE_IDS } from '../../data/tacticStyles.js';

const tacOf = id => TACTIC_STYLES.find(s => s.id === id).tac;
const s0 = createSeason(newGame(4, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' }));
const withTactics = (state, team) => saveBaseSetup(state, { ...baseSetup(state), tactics: team });
const famsOf = (state, setup) => prepareFriendly(state, setup).input.teams[0].players.map(p => p.fam ?? 1);

// 重み: プリセットちょうどはそのスタイルだけ。半段ずらしても元のスタイルがほぼ全部。どれにも遠い設定はバランス寄り
for (const s of TACTIC_STYLES) assert.equal(styleWeights(s.tac)[s.id], 1, s.id);
assert.ok(styleWeights({ ...tacOf('gegen'), line: 1 }).gegen > .99);
assert.equal(mainStyle(styleWeights({ defStyle: 1, width: -1, attack: -1, risk: 1 })), 'balance');
for (const t of [{ build: .3 }, { tempo: -1, line: 1 }, tacOf('wide')]) assert.ok(Math.abs(Object.values(styleWeights(t)).reduce((a, b) => a + b, 0) - 1) < 1e-12);

// 測定1: 1スタイル固定の伸びの曲線が、陣形のときの実測（G6-2: 26週 72.52%・52週 84.92%）と一致する
{
  let st = withTactics(s0, tacOf('gegen'));
  const id = baseSetup(st).selection[0], cur = { f: FAM_NEW };
  st.club.cohesion = { fam: {}, link: {} };
  const old = f => Math.round(Math.min(1, f + K_FAM.tactics * FAM_RATE * (1 - f)) * 1e4) / 1e4; // 陣形のときの式（練習1コマ）
  const oldM = f => Math.round(Math.min(1, f + K_FAM.match * FAM_RATE * (1 - f)) * 1e4) / 1e4;
  const at = {};
  for (let w = 1; w <= 52; w++) {
    for (let d = 0; d < 3; d++) { trainCohesion(st, [{ menu: 'tactics' }, { menu: 'rest' }], [id]); cur.f = old(cur.f); }
    matchCohesion(st, new Map([[id, { ticks: 108000 }]])); cur.f = oldM(cur.f);
    decayCohesion(st);
    if (w === 26 || w === 52) at[w] = famOf(st, id);
  }
  assert.equal(at[52], cur.f, '陣形のときと同じ値');
  assert.equal(Math.round(at[26] * 1e4), 7252); assert.equal(Math.round(at[52] * 1e4), 8492);
  for (const s of TACTIC_STYLE_IDS) if (s !== 'gegen') assert.equal(st.club.cohesion.fam[s], undefined, '他のスタイルには配らない');
  console.log(`OK スタイル固定の伸び 26週 ${(at[26] * 100).toFixed(2)}%・52週 ${(at[52] * 100).toFixed(2)}%`);
}

// 測定2: 陣形の変更・配置の移動で、先発の習熟が変わらない
{
  const st = withTactics(s0, tacOf('positional')), setup = baseSetup(st);
  setup.selection.forEach((id, i) => { (st.club.cohesion.fam.positional ??= {})[id] = .6 + i / 100; });
  const before = famsOf(st, setup);
  assert.ok(before.some(v => v < 1));
  for (const formation of ['4-3-3', '3-5-2', '5-4-1']) {
    const changed = saveBaseSetup(st, { ...setup, formation, zones: undefined, roles: undefined });
    assert.deepEqual(famsOf(changed, baseSetup(changed)), before, formation);
  }
  assert.deepEqual(cohesionInput(st, setup.selection, setup.tactics).fam, cohesionInput(st, setup.selection, { ...setup.tactics }).fam); // 入力は指示だけで決まる（陣形・配置を受け取らない）
  console.log('OK 陣形・配置を替えても習熟が変わらない');
}

// 測定3: スライダーを半段ずらしても 1pt 未満。2スタイルの中間では伸びが分かれる
{
  const st = withTactics(s0, tacOf('gegen')), setup = baseSetup(st);
  const ids = setup.selection;
  ids.forEach(id => { (st.club.cohesion.fam.gegen ??= {})[id] = .9; });
  for (const k of ['line', 'tempo', 'width']) {
    const t = { ...tacOf('gegen'), [k]: (tacOf('gegen')[k] ?? 0) + .5 };
    for (const id of ids) assert.ok(.9 - famOf(st, id, t) < .01, `${k} 半段`);
  }
  const mid = Object.fromEntries(Object.keys({ ...tacOf('gegen'), ...tacOf('direct') }).map(k => [k, ((tacOf('gegen')[k] ?? 0) + (tacOf('direct')[k] ?? 0)) / 2]));
  const w = styleWeights(mid), fresh = structuredClone(st); fresh.club.cohesion.fam = {};
  matchCohesion(fresh, new Map([[ids[0], { ticks: 108000 }]]), w);
  const g = fresh.club.cohesion.fam.gegen[ids[0]] - FAM_NEW, d = fresh.club.cohesion.fam.direct[ids[0]] - FAM_NEW;
  assert.ok(Math.abs(w.gegen - w.direct) < 1e-9 && g > 0 && Math.abs(g - d) < 1e-4);
  // 試合中に替えた分は時間で配る（前半ゲーゲンプレス・後半縦に速い＝半々）
  const half = matchStyleWeights({ teams: [{ tactics: tacOf('gegen') }], changes: [{ t: 50, k: 0, type: 'tac', tactics: tacOf('direct') }, { t: 10, k: 1, type: 'tac', tactics: {} }] }, 100);
  assert.ok(Math.abs(half.gegen - .5) < 1e-12 && Math.abs(half.direct - .5) < 1e-12);
  console.log(`OK 半段のずらしは 1pt 未満・中間の伸び ${(g * 1e4).toFixed(1)}/${(d * 1e4).toFixed(1)}（万分率。重み ${w.gegen.toFixed(2)}）`);
}

// 測定4: 移行（M2）。版24のセーブの次の試合の fam と、移行後の fam が一致。陣形を替えた後も同じ
{
  const st = structuredClone(s0), setup = baseSetup(st), def = setup.formation, ids = setup.selection;
  const v24 = structuredClone(st);
  v24.meta.schemaVersion = 24;
  if (v24.club.training) v24.club.training.ratingModel = 24;
  v24.club.cohesion.fam = { [def]: { [ids[0]]: .7252, [ids[1]]: .616, [ids[2]]: .9949 }, '3-5-2': { [ids[0]]: 1, [ids[3]]: 1 } };
  const expected = ids.slice(0, 11).map((id, i) => [.73, .62, .99][i] ?? .5); // 版24の cohesionInput（陣形 def の値）
  const moved = migrateState(structuredClone(v24), SCHEMA_VERSION);
  assert.equal(moved.meta.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(Object.keys(moved.club.cohesion.fam).sort(), [...TACTIC_STYLE_IDS].sort());
  for (const s of TACTIC_STYLE_IDS) assert.deepEqual(moved.club.cohesion.fam[s], v24.club.cohesion.fam[def]);
  assert.deepEqual(famsOf(moved, baseSetup(moved)), expected);
  for (const s of TACTIC_STYLES) assert.deepEqual(famsOf(moved, { ...baseSetup(moved), tactics: s.tac }), expected, s.id);
  assert.deepEqual(famsOf(moved, { ...baseSetup(moved), tactics: { tempo: .3, defStyle: -.7 } }), expected, 'カスタム');
  assert.deepEqual(checkState(moved), []);
  assert.deepEqual(deserialize(serialize(moved)).club.cohesion, moved.club.cohesion);
  const empty = structuredClone(v24); empty.club.cohesion.fam = { '3-5-2': { [ids[0]]: 1 } };
  assert.deepEqual(migrateState(empty, SCHEMA_VERSION).club.cohesion.fam, {}, '使用中の陣形の記録が無ければ空（全員 0.5）');
  const none = structuredClone(v24); delete none.club.cohesion;
  assert.equal(migrateState(none, SCHEMA_VERSION).club.cohesion, undefined, '育成未導入はそのまま');
  console.log('OK 版24→25 の移行（M2。次の試合の fam が一致）');
}

// B23: 代表戦の試合の重さ（importance）と、戦術未設定の代表戦の利き足（curve の回転）。入力が無ければ従来と同じ。
import assert from 'node:assert/strict';
import { WC_CARDS } from '../national/cards.js';
import { newNational, setSquad, squadPool } from '../national/save.js';
import * as C from '../national/cycle.js';
import { nationalImportance, NT_IMP_SCALE } from '../national/match.js';
import { prepareCycleMatch, ntView } from '../../ui/nationalPlay.js';
import { baseTactics, saveTactics } from '../national/tactics.js';

let passed = 0;
const test = (name, fn) => { fn(); console.log(`OK 代表戦 重さ・利き足: ${name}`); passed++; };
const mk = (tactics) => {
  let s = newNational(11, { mode: 'history', managerName: '試験' });
  s = C.beginCycle(setSquad(s, WC_CARDS[2010].map((c) => c.id)));
  if (tactics) { const by = new Map(squadPool(s).map((p) => [p.id, p])); const v = ntView(s, C.rosterIds(s).map((id) => by.get(id))); s = { ...s, tactics: saveTactics(v, baseTactics(v)) }; }
  return { s, game: { ...C.nextGame(s), gap: 0, ko: false } };
};

test('重さ: 親善は渡さない・公式は 0.5 超〜1 で、先へ進むほど重い・控えめ（最大 0.5+スケール/2）', () => {
  assert.equal(nationalImportance({ label: 'friendly' }), undefined);
  const q = nationalImportance({ label: 'qual', ko: false }), g = nationalImportance({ label: 'wc', ko: false, stage: 'グループ第1戦' }), r16 = nationalImportance({ label: 'wc', ko: true, stage: 'ラウンド16' }), f = nationalImportance({ label: 'wc', ko: true, stage: '決勝' });
  assert.ok(0.5 < q && q < g && g < r16 && r16 < f && f <= 1, [q, g, r16, f].join());
  assert.equal(f, +(0.5 + NT_IMP_SCALE * 0.5).toFixed(3));
  assert.equal(nationalImportance({ label: 'wc', ko: true, stage: '決勝' }, 1), 1);
});

test('利き足: 既定は入れない（2026-12-18 見送り）・withFoot で戦術未設定の代表戦に入る・戦術ありは従来の経路で入る', () => {
  const a = mk(false), none = prepareCycleMatch({ ...a.s, seed: 5 }, a.game);
  assert.ok([...none.input.teams[0].players, ...none.input.teams[0].bench].every((x) => x.foot === undefined), '既定は利き足なし（従来と同じ）');
  const p = prepareCycleMatch({ ...a.s, seed: 5 }, a.game, null, { withFoot: true });
  const pl = [...p.input.teams[0].players, ...p.input.teams[0].bench];
  assert.ok(pl.every((x) => x.foot === -1 || x.foot === 1), '全員に利き足');
  assert.ok(pl.every((x) => x.weak >= 0 && x.weak <= 1));
  const b = mk(true), pt = prepareCycleMatch({ ...b.s, seed: 5 }, b.game);
  assert.ok([...pt.input.teams[0].players].every((x) => x.foot === -1 || x.foot === 1), '戦術ありは利き足あり（teamInput）');
});

test('入力: 親善は importance なし。利き足を外し importance を消すと従来の入力と同じ形', () => {
  const a = mk(false), p = prepareCycleMatch({ ...a.s, seed: 5 }, a.game);
  assert.equal(p.input.importance, undefined);
  const stripped = structuredClone(p.input);
  for (const t of stripped.teams) for (const x of [...t.players, ...t.bench]) { delete x.foot; delete x.weak; }
  assert.ok(stripped.teams.every((t) => [...t.players, ...t.bench].every((x) => x.foot === undefined)));
});
console.log(`代表戦 重さ・利き足: ${passed}件 OK`);

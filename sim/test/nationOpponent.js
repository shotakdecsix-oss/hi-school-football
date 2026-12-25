import assert from 'node:assert/strict';
import { NATION_SQUADS } from '../../data/nationSquads.js';
import { createTeammates } from '../success/club.js';
import { nationOpponent, nationTarget } from '../national/opponent.js';
import { squadStrength } from '../national/roster.js';
import { prepareSuccessNtMatch } from '../success/ntMatch.js';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { RULES } from '../../data/rules.js';
import { newNational, setSquad } from '../national/save.js';
import { WC_CARDS } from '../national/cards.js';
import * as C from '../national/cycle.js';
import { prepareCycleMatch } from '../../ui/nationalPlay.js';
import { NATIONS } from '../../data/nations.js';

const gen = createTeammates(1, 'x代表', 130, null, { season: 1, day: 0 });
for (const [id, rows] of Object.entries(NATION_SQUADS)) {
  const a = nationOpponent(1, 1, id, gen);
  assert.equal(a.length, rows.length);
  assert.equal(new Set(a.map((p) => p.id)).size, rows.length);
  rows.forEach((r, i) => assert.deepEqual(a[i].play.ab, r[3]));
}
assert.equal(nationOpponent(1, 1, 'ita', gen), null);
// サクセス代表戦: 実データと14.0の物差しは A代表だけ。U-20・U-23 は従来の生成
const start = newSuccess(11), state = joinClub(start, start.offers[0].id);
const made = (team, opponentId) => {
  const p = prepareSuccessNtMatch(state, { team, hero: state.hero, start: false, day: 0, opponentId, opponentName: 'x', gap: 0, matchSeed: 1, rules: RULES.league, weather: undefined });
  return { own: p.rosters[0].filter((q) => q.id !== 'hero'), foe: p.rosters[1] };
};
const data = new Set(NATION_SQUADS.esp.map((r) => String(r[3])));
assert.ok(made('a', 'esp').foe.every((q) => data.has(String(q.play.ab))), 'A代表の相手は実データ');
for (const team of ['u20', 'u23']) assert.ok(made(team, 'esp').foe.every((q) => !data.has(String(q.play.ab))), `${team} の相手は実データを使わない`);
assert.equal(nationTarget(50), 140); assert.equal(nationTarget(40), 134); assert.equal(nationTarget(75), 150);
const near = (players, v) => Math.abs(squadStrength(players) - v) <= 2;
assert.ok(near(made('a', 'esp').own, 140), 'A代表の日本は14.0相当: ' + squadStrength(made('a', 'esp').own));
assert.ok(near(made('a', 'ita').foe, nationTarget(NATIONS.find((n) => n.id === 'ita').a)), 'A代表でデータの無い国も同じ目標');
// 代表モード: データの無い国も同じ目標
const empty = newNational(11, { mode: 'history', managerName: '試験' });
const cyc = C.beginCycle(setSquad(empty, WC_CARDS[2026].map((c) => c.id).slice(0, 23)));
const ita = NATIONS.find((n) => n.id === 'ita');
const foe = prepareCycleMatch(cyc, { ...C.nextGame(cyc), opp: 'ita', name: ita.name }).rosters[1];
assert.ok(near(foe, nationTarget(ita.a)), '代表モードでデータの無い国も同じ目標: ' + squadStrength(foe));
console.log('OK 対戦国の実在メンバー: 全国の能力が相手に使われる');

// 簡易の結果も同じ物差し。進行中の大会で次の試合が無くなったセーブは、読み込み時に締める
const { nationStrength } = await import('../national/call.js');
const byNation = (id) => NATIONS.find((n) => n.id === id);
assert.equal(nationStrength(byNation('jpn'), 'a'), 140); assert.equal(nationStrength(byNation('esp'), 'a'), nationTarget(byNation('esp').a));
assert.ok(nationStrength(byNation('esp'), 'u23') < 135, 'U-23 は従来どおり');
let st = cyc;
while (st.phase !== 'cup') st = C.simStep(st, 150);
assert.equal(C.repairState(st), st, '次の試合がある大会はそのまま');
const lost = structuredClone(st); lost.run = { ...lost.run, cup: Array.from({ length: 4 }, () => ({ score: [0, 3], pk: null })) };
const fixed = C.repairState(lost);
assert.equal(fixed.cycle.step, lost.cycle.step + 1); assert.deepEqual(fixed.run.cup, []);
console.log('OK 簡易の結果の物差し・大会の締め直し');

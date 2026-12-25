// 戦力比較バー（占有率）: 共通の割合の式・代表ホームの割合。表示のみ。高校の割合は変更前の式と同じ
import assert from 'node:assert/strict';
import { newNational, setSquad, squadPool } from '../national/save.js';
import * as C from '../national/cycle.js';
import { autoCall } from '../national/squad.js';
import { baseTactics, saveTactics } from '../national/tactics.js';
import { withShirtNumbers } from '../national/shirt.js';
import { roleAbilityAverage } from '../players.js';
import { nationTarget } from '../national/call.js';
import { NATIONS } from '../../data/nations.js';
import { ownXiStrength, foeRatio, ntView } from '../../ui/nationalPlay.js';
import { shareRatio } from '../../ui/strengthRatio.js';

// 高校（base=0・clamp なし）は変更前の式 100×自/(自+相手)（0 以下は 50）
for (const [a, b] of [[10, 10], [14.2, 9.1], [3, 17], [0, 0], [12, 0]]) assert.equal(shareRatio(a, b), a + b > 0 ? 100 * a / (a + b) : 50);
assert.equal(shareRatio(120, 120, { base: 100, clamp: [10, 90] }), 50, '同じ強さは 50:50');
assert.equal(shareRatio(90, 95, { base: 100 }), 50, '(強さ−base) の下限は 1');
assert.equal(shareRatio(500, 100, { base: 100, clamp: [10, 90] }), 90);
assert.equal(shareRatio(100, 500, { base: 100, clamp: [10, 90] }), 10);

const s0 = newNational(11, { mode: 'history', managerName: '試験' });
const ids = autoCall(s0.pool, 'friendly', { seed: s0.seed, key: '1:0' });
const s = C.beginCycle(setSquad(s0, ids));
const can = { opp: 'can' }, bel = { opp: 'bel' };
const strong = foeRatio(s, can);
assert.ok(strong.ratio > 50 && foeRatio(s, bel).ratio < 50, '歴代最強はカナダ戦で日本が長く、ベルギー戦では相手が長い');
// 弱い先発（同じポジションで最弱の控えと入れ替え）
const byId = new Map(squadPool(s).map((p) => [p.id, p])), ov = (id) => roleAbilityAverage(byId.get(id).play.ab, byId.get(id).play.mainPosition);
const own = withShirtNumbers(C.seriesPlayers(s, ids.map((i) => byId.get(i)))), view = ntView(s, own), setup = baseTactics(view), sel = [...setup.selection];
for (let i = 0; i < 11; i++) { let w = i; for (let j = 11; j < sel.length; j++) if (byId.get(sel[j]).play.mainPosition === byId.get(sel[i]).play.mainPosition && ov(sel[j]) < ov(sel[w])) w = j; [sel[i], sel[w]] = [sel[w], sel[i]]; }
const weak = { ...s, tactics: saveTactics(view, { ...setup, selection: sel }) };
assert.ok(ownXiStrength(weak) < ownXiStrength(s));
assert.ok(foeRatio(weak, bel).ratio < foeRatio(s, bel).ratio, '弱い先発は日本の割合が下がる');
const strongFoe = { opp: 'esp' };
assert.ok(foeRatio(weak, strongFoe).ratio < 50, '弱い先発×強い相手は相手が長い');
assert.equal(foeRatio(s, can).foe, nationTarget(NATIONS.find((n) => n.id === 'can').a), '相手は試合で作る相手と同じ目標');
const empty = { ...s, calls: { ...s.calls, [C.callKey(s)]: [] }, squad: [] };
assert.doesNotThrow(() => foeRatio(empty, can), '先発が空でも落ちない');
console.log('OK 戦力比較バー（占有率）');

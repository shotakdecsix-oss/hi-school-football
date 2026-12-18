// 代表ホームの「相手の強さ」帯（案A）: 日本の先発が強いと日本側（左）、弱いと相手側（右）に伸びる。空でも落ちない。表示のみ
import assert from 'node:assert/strict';
import { newNational, setSquad, squadPool } from '../national/save.js';
import * as C from '../national/cycle.js';
import { autoCall } from '../national/squad.js';
import { baseTactics, saveTactics } from '../national/tactics.js';
import { withShirtNumbers } from '../national/shirt.js';
import { roleAbilityAverage } from '../players.js';
import { ownXiStrength, foeBand, ntView } from '../../ui/nationalPlay.js';

const s0 = newNational(11, { mode: 'history', managerName: '試験' });
const ids = autoCall(s0.pool, 'friendly', { seed: s0.seed, key: '1:0' });
const s = C.beginCycle(setSquad(s0, ids)), g = C.nextGame(s);
const strong = foeBand(s, { gap: -0.7 });
assert.ok(strong.diff < -10 && strong.left < 20 && strong.left + strong.width === 50, '歴代最強×カナダ級は日本側に大きく伸びる');
const byId = new Map(squadPool(s).map((p) => [p.id, p])), ov = (id) => roleAbilityAverage(byId.get(id).play.ab, byId.get(id).play.mainPosition);
const own = withShirtNumbers(C.seriesPlayers(s, ids.map((i) => byId.get(i)))), view = ntView(s, own), setup = baseTactics(view), sel = [...setup.selection];
for (let i = 0; i < 11; i++) { let w = i; for (let j = 11; j < sel.length; j++) if (byId.get(sel[j]).play.mainPosition === byId.get(sel[i]).play.mainPosition && ov(sel[j]) < ov(sel[w])) w = j; [sel[i], sel[w]] = [sel[w], sel[i]]; }
const weak = { ...s, tactics: saveTactics(view, { ...setup, selection: sel }) };
assert.ok(ownXiStrength(weak) < ownXiStrength(s), '弱い先発は強さが下がる');
assert.ok(foeBand(weak, g).diff > foeBand(s, g).diff);
const hard = foeBand({ ...s, tactics: undefined }, { gap: 8 }), hardW = foeBand(weak, { gap: 12 });
assert.ok(hard.diff > strong.diff && hardW.diff > 0 && hardW.left === 50, '弱い先発×強い相手は右（相手側）に伸びる');
const empty = { ...s, calls: { ...s.calls, [C.callKey(s)]: [] }, squad: [] };
assert.doesNotThrow(() => foeBand(empty, g), '先発が空でも落ちない');
console.log('OK 代表ホーム帯（案A）');

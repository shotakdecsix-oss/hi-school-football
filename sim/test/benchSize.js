// 控えの人数（高校9・日本代表15・プロ9。SHO 2026-12-14）: 版を上げる前の控え7人のセーブが読めて、続きの試合ができる。延長の交代+1
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { baseSetup, saveBaseSetup, prepareFriendly, completeFriendly } from '../friendly.js';
import { checkState } from '../check.js';
import { matchAvailable } from '../injuries.js';
import { pack, unpack } from '../save.js';
import { MatchSession } from '../matchSession.js';
import { newPro, advanceWeek, setupProblem } from '../pro/state.js';
import { prepareMatch, runMatch } from '../pro/match.js';
import * as proSave from '../pro/save.js';
import { newNational, pack as ntPack, unpack as ntUnpack, setSquad, squadPool } from '../national/save.js';
import * as C from '../national/cycle.js';
import { prepareCycleMatch, ntView } from '../../ui/nationalPlay.js';
import { baseTactics, saveTactics } from '../national/tactics.js';
import { createMatch, run } from '../../engine/match.js';
import { sampleInput } from '../../engine/sample.js';
import { EV, TICK_HZ } from '../../engine/consts.js';

// 高校: 控え7人の版31のセーブ（試合記録も控え7人）
const fresh = newGame(20261214), cur = baseSetup(fresh);
assert.equal(cur.selection.length, 20);
const seven = cur.selection.slice(0, 18), prepared = prepareFriendly(fresh, { ...cur, selection: seven });
const first = new MatchSession(prepared.input); first.advance(Infinity);
const played = completeFriendly(fresh, prepared, first.result());
played.club.lineup = { tactic: played.club.lineup.tactic, starters: Object.fromEntries(seven.slice(0, 11).map((p, i) => [i, p])), subs: seven.slice(11) };
const data = pack(played); data.schemaVersion = data.meta.schemaVersion = 31;
const loaded = unpack(data);
assert.equal(loaded.meta.schemaVersion, SCHEMA_VERSION);
assert.deepEqual(checkState(loaded), []);
const healthy = (p) => matchAvailable(p, loaded.clock.day), next = baseSetup(loaded, healthy);
assert.equal(next.selection.length, 20); assert.equal(seven.filter((id) => healthy(loaded.persons[id]) && !next.selection.includes(id)).length, 0);
assert.deepEqual(baseSetup(loaded).selection.slice(0, 18), seven);
const second = prepareFriendly(loaded, next);
assert.equal(second.input.teams[0].bench.length, 9); assert.equal(second.input.teams[1].bench.length, 9);
const session = new MatchSession(second.input); session.substitute(9, 8); session.advance(Infinity);
const done = completeFriendly(loaded, second, session.result());
assert.deepEqual(checkState(unpack(pack(done))), []);
assert.deepEqual(checkState(saveBaseSetup(loaded, next)), []);

// プロ: 版1（控え7人）
const pro = newPro(7, { clubName: '試験FC' });
assert.equal(pro.setup.bench.length, 9);
const oldPro = structuredClone(pro); oldPro.version = 1; oldPro.setup.bench = oldPro.setup.bench.slice(0, 7);
const up = proSave.unpack(oldPro);
assert.equal(up.setup.bench.length, 9); assert.deepEqual(up.setup.bench.slice(0, 7), oldPro.setup.bench);
assert.equal(setupProblem(up), null);
const pm = prepareMatch(up);
assert.equal(pm.input.teams[0].bench.length, 9); assert.equal(pm.input.teams[1].bench.length, 9);
assert.equal(proSave.unpack(proSave.pack(advanceWeek(up, runMatch(pm)))).round, 1);

// 日本代表: 控え7人で保存したベース戦術
const nt = newNational(11, { mode: 'history', managerName: '試験' });
const seen = new Set(); let gk = 0;
const squad = squadPool(nt).filter((p) => {
  const k = p.name.join(''), isGk = p.play.mainPosition === 'GK';
  if (seen.size >= 26 || seen.has(k) || isGk && gk >= 3) return false;
  seen.add(k); gk += isGk; return true;
}).map((p) => p.id);
const camp = C.beginCycle(setSquad(nt, squad));
const by = new Map(squadPool(camp).map((p) => [p.id, p])), view = ntView(camp, C.rosterIds(camp).map((id) => by.get(id)));
const want = 11 + Math.min(15, C.rosterIds(camp).length - 11), auto = baseTactics(view);
assert.equal(auto.selection.length, want);
const tactics = saveTactics(view, auto);
tactics.lineup.subs = tactics.lineup.subs.slice(0, 7);
const ntState = ntUnpack(ntPack({ ...camp, tactics })), nm = prepareCycleMatch(ntState);
assert.equal(nm.input.teams[0].bench.length, want - 11); assert.equal(nm.input.teams[1].bench.length, 14); // 相手国の名簿は25人（先発以外の全員）
assert.deepEqual(nm.input.teams[0].bench.slice(0, 7).map((p) => p.id), tactics.lineup.subs);
run(createMatch(nm.input));

// 延長は交代+1人（全モードが同じ engine の処理を使う）
const extra = sampleInput(5);
extra.rules = { half: 1, et: 1, pk: true, ko: true, subs: 5, subTimes: 3, stoppage: false };
const sub = (t, n) => ({ t, k: 0, type: 'sub', slot: n + 1, bench: n });
let draw = null;
for (let seed = 1; seed < 60 && !draw; seed++) {
  const m = createMatch({ ...extra, seed, changes: [0, 1, 2, 3, 4, 5].map((n) => sub(0, n)).concat([sub(2 * 60 * TICK_HZ + 100, 6), sub(2 * 60 * TICK_HZ + 100, 7)]) });
  run(m);
  if (m.log.some((e) => e[1] === EV.SUB && e[0] >= 2 * 60 * TICK_HZ)) draw = m;
}
assert.ok(draw, '延長になる試合が見つからない');
const oks = draw.log.filter((e) => e[1] === EV.SUB && e[2] === 0).map((e) => e[5]);
assert.equal(oks.reduce((a, b) => a + b, 0), 6, `延長込みの交代は6人（${oks}）`);
console.log('OK benchSize: 旧セーブ（控え7人）の高校・プロ・日本代表と、延長の交代+1');

// G6: 試合中の入れ替え（B10）と10人配置の役割選択（No.22）。状態を直接作って試験する（特定のシードで退場・負傷が起きることに頼らない）。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { baseSetup, prepareFriendly, replayInput, validMatchInput, validMatchSummary, matchRecord, currentRoles, abilityAtRole, aptitudeAtRole } from '../friendly.js';
import { MatchSession, EVENT, participants, commentary } from '../matchSession.js';
import { substitutionReadout } from '../matchReadout.js';
import { matchPlayerStats } from '../training.js';
import { sentOffSlots } from '../matchClock.js';
import { tenZonesTab } from '../../engine/zones.js';
import { ZONES } from '../../data/zones.js';
import { roleOptions, STD_ROLES } from '../../data/roles.js';
import { NAB } from '../../engine/abil.js';
import { seedWhere } from './seedSearch.js';

const state = newGame(842), base = prepareFriendly(state, baseSetup(state));
const input0 = () => structuredClone(base.input);
const MIN = 1200;
// 入れ替えを1組予約して実行まで進める。実行できなかったら（その時刻に倒れている等）別の組で試す（種に頼らない）
function runSwap(game, pairs) {
  for (const [a, b] of pairs) {
    const v = game.swap(a, b);
    assert.ok(v.pendingActions === undefined);
    const r = substitutionReadout(game.input, game.view().frame, game.view().events);
    assert.equal(r.swaps.at(-1).status, 'pending', '予約中');
    assert.equal(r.current[a].swapPending && r.current[b].swapPending, true);
    for (let i = 0; i < 40; i++) {
      const w = game.advance(game.match.t + 3 * MIN);
      if (w.events.some(e => e[1] === EVENT.SWAP)) break;
    }
    const e = game.view().events.filter(e => e[1] === EVENT.SWAP).at(-1);
    assert.ok(e, '次の中断までに実行された');
    if (e[5] === 1) return [a, b, e];
  }
  throw new Error('どの組も実行できなかった');
}

// 1) 予約→実行→交代枠を使わない・並びが入れ替わる
const game = new MatchSession(input0());
game.advance(5 * MIN);
const before = participants(game.input, game.view().events)[0].map(p => p.id);
const [a, b, ev] = runSwap(game, [[5, 9], [6, 10], [2, 4]]);
let v = game.view();
const after = participants(v.input, v.events)[0].map(p => p.id);
assert.equal(after[a], before[b]); assert.equal(after[b], before[a]); // 立つ選手が入れ替わる
const r = substitutionReadout(v.input, v.frame, v.events);
assert.equal(r.current[a].player.id, before[b]);
assert.equal(r.current[a].entered, 0); assert.equal(r.current[a].exited, null); // 出場は続く（交代ではない）
assert.equal(r.changes.length, 0, '交代の予約・履歴は増えない');
assert.equal(r.swaps.at(-1).status, 'done');
assert.ok(!r.current[a].swapPending);
assert.match(commentary(v.input, v.events).map(e => e.text).join('\n'), /入れ替え/);
// 入れ替えは交代の人数・機会を使わない: 規定の人数まで交代できる
const subs = v.input.rules.subs; for (let i = 0; i < subs; i++) game.substitute(i + 1 === a || i + 1 === b ? 8 : i + 1, i);
// 通しで再生しても同じ（保存した入力＋changes から作り直す）
game.advance(Infinity);
const result = game.result(), record = { own: matchRecord(result) };
assert.ok(validMatchInput(result.input) && validMatchInput(replayInput(record)), '入れ替えを含む記録は検査を通る');
assert.ok(validMatchSummary(record.own.sum, result.input));
const re = new MatchSession(replayInput(record)); re.advance(Infinity);
assert.equal(re.result().check, result.check, '記録の再生で同じ結果');
assert.deepEqual(re.result().xg, result.xg);
const played = matchPlayerStats(result.input, result.events); // 入れ替えのあとも出場時間は選手について行く
assert.ok(played.get(before[a]).ticks > 0 && played.get(before[b]).ticks > 0);

// 2) 取り消し: 予約して取り消すと、予約しなかった試合と同じ結果になる。実行済みは取り消せない
{
  const plain = new MatchSession(input0()); plain.advance(5 * MIN); plain.advance(Infinity);
  const g = new MatchSession(input0()); g.advance(5 * MIN);
  g.swap(5, 9); g.swap(3, 4);
  assert.throws(() => g.swap(5, 6), /予約中/, '予約中の持ち場は重ねられない');
  g.cancel({ type: 'swap', a: 5, b: 9 }); g.cancel({ type: 'swap', a: 3, b: 4 });
  assert.equal(g.input.changes.filter(c => c.type === 'swap').length, 0);
  assert.throws(() => g.cancel({ type: 'swap', a: 5, b: 9 }), /取り消せる予約がありません/);
  g.advance(Infinity);
  assert.equal(g.result().check, plain.result().check, '取り消した試合は、予約しなかった試合と同じ');
  const h = new MatchSession(input0()); h.advance(5 * MIN); runSwap(h, [[5, 9], [6, 10], [2, 4]]);
  assert.throws(() => h.cancel({ type: 'swap', a: a, b: b }), /取り消せる予約がありません/, '実行済みは取り消せない');
}
// 3) 交代の予約も取り消せる。交代予約中の持ち場・退場者・GK・同じ持ち場は入れ替えできない
{
  const g = new MatchSession(input0()); g.advance(5 * MIN);
  g.substitute(4, 0);
  assert.throws(() => g.swap(4, 5), /交代予約中/);
  assert.throws(() => g.swap(0, 5), /不正/); assert.throws(() => g.swap(5, 5), /不正/); assert.throws(() => g.swap(5, 11), /不正/);
  g.cancel({ type: 'sub', slot: 4, bench: 0 });
  assert.equal(g.input.changes.filter(c => c.type === 'sub').length, 0);
  g.swap(4, 5); // 取り消したあとは入れ替えられる
  assert.throws(() => g.substitute(4, 1), /入れ替え予約中/);
}
// 4) 役割つきの能力: 標準なら bySlot そのもの・別の役割なら技術の項目だけ適性の比で替わる
{
  const f = base.input.teams[0].formation, std = STD_ROLES[f], pl = base.input.teams[0].players[5];
  const slot = std.findIndex((r, i) => i >= 1 && roleOptions(f, i + 1).length > 1) + 1, role = roleOptions(f, slot).find(r => r !== std[slot - 1]);
  assert.deepEqual(abilityAtRole(pl, f, slot, std[slot - 1]), pl.bySlot[slot]);
  const alt = abilityAtRole(pl, f, slot, role), apt = (r) => aptitudeAtRole(pl.pos, f, slot, r);
  assert.equal(alt.length, NAB);
  if (apt(role) !== apt(std[slot - 1])) assert.notDeepEqual(alt, pl.bySlot[slot]); else assert.deepEqual(alt, pl.bySlot[slot]);
  assert.equal(currentRoles(base.input, 0)[slot], std[slot - 1]);
}
// 5) 退場後の10人配置: 役割の選択。指定しない・同じ役割なら従来と同じ。選ぶと changes に roles・abs が残り、再生で同じ
{
  const redOf = seed => { const i = input0(); i.seed = seed; const g = new MatchSession(i), w = g.advance(Infinity, { ownRed: true });
    const s = sentOffSlots(w.events, w.frame.t); return w.stopped === EVENT.CARD && s.length === 1 && s[0] >= 1 && w.frame.half !== 5; };
  const seed = seedWhere(100, redOf, { max: 400, label: '自校の外野手の退場' });
  const start = () => { const i = input0(); i.seed = seed; const g = new MatchSession(i); const w = g.advance(Infinity, { ownRed: true }); return [g, sentOffSlots(w.events, w.frame.t)[0]]; };
  const tab = (g, gone) => { const t = g.input.teams[0]; return tenZonesTab(t.formation, t.zones, gone) || ZONES[t.formation]; };
  const finish = g => { g.advance(Infinity); return g.result().check; };
  let [g0, gone] = start(); const z = tab(g0, gone);
  g0.zones(z, gone); const plain = finish(g0);                       // 従来の呼び出し
  let [g1] = start(); g1.zones(z, gone, {}); assert.equal(finish(g1), plain, 'roles={} は従来と同じ');
  let [g2] = start(); const f = g2.input.teams[0].formation, cur = currentRoles(g2.input, 0);
  g2.zones(z, gone, { ...cur }); assert.equal(g2.input.changes.at(-1).roles, undefined, '同じ役割なら記録しない'); assert.equal(finish(g2), plain);
  // 別の役割を選ぶ（退場した持ち場以外で、選べる役割が複数ある枠）
  let [g3] = start(); const slot = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(s => s !== gone && roleOptions(f, s).length > 1), role = roleOptions(f, slot).find(r => r !== cur[slot]);
  g3.zones(z, gone, { [slot]: role });
  const ch = g3.input.changes.at(-1);
  assert.equal(ch.type, 'zones'); assert.equal(ch.roles[slot], role); assert.equal(ch.abs[slot].length, NAB); assert.deepEqual(Object.keys(ch.abs), [String(slot)]);
  assert.equal(currentRoles(g3.input, 0)[slot], role);
  assert.throws(() => start()[0].zones(z, gone, { 1: 'CF' }), /選べません|不正|CB|固定/, '選べない役割は拒否（入力は変わらない）');
  const res3 = (g3.advance(Infinity), g3.result()), rec = { own: matchRecord(res3) };
  assert.ok(validMatchInput(replayInput(rec)));
  const rp = new MatchSession(replayInput(rec)); rp.advance(Infinity); assert.equal(rp.result().check, res3.check, '役割つきの配置変更も記録の再生で同じ');
}
console.log('swapRoles: ok');

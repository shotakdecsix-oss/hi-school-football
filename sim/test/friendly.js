import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { prepareFriendly, baseSetup, saveBaseSetup, loadTacticPreset, completeFriendly, engineAbilities, validMatchInput, replayInput } from '../friendly.js';
import { MatchSession, EVENT, participants, commentary } from '../matchSession.js';
import { AB } from '../../engine/abil.js';
import { serialize, deserialize, pack, unpack } from '../save.js';
import { checkState } from '../check.js';
import { changeShirtNumber, ownPlayers, primaryPosition } from '../players.js';

const state = newGame(20261115), setup = baseSetup(state), original = structuredClone(state);
assert.equal(new Set(setup.selection).size, 20);
const base = saveBaseSetup(state, setup);
assert.deepEqual(baseSetup(base), setup); assert.deepEqual(state, original);
{
  const existing = deserialize(serialize(base));
  assert.equal(existing.meta.schemaVersion, SCHEMA_VERSION);
  const other = saveBaseSetup(existing, { ...setup, formation: '4-3-3', tactics: { line: 1 }, preset: { add: true, name: '前から守る' } });
  const full = deserialize(serialize(saveBaseSetup(other, { ...setup, preset: { add: true, name: '低く守る' } })));
  assert.deepEqual(full.club.tactics.map(t => t.name), ['基本戦術', '前から守る', '低く守る']);
  assert.equal(saveBaseSetup(full, { ...setup, preset: { add: true, name: '4つ目' } }).club.tactics[3].id, 'preset-4');
  const tactic = full.club.tactics[1];
  const recalled = loadTacticPreset(full, { ...setup, instr: { [setup.selection[1]]: { shoot: 1 } } }, tactic);
  assert.equal(recalled.formation, '4-3-3');
  assert.equal(recalled.tactics.line, 1);
  assert.equal(recalled.instr, undefined);
  assert.deepEqual(recalled.selection, setup.selection);
  const applied = saveBaseSetup(full, { ...recalled, preset: { id: tactic.id } });
  assert.equal(applied.club.lineup.tactic, tactic.id);
  assert.deepEqual(applied.club.tactics, full.club.tactics);
  assert.deepEqual(checkState(applied), []);
}
const session = prepareFriendly(base, setup);
assert.deepEqual(session, prepareFriendly(base, setup));
assert.equal(validMatchInput(session.input), true);
const p = state.persons[setup.selection[0]], zero = structuredClone(p);
zero.play.pos.GK = 0;
const full = engineAbilities(p, 'GK'), weak = engineAbilities(zero, 'GK');
assert.equal(weak[AB.PAS], full[AB.PAS] * .8);
for (const key of ['SPD', 'ACC', 'STM', 'GKR', 'WRK']) assert.equal(weak[AB[key]], full[AB[key]]);
assert.throws(() => prepareFriendly(state, { ...setup, selection: setup.selection.map(() => p.id) }));
console.log('OK 試合入力・基本設定・位置適性（元の能力を変更しない）');

const match = new MatchSession(session.input);
let v = match.advance(60 * 20, {});
assert.equal(v.frame.t, 1200);
v = match.substitute(1, 0);
assert.equal(v.input.changes[0].type, 'sub');
assert.throws(() => match.substitute(2, 0), /予約中/);
const tact = { ...setup.tactics, tempo: 1, risk: -1 };
match.tactics(tact);
v = match.advance(108000, { [EVENT.HALF]: true });
assert.equal(v.stopped, EVENT.HALF); assert.ok(v.frame.t >= 54000 && v.frame.t <= 54000 + 7 * 1200, '前半はアディショナルタイム（v39）のあとに終わる');
assert.ok(v.events.some(e => e[1] === EVENT.SUB && e[5] === 1));
let usedBench = -1; // 交代に使えた控え（試合の展開で負傷・交代済みの控えは使えないので、使えた番号で確かめる）
for (let b = 1; b < 7; b++) { try { v = match.substitute(9, b); usedBench = b; break; } catch (e) { if (!/交代済み|予約中|負傷/.test(String(e.message))) throw e; } } // 交代済みのsnapshotから別の交代を予約（試合の流れで使われた控えは避ける。エンジンの版で試合が変わる）
match.tactics({ ...tact, build: 1 });
v = match.advance(Infinity);
assert.equal(v.finished, true); assert.ok(v.frame.t >= 108000 && v.frame.t <= 108000 + 14 * 1200, '後半もアディショナルタイム（v39）のあとに終わる');
const result = match.result();
const replay = new MatchSession(result.input);
replay.advance(Infinity);
assert.equal(replay.result().check, result.check);
assert.deepEqual(replay.result().events, result.events);
assert.deepEqual(replay.result().score, result.score);
const occupants = participants(result.input, result.events);
assert.equal(occupants[0][1].id, session.input.teams[0].bench[0].id);
assert.ok(usedBench >= 1, '交代できる控えがいない');
assert.equal(occupants[0][9].id, session.input.teams[0].bench[usedBench].id);
assert.ok(commentary(result.input, result.events).some(e => e.text.includes('交代')));
assert.ok(result.shots[0] >= result.score[0]);
console.log(`OK 90分・HT停止・途中交代/指示変更→通し再生の完全一致（計算${result.computeMs.toFixed(0)}ms）`);

const completed = completeFriendly(base, session, result), loaded = deserialize(serialize(completed));
assert.deepEqual(checkState(completed), []);
assert.deepEqual(loaded, completed);
assert.deepEqual(state, original);
assert.equal(Object.keys(completed.matches).length, 1);
assert.equal(completed.meta.nextId.m, base.meta.nextId.m + 1);
assert.throws(() => completeFriendly(completed, session, result), /保存先/);
const recorded = loaded.matches[session.id];
const afterLoad = new MatchSession(replayInput(recorded)); afterLoad.advance(Infinity);
assert.equal(afterLoad.result().check, recorded.own.check);
const bad = structuredClone(completed); bad.matches[session.id].own.input.lineups[0].players[0].ab[0] = null;
assert.ok(checkState(bad).includes('試合記録が不正です'));
const healthy = structuredClone(completed); for (const q of Object.values(healthy.persons)) if (q.play?.cond?.injury) q.play.cond.injury = null; // 試合後の怪我の有無は試合の出方で変わる。次の試合の種の確認には関係ないので外す
const next = prepareFriendly(healthy, baseSetup(healthy));
assert.notEqual(next.input.seed, session.input.seed);
console.log('OK 結果の保存/読込/再生・壊れた入力拒否・二重保存拒否・次の試合の種');

{
  const byNumber = new Map(ownPlayers(state).map(p => [p.play.no, p]));
  assert.equal(byNumber.size, 36);
  // 版29（B100 段2）: 開始時は先発へ 1〜11（位置の順。本職の先発がいない番号は残りの先発へ）
  assert.deepEqual([...Array(11)].map((_, i) => byNumber.get(i + 1).id).sort(), setup.selection.slice(0, 11).slice().sort());
  assert.equal(primaryPosition(byNumber.get(1)), 'GK');
  const member = byNumber.get(1), other = byNumber.get(2);
  assert.throws(() => changeShirtNumber(state, member.id, 2), /確認し直してください/);
  assert.throws(() => changeShirtNumber(state, member.id, 100), /整数/);
  const swapped = deserialize(serialize(changeShirtNumber(state, member.id, 2, other.id)));
  assert.equal(swapped.persons[member.id].play.no, 2);
  assert.equal(swapped.persons[other.id].play.no, 1);
  assert.equal(member.play.no, 1);
  assert.equal(prepareFriendly(swapped, setup).input.teams[0].players[0].no, 2);

  const partial = pack(loaded);
  delete partial.world.persons[member.id].play.no;
  assert.throws(() => unpack(partial), /部員情報が不正/);
  const old = structuredClone(recorded);
  delete old.own.input.lineups[0].players[0].no;
  delete old.own.input.lineups[0].bench[0].no;
  const oldInput = replayInput(old);
  assert.equal(oldInput.teams[0].players[0].no, 1);
  const all = [...oldInput.teams[0].players, ...oldInput.teams[0].bench];
  assert.equal(new Set(all.map(p => p.no)).size, all.length);
  assert.equal(old.own.input.lineups[0].players[0].no, undefined);
  const replay = new MatchSession(oldInput); replay.advance(Infinity);
  assert.equal(replay.result().check, recorded.own.check);
  assert.equal(replayInput(recorded).teams[0].players[0].no, 1);
  console.log('OK 位置別の登録番号・重複確認・保存・欠番の補完・試合記録の再生');
}

{ // ユニフォームの色（見た目だけ。入力・結果には影響しない）
  const { matchKits, dist, lum, schoolKit, KIT_PALETTE, KIT_PRESETS, validKit } = await import('../../data/kits.js');
  assert.deepEqual(session.colors, matchKits([schoolKit(state.schools[state.ownSchool]), session.awayKit]));
  const minDistance = 175;
  const near = matchKits([{ main: '#ffcf33', alt: '#8fd3ff' }, { main: '#f2c200', alt: '#1d1d1d' }], 0);
  assert.equal(near[1].shirt, matchKits([{ main: '#1d1d1d', alt: '#f2c200' }])[0].shirt, '似た黄色ならアウェーに替わる');
  assert.deepEqual(schoolKit(null, 's9'), schoolKit(null, 's9'));
  const part = matchKits([{ main: '#ffcf33', alt: '#8fd3ff', mainShorts: '#1d1d1d', mainSocks: '#ffffff' }, { main: '#2a2a9a', alt: '#fff' }], 0);
  assert.equal(part[0].shorts, '#1d1d1d'); assert.equal(part[0].socks, '#ffffff'); assert.equal(schoolKit({ kit: { main: '#ffffff', alt: '#000000', mainShorts: 'zzz' } }).mainShorts, undefined);
  const pt = matchKits([{ main: '#e8453c', alt: '#ffffff', mainPat: 'v', mainSub: '#ffffff' }, { main: '#1f2d6b', alt: '#ffffff' }], 0)[0];
  assert.equal(pt.pat, 'v'); assert.equal(pt.sub, '#ffffff'); assert.equal(schoolKit({ kit: { main: '#ffffff', alt: '#000000', mainPat: 'zz' } }).mainPat, undefined);
  for (const pr of KIT_PRESETS) { assert.ok(validKit(pr.kit), pr.name); assert.deepEqual(schoolKit({ kit: pr.kit }), pr.kit, `${pr.name}: 無効な項目が無い`); }
  // B128: 似た色（白×薄い灰色）は替える。緑・黄緑は替えずに、2D の丸へ縁取りを足す
  const { similarColors, grassLike } = await import('../../data/kits.js');
  const pale = matchKits([{ main: '#ffffff', alt: '#000000' }, { main: '#9aa3ad', alt: '#1d1d1d' }], 0);
  assert.ok(!similarColors(pale[0].shirt, pale[1].shirt), '白と薄い灰色');
  for (const c of ['#2fa84f', '#9acd32']) assert.ok(grassLike(matchKits([{ main: c, alt: '#ffffff' }, { main: '#1f2d6b', alt: '#ffffff' }], 0)[0].shirt), `緑はそのまま ${c}`);
  for (const c of ['#e8453c', '#ffcf33', '#18a0a8', '#3b7bf0']) assert.ok(!grassLike(c), `縁取りしない ${c}`);
  const free = { main: '#3b7bf0', alt: '#454678', mainShorts: '#0fbc91', mainSocks: '#fb78e1' };
  const purple = { main: '#7146ad', alt: '#ffffff' };
  const away = matchKits([free, purple], 1);
  assert.ok(dist(away[0].shirt, away[1].shirt) >= minDistance, '調整後も青と紫が近ければ着替える');
  assert.equal(matchKits([free, { main: '#ffcf33', alt: '#ffffff' }], 1)[0].shorts, free.mainShorts);
  const red = { main: '#cd362b', alt: '#232366' };
  const striped = { ...red, mainPat: 'v', mainSub: '#f7ebdc' };
  for (const mainPat of ['v', 'h', 'half']) {
    const shirt = { ...striped, mainPat };
    assert.equal(matchKits([shirt, red], 1)[0].pat, mainPat, '共通の主色でも柄の別色で区別できる');
    assert.equal(matchKits([shirt, striped], 1)[0].pat, undefined, '同じ二色は柄の向きだけでは区別しない');
    const reversed = { ...shirt, main: '#f7ebdc', mainSub: '#cd362b' };
    assert.equal(matchKits([reversed, striped], 1)[0].pat, undefined, '柄色を入れ替えても配色が同じなら着替える');
  }
  const { actorsSvg } = await import('../../render/view2d.js'); const { frame, createMatch } = await import('../../engine/match.js');
  assert.ok(actorsSvg(frame(createMatch(session.input)), false, { colors: near }).includes(`fill="${near[0].shirt}"`), '2Dにもチームの色が出る');
  assert.ok(actorsSvg(frame(createMatch(session.input)), false, { colors: [pt, pt] }).includes('<path d="M'), '2Dに柄が出る');
  const green = matchKits([{ main: '#2fa84f', alt: '#ffffff' }, { main: '#1f2d6b', alt: '#ffffff' }], 0);
  assert.equal(actorsSvg(frame(createMatch(session.input)), false, { colors: green }).split('r="1.27"').length - 1, 10, '緑のフィールド10人に縁取り');
  const channels = color => color.slice(1).match(/../g).map(c => parseInt(c, 16));
  const spread = color => Math.max(...channels(color)) - Math.min(...channels(color));
  const colorsOf = kit => kit.pat ? [kit.shirt, kit.sub] : [kit.shirt];
  const average = kit => '#' + channels(kit.shirt).map((r, i) => Math.round((r + channels(kit.sub ?? kit.shirt)[i]) / 2).toString(16).padStart(2, '0')).join('');
  const solids = KIT_PALETTE.flatMap(main => KIT_PALETTE.map(alt => ({ main, alt })));
  const candidates = [...solids, ...KIT_PRESETS.map(p => p.kit), { ...striped, altPat: 'half', altSub: '#ffffdd' }];
  for (const main of [...KIT_PALETTE, '#000001', '#0000ff', '#fffecc', '#ffefff', '#fff0f0']) {
    const shown = matchKits([{ main, alt: '#ffffff' }])[0].shirt;
    assert.ok(lum(shown) >= 0.45, `明度: ${main} → ${shown}`);
    if (spread(main) >= 26) assert.ok(spread(shown) >= 80, `彩度: ${main} → ${shown}`);
  }
  for (const home of [...KIT_PALETTE.map(main => ({ main, alt: '#ffffff' })), ...KIT_PRESETS.map(p => p.kit)]) {
    for (const away of candidates) {
      const [a, b] = matchKits([home, away]);
      assert.ok(dist(average(a), average(b)) >= minDistance, `配色が近い: ${home.main} 対 ${away.main}/${away.alt}`);
      const field = [...colorsOf(a), ...colorsOf(b)];
      assert.ok(field.every(c => lum(c) >= 0.45 && (spread(c) < 26 || spread(c) >= 80)));
      for (const { gk: { shirt } } of [a, b]) {
        assert.ok(lum(shirt) >= 0.45 && (spread(shirt) < 26 || spread(shirt) >= 80));
        assert.ok(field.every(c => dist(c, shirt) >= minDistance), 'GKは両チームの柄を含む全色と被らない');
      }
      assert.ok(dist(a.gk.shirt, b.gk.shirt) >= minDistance, 'GK同士も被らない');
    }
  }
  console.log('OK ユニフォームの色（近い色の切替・GK・校IDからの固定色・パンツ/ソックス・柄・2D）');
}

{ // 試合記録に、そのときのユニフォームの色が残る（あとで自校の色を変えても再生の色は変わらない）
  const done = completeFriendly(base, session, match.result());
  const id = session.id;
  assert.deepEqual(done.matches[id].own.colors, session.colors);
  assert.deepEqual(checkState(done), []);
  console.log('OK 試合記録に色を保存（友だち試合）');
}

// 特性・個人指示の受け渡し
{
  const st = structuredClone(state), s0 = baseSetup(st), a = s0.selection[9], b = s0.selection[3];
  st.persons[a].play.traits = ['long_shot', 'big_stage', 'nope', 'long_shot'];
  const plain = prepareFriendly(st, s0).input.teams[0].players;
  assert.deepEqual(plain[9].traits, ['long_shot', 'big_stage']); // 不明・重複は除く
  assert.equal(plain[9].instr, undefined); assert.deepEqual(plain[0].traits || [], st.persons[s0.selection[0]].play.traits);
  const withI = { ...s0, instr: { [a]: { shoot: 1, stay: 0 }, [b]: { mark: 7, free: -0.5 } } };
  const pl = prepareFriendly(st, withI).input.teams[0].players;
  assert.deepEqual(pl[9].instr, { shoot: 1 }); assert.deepEqual(pl[3].instr, { free: -0.5, mark: 7 });
  assert.equal(validMatchInput(prepareFriendly(st, withI).input), true);
  for (const bad of [{ [a]: { shoot: 2 } }, { [a]: { mark: 11 } }, { x: { shoot: 1 } }, { [a]: { mark: 1.5 } }, null])
    assert.throws(() => prepareFriendly(st, { ...s0, instr: bad }), /個人指示/);
  const m = new MatchSession(prepareFriendly(st, withI).input); // エンジンが受け付ける
  m.advance(600);
  assert.deepEqual(prepareFriendly(st, withI), prepareFriendly(st, withI)); // 決定的
  console.log('OK 特性・個人指示の入力変換');
}

// 個人指示を基本設定に保存
{
  const st = structuredClone(state), s0 = baseSetup(st), a = s0.selection[9], gone = s0.selection[17];
  const saved = saveBaseSetup(st, { ...s0, instr: { [a]: { shoot: 1 }, [gone]: { mark: 3 } } });
  assert.deepEqual(saved.club.tactics[0].instr, { [a]: { shoot: 1 }, [gone]: { mark: 3 } });
  assert.deepEqual(checkState(saved), []);
  assert.deepEqual(baseSetup(saved).instr, { [a]: { shoot: 1 }, [gone]: { mark: 3 } });
  assert.equal(baseSetup(st).instr, undefined); // 指示なしは従来どおり（キーなし）
  assert.deepEqual(prepareFriendly(saved, baseSetup(saved)).input.teams[0].players[9].instr, { shoot: 1 });
  // 選手個人に付くので、スタメン・控えから外しても残る
  const sel = baseSetup(saved).selection.slice(); sel[17] = Object.keys(saved.persons).find(id => saved.persons[id].school === saved.ownSchool && !sel.includes(id) && saved.persons[id].play) ;
  if (sel[17]) { const again = saveBaseSetup(saved, { ...baseSetup(saved), selection: sel }); assert.deepEqual(again.club.tactics[0].instr[gone], { mark: 3 }); assert.deepEqual(checkState(again), []); }
  assert.throws(() => saveBaseSetup(st, { ...s0, instr: { [a]: { shoot: 5 } } }), /個人指示/);
  console.log('OK 個人指示の基本設定への保存');
}

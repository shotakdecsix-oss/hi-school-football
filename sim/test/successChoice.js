// サクセス: 決定的場面の選択（B29-S）。観戦で選んだ試合＝本物の試合（保存→読み込みの再生で同じ）／選ばなければ従来と同じ／採点・評価の増減と上限
import assert from 'node:assert/strict';
import { checkChanceWatch } from './checkChanceWatch.js';
import { newSuccess, advanceWeek } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch, createMatchRunner, runMatch, choiceMax, heroSpell } from '../success/match.js';
import { rating, evaluate, evaluateSub, choiceOutcome, choiceRating, choiceEval } from '../success/rating.js';
import { CHOICE } from '../success/consts.js';
import { checkSuccess } from '../success/check.js';
import { pack, serialize, deserialize } from '../success/save.js';
import { validMatchInput } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { digestMatch } from '../../engine/match.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { choiceOptions } from '../../ui/successChoice.js';
import { segmentAhead, highlights } from '../../ui/successHighlight.js';
import { seedWhere } from './seedSearch.js';

async function test(name, fn) { await fn(); console.log(`OK successChoice: ${name}`); }
const joined = (seed) => { const s = newSuccess(seed); return joinClub(s, s.offers[0].id); };
{
  const prepared = prepareMatch(joined(9));
  checkChanceWatch(() => createMatchRunner(prepared), (r, t, stops, trail) => r.advance(t, stops, trail));
}
const ORDER = ['pass', 'dribble', 'shot'];
// 観戦と同じ進め方: 止まるたびに pick(場面, 回数) で選び、最後まで進める
function watch(prepared, pick) {
  const runner = createMatchRunner(prepared, { choice: true }), holds = [];
  for (;;) {
    const v = runner.advance();
    if (v.choice) { holds.push(v.choice); const c = pick(v.choice, holds.length - 1); if (c) runner.choose(c); continue; }
    if (v.finished) return { runner, holds, result: runner.result() };
  }
}
// 候補のある種類を順に選ぶ（おまかせ以外）
const rotate = (h, n) => { for (let j = 0; j < 3; j++) { const c = ORDER[(n + j) % 3]; if (h.cands[c]) return c; } return 'auto'; };
const choicesOf = (input) => input.changes.filter((c) => c.type === 'choice');
// 先発で、観戦すると1回以上止まる試合（シードの違いに頼らない）
let found = null;
const starter = () => found ??= (() => {
  const seed = seedWhere(7, (sd) => { const s = joined(sd), p = prepareMatch(s); return p.status === 'start' && watch(p, () => 'auto').holds.length > 0; }, { max: 60, label: '決定的場面' });
  const s = joined(seed); return { s, p: prepareMatch(s) };
})();

await test('選んだ試合は「最初の入力 + changes」で同じ試合。保存→読み込みの再生でも同じ', () => {
  const { s, p } = starter(), { holds, result } = watch(p, rotate);
  assert.ok(holds.length >= 1 && holds.length <= CHOICE.max + 1); // CB・SB・DM は敵陣の攻撃場面の分で +1（#868）
  const picks = choicesOf(result.replay.input);
  assert.equal(picks.length, holds.length);
  assert.ok(picks.every((c) => c.k === 0 && c.choice !== 'auto'));
  assert.equal(result.judge.choices.length, holds.length);
  assert.ok(result.judge.choices.every((c) => [1, 0, -1].includes(c.out)));
  // worker と同じ: 選択を最初の入力に足して最後まで計算
  const again = runMatch({ ...p, input: { ...p.input, changes: [...p.input.changes, ...picks] } });
  assert.equal(again.replay.check, result.replay.check);
  assert.deepEqual(again.score, result.score);
  assert.deepEqual(again.judge, result.judge);
  // 保存→読み込み→再生
  assert.ok(validMatchInput(result.replay.input, ENGINE_VERSION));
  const next = advanceWeek(s, result).state;
  assert.deepEqual(checkSuccess(next), []);
  const loaded = deserialize(serialize(pack(next)));
  assert.equal(choicesOf(loaded.lastMatch.input).length, holds.length);
  const replay = new MatchSession(loaded.lastMatch.input, { day: p.day });
  replay.advance(Infinity);
  assert.equal(digestMatch(replay.match), loaded.lastMatch.check);
});
await test('おまかせ・スキップ（止めない）は従来と同じ結果。途中でおまかせに切り替えても、選択を足した計算と同じ', () => {
  const { p } = starter(), base = runMatch(p);
  const auto = watch(p, () => 'auto').result;
  assert.equal(auto.replay.check, base.replay.check);
  assert.deepEqual(auto.judge.choices, []); assert.equal(auto.judge.rating, base.judge.rating);
  // 選ばずに進めても（エンジンが 'auto' を記録）同じ
  assert.equal(watch(p, () => null).result.replay.check, base.replay.check);
  // 1回目だけ選び、以後はおまかせ（ハイライト・スキップへの切り替え）
  const runner = createMatchRunner(p, { choice: true });
  let v;
  do v = runner.advance(); while (!v.choice && !v.finished);
  assert.ok(v.choice);
  runner.choose(rotate(v.choice, 0)); runner.setChoiceOn(false);
  v = runner.advance(); assert.ok(v.finished && !v.choice);
  const live = runner.result(), picks = choicesOf(live.replay.input);
  assert.equal(picks.length, 1);
  assert.equal(runMatch({ ...p, input: { ...p.input, changes: [...p.input.changes, ...picks] } }).replay.check, live.replay.check);
});
await test('採点の増減は1回 ±0.25・1試合 ±1.0 まで。評価は差 ×1・±3 まで（サブ組・カップ戦は下がらない）', () => {
  const good = (n) => Array.from({ length: n }, (_, i) => ({ t: i, choice: 'shot', out: 1 })), bad = (n) => good(n).map((c) => ({ ...c, out: -1 }));
  assert.equal(choiceRating(good(1)), 0.25); assert.equal(choiceRating(good(6)), 1); assert.equal(choiceRating(bad(9)), -1);
  assert.equal(choiceRating([...good(2), ...bad(1)]), 0.25); assert.equal(choiceRating([]), 0);
  assert.equal(choiceEval(good(5)), 3); assert.equal(choiceEval(bad(5)), -3);
  // 採点（rating）に入る: 何も無い FW の 90分（5.8 → 6.0）に +1.0（6.8 → 7.0）・−1.0（4.8 → 5.0）
  const facts = (choices) => ({ stats: {}, spell: { slot: 9, from: 0, to: Infinity }, min: 90, score: [0, 0], conceded: [], events: [], goals: [], on: () => true, choices });
  assert.equal(rating(facts([]), 'FW', false), 6);
  assert.equal(rating(facts(good(8)), 'FW', false), 7);
  assert.equal(rating(facts(bad(8)), 'FW', false), 5);
  const e = evaluate(50, 50, { requestOk: false, seasonOk: false, rating: 5.5, fruits: 0, choices: bad(2) });
  assert.equal(e.parts.choice, -2);
  assert.equal(evaluate(50, 50, { requestOk: false, seasonOk: false, rating: 5.5, fruits: 0 }).parts.choice, undefined);
  const sub = evaluateSub(50, 50, { requestOk: false, rating: 5.5, choices: bad(3) });
  assert.equal(sub.after, 50); assert.equal(sub.parts.choice, -3);
  assert.equal(evaluateSub(50, 50, { requestOk: false, rating: 5.5, choices: good(2) }).after, 52);
});
await test('良し悪しの判定と、出場時間による上限', () => {
  const d = (o) => ({ goals: 0, ast: 0, shots: 0, sot: 0, pas: 0, pasOk: 0, disp: 0, fouled: 0, ...o });
  assert.equal(choiceOutcome(d({ shots: 1, sot: 1 })), 1);
  assert.equal(choiceOutcome(d({ shots: 1 })), -1);
  assert.equal(choiceOutcome(d({ pas: 1, pasOk: 1 })), 1);
  assert.equal(choiceOutcome(d({ pas: 1 })), -1);
  assert.equal(choiceOutcome(d({ pas: 1, pasOk: 1, disp: 1 })), -1);
  assert.equal(choiceOutcome(d({ fouled: 1 })), 1);
  assert.equal(choiceOutcome(d({})), 0);
  const MIN = 1200;
  assert.equal(choiceMax(0), 3); assert.equal(choiceMax(45 * MIN), 2); assert.equal(choiceMax(60 * MIN), 1); assert.equal(choiceMax(85 * MIN), 0);
});
await test('保存の検査: changes の choice を受け、不正な値は拒否。画面の候補は null の種類を出さない', () => {
  const { p } = starter(), input = structuredClone(p.input);
  input.changes.push({ t: 100, k: 0, type: 'choice', slot: 9, choice: 'pass' });
  assert.ok(validMatchInput(input, ENGINE_VERSION));
  for (const bad of [{ slot: 0 }, { slot: 11 }, { choice: 'cross' }]) {
    const x = structuredClone(input); Object.assign(x.changes.at(-1), bad);
    assert.equal(validMatchInput(x, ENGINE_VERSION), false);
  }
  const hold = { t: 1, k: 0, slot: 9, i: 9, x: 30, y: 2, dist: 22.6, n: 1, max: 3, auto: 'pass', cands: { shot: { xg: 0.12 }, pass: null, dribble: { x: 36, y: 1, dist: 6 } } };
  const o = choiceOptions(hold, 1, []);
  assert.deepEqual(o.map((x) => x.choice), ['shot', 'dribble', 'auto']);
  assert.match(o[0].detail, /12%/); assert.match(o[1].detail, /23m → 17m/);
});

// ハイライトの再生（画面と同じ進め方）: 区間を先読みし、見せ場は飛ばしてから再生、見せ場が尽きたら次の場面（止まる）か終わりまで飛ぶ。
// 止まったら pick で選び、選んだ場面から次の区間を読む。startWatch: 最初の n 回は観戦で進めて選ぶ（観戦→ハイライトの切り替え）
function highlightPlay(p0, pick, { startWatch = 0 } = {}) {
  let prepared = p0;
  const runner = createMatchRunner(prepared, { choice: true }), segs = [];
  const choose = (h, n) => { const c = pick(h, n); prepared = { ...prepared, input: { ...prepared.input, changes: [...prepared.input.changes, runner.choose(c)] } }; };
  let n = 0, v;
  for (; n < startWatch; n++) { do v = runner.advance(); while (!v.choice && !v.finished); if (v.finished) break; choose(v.choice, n); }
  let seg = segmentAhead(prepared, { from: runner.session.match.t, chosen: n ? prepared.input.changes.at(-1).t : null, scene: p0.focus?.scene ?? null });
  for (;;) {
    segs.push(seg);
    let held = null;
    for (const sc of seg.scenes) {
      v = runner.advance(sc.from); if (v.choice) { held = v.choice; break; }
      v = runner.advance(sc.to); if (v.choice) { held = v.choice; break; }
    }
    if (!held) { v = runner.advance(); held = v.choice; }
    if (!held) { assert.ok(v.finished); assert.equal(seg.hold, null); return { result: runner.result(), segs, holds: n }; }
    assert.equal(held.t, seg.hold, '先読みと本物の試合で、同じ時刻に止まる');
    choose(held, n++);
    seg = segmentAhead(prepared, { from: held.t, chosen: held.t, scene: p0.focus?.scene ?? null });
  }
}
await test('主人公がピッチを離れたら止めない: 1回の advance の途中で退いても、区切って進めても同じ場面で止まる（種9: 79647 tick に退いたあと、同じ持ち場の選手で 84000 tick に止まっていた不具合）', () => {
  const at = (sd) => { const p = prepareMatch(joined(sd)), free = watch(p, rotate); return { p, free, spell: heroSpell(free.result.replay.input, free.result.replay.events) }; };
  const { p, free, spell } = at(seedWhere(9, (sd) => { const x = at(sd); return Number.isFinite(x.spell.to) && x.free.holds.length >= 1; }, { label: '主人公が途中で退き、それまでに止まる' }));
  assert.ok(free.holds.length >= 1 && free.holds.every((h) => h.t < spell.to), '退いたあとに止まった: ' + free.holds.map((h) => h.t));
  const r = createMatchRunner(p, { choice: true }), held = []; // 区切って進める（ハイライトと同じく、途中の時刻で一度戻る）
  for (;;) { const v = r.advance(r.session.match.t + 4000); if (v.choice) { held.push(v.choice.t); r.choose(rotate(v.choice, held.length - 1)); continue; } if (v.finished) break; }
  assert.deepEqual(held, free.holds.map((h) => h.t));
});
await test('ハイライトでも止まって選べる: 先読みと同じ場面で止まり、観戦で同じ選択をした試合と同じ結果（保存→読み込みの再生でも同じ）', () => {
  const { s, p } = starter(), watched = watch(p, rotate), hl = highlightPlay(p, rotate);
  assert.ok(hl.holds >= 1 && hl.holds <= CHOICE.max + 1);
  assert.equal(hl.holds, watched.holds.length);
  assert.equal(hl.result.replay.check, watched.result.replay.check);
  assert.deepEqual(hl.result.judge, watched.result.judge);
  // 区間の見せ場は区間の中だけ。止まる区間の最後の見せ場は、止まる時刻で終わる（決定的場面へ向かう場面）
  for (const seg of hl.segs) {
    if (seg.hold === null) continue;
    assert.ok(seg.scenes.length && seg.scenes.at(-1).to === seg.hold && seg.scenes.every((x) => x.to <= seg.hold));
  }
  const next = advanceWeek(s, hl.result).state, loaded = deserialize(serialize(pack(next)));
  const replay = new MatchSession(loaded.lastMatch.input, { day: p.day });
  replay.advance(Infinity);
  assert.equal(digestMatch(replay.match), loaded.lastMatch.check);
});
await test('観戦→ハイライトの切り替えで結果が変わらない。選ばない試合の見せ場は従来と同じ', () => {
  const { p } = starter(), watched = watch(p, rotate), mixed = highlightPlay(p, rotate, { startWatch: 1 });
  assert.equal(mixed.result.replay.check, watched.result.replay.check);
  // 止まらない区間（最後）は、終わった試合の見せ場と同じ作り方: 止めない試合では従来の highlights と一致
  const base = runMatch(p), seg = segmentAhead(p, { choice: false, scene: p.focus?.scene ?? null });
  assert.equal(seg.hold, null);
  assert.deepEqual(seg.scenes, highlights(p, base));
});

// ── B64 S-a: 「指示」ボタン（任意に押す発動）・狙い付きの選択（aim・kind）──
import { passTargets, dribbleDirs, miniScene, miniPoint, evalText, bestPassKind, SHOT_CELLS, SHOT_KINDS } from '../../ui/successChoice.js';
// 観戦＋「指示」: 1分ごとに、押していなければ押す（pushes 回まで）。止まったら pick(場面, 通し番号)。押した場面は h.push
function playPush(prepared, pushes, pick) {
  const runner = createMatchRunner(prepared, { choice: true }), holds = [];
  let left = pushes;
  for (;;) {
    if (left > 0 && !runner.pushing && !runner.held) { runner.push(); left--; }
    const v = runner.advance(runner.session.match.t + 1200);
    if (v.choice) { holds.push(v.choice); runner.choose(pick(v.choice, holds.length - 1)); continue; }
    if (v.finished) return { runner, holds, result: runner.result() };
  }
}
// 狙い付きで選ぶ（場面にある候補から。種類を回す）。おまかせにするなら 'auto'
function aimed(h, n) {
  const acts = ['shot', 'pass', 'dribble'];
  for (let j = 0; j < 3; j++) {
    const act = acts[(n + j) % 3];
    if (act === 'shot' && h.cands.shot) return { act, aim: (n * 2) % 6, kind: SHOT_KINDS[n % 3][0] };
    if (act === 'pass' && h.cands.pass) { const t = passTargets(h)[0]; return { act, aim: t.to, kind: t.kinds[0].kind }; }
    if (act === 'dribble' && h.cands.dribble && h.all.dribbles.length) return { act, aim: h.all.dribbles[0].aim };
  }
  return 'auto';
}
await test('指示（押した発動）: 止まる場面に push 印・狙い付きの選択が記録され、保存→読み込み→再生で同じ。評価には数える', () => {
  const { s, p } = starter(), { holds, result } = playPush(p, 3, aimed);
  const pushed = holds.filter((h) => h.push);
  assert.ok(pushed.length >= 1, '押した場面で止まる');
  const recs = choicesOf(result.replay.input);
  assert.equal(recs.filter((c) => c.push === 1).length, pushed.length);
  assert.ok(recs.some((c) => c.aim !== undefined), '狙いが記録に付く');
  assert.ok(validMatchInput(result.replay.input, ENGINE_VERSION));
  // worker と同じ: 選択を最初の入力に足して最後まで計算 → 同じ試合
  const again = runMatch({ ...p, input: { ...p.input, changes: [...p.input.changes, ...recs] } });
  assert.equal(again.replay.check, result.replay.check); assert.deepEqual(again.judge, result.judge);
  assert.equal(result.judge.choices.length, recs.filter((c) => c.choice !== 'auto').length);
  const next = advanceWeek(s, result).state;
  assert.deepEqual(checkSuccess(next), []);
  const loaded = deserialize(serialize(pack(next))), replay = new MatchSession(loaded.lastMatch.input, { day: p.day });
  replay.advance(Infinity);
  assert.equal(digestMatch(replay.match), loaded.lastMatch.check);
});
await test('押した発動は B29 の自動の最大3回に数えず、回数の上限も無い。押してもおまかせなら従来と同じ試合', () => {
  const { p } = starter(), base = watch(p, () => 'auto'), autoTimes = base.holds.map((h) => h.t);
  const many = playPush(p, 12, () => 'auto'), pushed = many.holds.filter((h) => h.push), autos = many.holds.filter((h) => !h.push);
  assert.ok(pushed.length >= 4, `上限なしで4回以上押せる（${pushed.length}回）`);
  // 押した場面は自動の回数に数えない: 自動の止まりは、押した止まりと同じ判断に重なった分（その場面は1回の止まり）を除いて同じ場所。回数は最大3のまま
  for (const t of autoTimes) assert.ok(autos.some((h) => h.t === t) || pushed.some((h) => h.t === t), `自動の止まり ${t} が消えた`);
  assert.ok(autos.length <= CHOICE.max + 1 && autos.length >= autoTimes.length - pushed.filter((h) => autoTimes.includes(h.t)).length);
  assert.ok(autos.every((h, i) => h.n === i + 1), '自動の止まりの通し番号に、押した分は入らない');
  assert.equal(many.result.replay.check, base.result.replay.check, 'おまかせで進めれば結果は変わらない');
  assert.deepEqual(many.result.judge.choices, [], 'おまかせは評価に数えない（減点もない）');
  // 実際に狙い付きで選んだ場合も、押した分は評価の上限（採点 ±1.0・評価 ±3）の中
  const real = playPush(p, 12, aimed), cs = real.result.judge.choices;
  assert.ok(real.holds.filter((h) => h.push).length >= 4);
  assert.ok(Math.abs(choiceRating(cs)) <= CHOICE.ratingCap && Math.abs(choiceEval(cs)) <= CHOICE.evalMax);
});
await test('ハイライトの先読みは、押した選択が入った入力でも、観戦と同じ場面（自動の止まり）で止まる', () => {
  const { p } = starter(), watched = playPush(p, 4, aimed), recs = choicesOf(watched.result.replay.input), autoHold = watched.holds.find((h) => !h.push);
  // 最初の自動の止まりより前の選択（押した分）だけを入れた入力で先読み → その自動の止まりで止まる（観戦と同じ）
  const before = { ...p, input: { ...p.input, changes: [...p.input.changes, ...recs.filter((c) => c.t < (autoHold?.t ?? Infinity))] } };
  const seg = segmentAhead(before, { from: 0, scene: p.focus?.scene ?? null });
  assert.equal(seg.hold, autoHold ? autoHold.t : null);
  const prepared = { ...p, input: { ...p.input, changes: [...p.input.changes, ...recs] } }, again = runMatch(prepared);
  assert.equal(again.replay.check, watched.result.replay.check);
});
await test('不正な aim・kind は保存の検査と setChoice で例外・拒否（カーブは選べない）。正しい値は通る', () => {
  const { p } = starter(), base = structuredClone(p.input), ok = (c) => { const x = structuredClone(base); x.changes.push({ t: 100, k: 0, type: 'choice', slot: 9, ...c }); return validMatchInput(x, ENGINE_VERSION); };
  for (const good of [{ choice: 'shot', aim: 5, kind: 'power' }, { choice: 'shot', aim: 0 }, { choice: 'pass', aim: 10, kind: 'lob', push: 1 }, { choice: 'dribble', aim: 6 }, { choice: 'auto', push: 1 }, { choice: 'pass', kind: 'space' }]) assert.ok(ok(good), JSON.stringify(good));
  for (const bad of [{ choice: 'shot', aim: 6 }, { choice: 'shot', aim: -1 }, { choice: 'shot', aim: 1.5 }, { choice: 'shot', kind: 'curve' }, { choice: 'pass', aim: 11 }, { choice: 'pass', kind: 'cross' }, { choice: 'dribble', aim: 7 }, { choice: 'dribble', kind: 'foot' }, { choice: 'auto', aim: 1 }, { choice: 'auto', kind: 'normal' }, { choice: 'shot', aim: 1, push: 2 }]) assert.equal(ok(bad), false, JSON.stringify(bad));
  const runner = createMatchRunner(p, { choice: true });
  let v; do v = runner.advance(); while (!v.choice && !v.finished);
  assert.ok(v.choice);
  for (const bad of [{ act: 'shot', aim: 9 }, { act: 'shot', aim: 1, kind: 'curve' }, { act: 'auto', aim: 2 }, { act: 'dribble', aim: 2, kind: 'foot' }, { act: 'pass', aim: 10.5 }]) assert.throws(() => runner.choose(bad), JSON.stringify(bad));
  assert.ok(runner.held, '例外のあとも止まったまま（選び直せる）');
  runner.choose('auto');
});
await test('見込みと画面の部品: choiceEval（approx は近似と出す）・受け手と向きの一覧・縮図の座標', () => {
  const { p } = starter(), runner = createMatchRunner(p, { choice: true });
  runner.push();
  let v; do v = runner.advance(); while (!v.choice && !v.finished);
  const h = v.choice; assert.ok(h);
  const t = passTargets(h), d = dribbleDirs(h);
  assert.ok(t.every((x) => x.kinds.length && x.p === Math.max(...x.kinds.map((k) => k.p))));
  assert.ok(d.every((x) => x.name && x.keep >= 0 && x.keep <= 1));
  if (h.cands.pass) assert.ok(t.some((x) => x.to === h.cands.pass.to) && bestPassKind(h));
  for (const [aim] of SHOT_CELLS) { // シュートは6升とも見込みが出る（候補がある場面）
    if (!h.cands.shot) break;
    const e = runner.evalChoice({ act: 'shot', aim, kind: 'normal' });
    assert.ok(e && e.pCell >= 0 && e.pCell <= 1 && e.cells.length === 6 && !e.approx);
    assert.match(evalText(e), /^見込み：枠内 \d+%・この升 \d+%/);
  }
  if (h.cands.shot) { const e = runner.evalChoice('shot'); assert.equal(e.approx, true); assert.match(evalText(e), /^見込み（近似）/); }
  if (t[0]) { const e = runner.evalChoice({ act: 'pass', aim: t[0].to, kind: t[0].kinds[0].kind }); assert.ok(Math.abs(e.p - t[0].kinds[0].p) <= 0.005 + 1e-9, '場面の一覧（2桁）と choiceEval（4桁）は同じ式'); assert.match(evalText(e), /成功 \d+%/); }
  if (d[0]) { const e = runner.evalChoice({ act: 'dribble', aim: d[0].aim }); assert.ok(Math.abs(e.keep - d[0].keep) <= 0.005 + 1e-9); assert.match(evalText(e), /運びきる \d+%/); }
  // 縮図: 攻める向きを右にそろえる（向きが逆の区間でも主人公は自分のゴールの反対＝右の側にいる）
  const sc = miniScene(h, v.frame, v.frame.half);
  assert.equal(sc.players.length, 22);
  assert.deepEqual(sc.hero, miniPoint(sc.dir, h.x, h.y));
  assert.deepEqual(miniPoint(-1, 10, 5), { x: -10, y: 5 }); assert.deepEqual(miniPoint(1, 10, 5), { x: 10, y: -5 });
  runner.choose('auto');
});

// ── 前半に偏らない（SHO 2027-01-01）: 回数の総数はそのまま、後半に攻撃・守備を最低1回ずつ残す ──
import { halfCap } from '../success/match.js';
import { EVENT } from '../matchSession.js';
await test('前半の止まりは上限より1回少ない（攻撃・守備）。後半に残りが出る。「見る」「結果だけ」の結果は変わらない', () => {
  assert.equal(halfCap(3, 1), 2); assert.equal(halfCap(3, 2), 3); assert.equal(halfCap(3, 3), 3); assert.equal(halfCap(1, 1), 0); assert.equal(halfCap(0, 1), 0);
  assert.equal(choiceMax(0), CHOICE.max);
  let secondAttack = 0, secondDefense = 0, cappedAttack = 0, cappedDefense = 0, n = 0;
  for (const position of ['FW', 'CB']) for (let sd = 1; sd <= 40 && n < (position === 'FW' ? 6 : 12); sd++) {
    const s = newSuccess(sd, { position }), p = prepareMatch(joinClub(s, s.offers[0].id));
    if (p.status !== 'start') continue;
    n++;
    const runner = createMatchRunner(p, { choice: true }), attack = [], defense = [];
    for (;;) {
      const v = runner.advance();
      if (v.choice) { attack.push({ t: v.choice.t, max: v.choice.max, n: v.choice.n }); runner.choose('auto'); continue; }
      if (v.defense) { defense.push(v.defense.t); continue; }
      if (v.finished) break;
    }
    const result = runner.result(), half = result.replay.events.find((e) => e[1] === EVENT.HALF)[0];
    const total = CHOICE.max + (position === 'CB' ? 1 : 0), first = (list) => list.filter((t) => t <= half).length;
    const a = attack.map((h) => h.t);
    assert.ok(a.length <= total && attack.every((h) => h.max === total && h.n <= total), `${position} ${sd}: 攻撃 ${a}`);
    assert.ok(first(a) <= total - 1, `${position} ${sd}: 前半の攻撃 ${first(a)}`);
    assert.ok(defense.length <= 3 && first(defense) <= 2, `${position} ${sd}: 前半の守備 ${first(defense)}`);
    secondAttack += a.length - first(a); secondDefense += defense.length - first(defense);
    if (first(a) === total - 1) cappedAttack++;
    if (first(defense) === 2) cappedDefense++;
    // 止めない（見る・結果だけ）と同じ試合
    const base = runMatch(p);
    assert.equal(result.replay.check, base.replay.check);
    const watching = createMatchRunner(p, { choice: true });
    watching.setChoiceOn(false);
    assert.ok(!watching.advance().choice);
    assert.equal(watching.result().replay.check, base.replay.check);
  }
  assert.ok(cappedAttack > 0 && cappedDefense > 0 && secondAttack > 0 && secondDefense > 0, `${cappedAttack} ${cappedDefense} ${secondAttack} ${secondDefense}`);
});

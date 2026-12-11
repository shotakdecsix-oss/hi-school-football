// B79-A2 高校の続きもの（sim/arcClub.js）の試験。スイッチ off で従来と同じ／on で発生・応答・判定・保存・中断。
import assert from 'node:assert/strict';
import { newGame, SCHEMA_VERSION } from '../state.js';
import { advanceDay } from '../advance.js';
import { checkState } from '../check.js';
import { pack, unpack, serialize, deserialize } from '../save.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { ARC } from '../arc.js';
import { recordClubArcs, respondToArc, openArcNotices, validClubArcs } from '../arcClub.js';
import { reviewTraitMonth, TRAIT_MONTHLY_CHANCE, NEW_TRAIT_MONTHLY_CHANCE, ensureTraitProgress } from '../traits.js';
import { readReports } from './reportHelpers.js';
import { INJURIES } from '../injuries.js';

let passed = 0;
const test = (name, fn) => { fn(); console.log(`OK arcHs: ${name}`); passed++; };
const saved = { ...ARC };
const withArc = (opts, fn) => { const prev = { ...ARC }; Object.assign(ARC, { enabled: true }, opts); try { return fn(); } finally { Object.assign(ARC, prev); } };
const advance = (s, n) => { for (let i = 0; i < n; i++) s = advanceDay(readReports(s)).state; return s; };

test('スイッチ off: 続きものは起きず、月の発現は従来の値', () => {
  const arcWas = ARC.enabled; ARC.enabled = false; try {
  const s = advance(newGame(41), 70);
  assert.deepEqual(s.club.arcs, { run: [], done: [] });
  assert.ok(!s.inbox.some(e => e.kind === 'arc'));
  const a = structuredClone(s), b = structuredClone(s);
  assert.deepEqual(reviewTraitMonth(a, 30, 61), reviewTraitMonth(b, 30, 61, NEW_TRAIT_MONTHLY_CHANCE, TRAIT_MONTHLY_CHANCE));
  assert.deepEqual(a, b);
  } finally { ARC.enabled = arcWas; }
});

// 始まる確率を 1000 にして、話が届くまで進める。
const startArc = seed => withArc({ startChance: 1000 }, () => {
  let s = newGame(seed);
  for (let i = 0; i < 40 && !openArcNotices(s).length; i++) s = advanceDay(readReports(s)).state;
  return s;
});

test('スイッチ on: 始まって1話目が届く・再読込で同じ・検査が通る', () => {
  const s = startArc(41), n = openArcNotices(s);
  assert.equal(n.length, 1); assert.equal(n[0].params.ep, 1);
  assert.equal(s.club.arcs.run.length >= 1, true);
  assert.deepEqual(s, startArc(41));
  assert.deepEqual(checkState(s), []);
  assert.equal(n[0].need, false);
});

test('応じると次の話は14〜28日後・3話目で判定して記録に残る', () => withArc({ startChance: 0 }, () => {
  let s = startArc(41);
  const first = openArcNotices(s)[0], key = r => `${r.type}:${r.a}:${r.b}`;
  for (let ep = 1; ep <= 3; ep++) {
    const notice = openArcNotices(s).find(e => key(e.params) === key(first.params));
    assert.ok(notice, `${ep}話目が届く`); assert.equal(notice.params.ep, ep);
    const choice = { mentor: ['encourage', 'assign', 'challenge'], wall: ['challenge', 'challenge', 'challenge'] }[notice.params.type][ep - 1];
    const before = s.clock.day, r = respondToArc(s, notice.id, choice);
    s = r.state;
    assert.deepEqual(checkState(s), []);
    if (ep < 3) {
      const run = s.club.arcs.run.find(x => key(x) === key(first.params));
      assert.ok(run.next - before >= 14 && run.next - before <= 28);
      for (let i = 0; i < 30 && !openArcNotices(s).some(e => key(e.params) === key(first.params)); i++) s = advanceDay(readReports(s)).state;
    } else {
      assert.ok(!s.club.arcs.run.some(x => key(x) === key(first.params)));
      const done = s.club.arcs.done.at(-1);
      assert.equal(`${done[0]}:${done[1]}:${done[2]}`, key(first.params)); assert.equal(done[4], r.result.ok ? 1 : 0);
      if (r.result.trait) {
        assert.ok(s.persons[first.params.a].play.traits.includes(r.result.trait));
        assert.ok(s.persons[first.params.a].play.traitProgress.history.some(h => h.reason === 'arc'));
      }
    }
  }
}));

test('保存と復元・旧版（29）からの移行', () => {
  const s = startArc(41);
  assert.deepEqual(deserialize(serialize(s)), s);
  const d = pack(newGame(9)); d.schemaVersion = d.meta.schemaVersion = 29; delete d.world.club.arcs;
  if (d.world.club.training.ratingModel === SCHEMA_VERSION) d.world.club.training.ratingModel = 29;
  const m = unpack(JSON.parse(JSON.stringify(d)));
  assert.equal(m.meta.schemaVersion, SCHEMA_VERSION); assert.deepEqual(m.club.arcs, { run: [], done: [] });
  assert.deepEqual(m, newGame(9));
});

test('検査が不正を弾く', () => {
  const s = startArc(41), run = s.club.arcs.run[0];
  const bad = f => { const c = structuredClone(s); f(c); return checkState(c).length > 0; };
  assert.ok(bad(c => { c.club.arcs.run[0].ep = 4; }));
  assert.ok(bad(c => { c.club.arcs.run[0].type = 'manager'; }));
  assert.ok(bad(c => { c.club.arcs.run.push({ ...run }); }), '同じ人が2本');
  assert.ok(bad(c => { c.club.arcs.run[0].a = 'nobody'; }));
  assert.ok(bad(c => { c.club.arcs.done.push(['mentor', 'p1', 'p2', c.clock.day + 1, 1]); }), '未来の記録');
  assert.ok(bad(c => { delete c.club.arcs; }));
  assert.ok(bad(c => { c.inbox.find(e => e.kind === 'arc').params.ep = 0; }));
  assert.ok(bad(c => { c.inbox.find(e => e.kind === 'arc').need = true; }));
  assert.ok(validClubArcs(s));
});

test('中断: 期限切れ・長期離脱', () => withArc({ startChance: 0 }, () => {
  const s = startArc(41), item = openArcNotices(s)[0];
  let t = s;
  for (let i = 0; i < 4; i++) t = advanceDay(readReports(t)).state;
  assert.ok(!t.club.arcs.run.some(r => r.a === item.params.a && r.b === item.params.b), '期限切れで中断');
  assert.equal(t.club.arcs.done.at(-1)[4], 0);
  const u = structuredClone(s);
  u.persons[item.params.a].play.cond.injury = { kind: Object.keys(INJURIES)[0], until: u.clock.day + 60 };
  recordClubArcs(u);
  assert.ok(!u.club.arcs.run.some(r => r.a === item.params.a), '長期離脱で中断');
  assert.ok(!openArcNotices(u).some(e => e.params.a === item.params.a), 'お知らせも閉じる');
}));

test('3話目の特性: 先輩の特性・練習の条件・1人月1個・上限', () => withArc({ startChance: 0 }, () => {
  const base = newGame(52), day = base.clock.day, players = ownPlayers(base);
  const junior = players.find(p => p.grade === 1 && primaryPosition(p) !== 'GK');
  const senior = players.find(p => p.grade === 3 && primaryPosition(p) === primaryPosition(junior));
  assert.ok(junior && senior);
  const setup = (traits, practice, extra) => {
    const s = structuredClone(base), j = s.persons[junior.id];
    s.persons[senior.id].play.traits = ['one_touch'];
    j.play.traits = traits;
    const xp = ensureTraitProgress(j, day); xp.practice = practice; xp.matchTicks = 108000;
    extra?.(j);
    s.club.arcs = { run: [{ type: 'mentor', a: junior.id, b: senior.id, start: day, ep: 3, next: day, path: 'bold', fit: 3 }], done: [] };
    s.inbox.push({ id: 'ex1', day, kind: 'arc', params: { type: 'mentor', a: junior.id, b: senior.id, ep: 3, expires: day + 3 }, need: false, done: false });
    s.meta.seed = 1;
    return s;
  };
  // 成功する種を探す（成功率は 90%）
  let s = setup([], { pass: 40 }), r;
  for (let seed = 1; seed < 50; seed++) { s.meta.seed = seed; r = respondToArc(s, 'ex1', 'challenge'); if (r.result.ok) break; }
  const seed = s.meta.seed;
  assert.equal(r.result.trait, 'one_touch'); assert.deepEqual(checkState(r.state), []);
  const again = (traits, practice, extra) => { const t = setup(traits, practice, extra); t.meta.seed = seed; return respondToArc(t, 'ex1', 'challenge').result; };
  assert.equal(again([], {}).trait, null, '練習の条件を満たさない');
  assert.equal(again(['run_behind', 'long_shot', 'cut_in', 'clutch'], { pass: 40 }).trait, null, '上限');
  assert.equal(again([], { pass: 40 }, j => { j.play.traits = ['late_hero']; j.play.traitProgress.history.push({ trait: 'late_hero', day, reason: 'scrimmage' }); }).trait,
    null, '同じ月に得ている');
  // 続きもので得た月は、月の発現を見ない
  const g = r.state, j = g.persons[junior.id];
  j.play.traitProgress.lastMonth = -1;
  const before = j.play.traits.length;
  reviewTraitMonth(g, day, day + 30, 1000, 1000);
  assert.equal(j.play.traits.length, before);
}));

assert.deepEqual({ ...ARC }, saved, 'スイッチを元に戻した');
console.log(`arcHs tests passed: ${passed}`);

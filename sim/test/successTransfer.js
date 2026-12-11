// サクセス段階4-a: 移籍オファーと飛び級（sim/success/transfer.js・設計 docs/設計/サクセス移籍とオファー.md）。エンジンは回さない。
// 状態は直接作る（特定のシードで起きる結果に頼らない。確率は多数のシードで割合を見る）。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, advanceYear, startCamp, acceptTransfer, declineTransfers, openingDay } from '../success/state.js';
import { joinClub, startSeason } from './successJoin.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize, SuccessVersionError } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { scoutTransfers, tenure } from '../success/transfer.js';
import { overall } from '../success/player.js';
import { TRANSFER, TIER, ROLES, CONTRACT_YEARS, MANAGER_EVAL_PULL, THRESH } from '../success/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';

let passed = 0;
async function test(name, fn) { await fn(); console.log(`OK successTransfer: ${name}`); passed++; }
const ok = (s) => assert.deepEqual(checkSuccess(s), []);
function week(s, min = 90) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: min ? 'start' : 'bench', min, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
const finish = (s, min) => { while (s.phase === 'season') s = week(s, min); return s; };
const strong = (s, v = 200) => {
  s.hero.play.ab = s.hero.play.ab.map(() => v);
  if (s.hero.play.development) s.hero.play.development.ceiling = s.hero.play.development.ceiling.map((c) => Math.max(c, v)); // 能力の上限（検査: 上限 ≥ 能力）
  s.hero.pot = Math.max(s.hero.pot, v);
  return s;
};
// 2季目を終えたあとの年度更新（在籍2季）。主人公を強く・評価を高くして、移籍オファーの条件に合わせる。pick=最下位のオファーで J3 から始める
function second(seed, { power = 200, left = 1 } = {}) {
  let s = newSuccess(seed); s = joinClub(s, s.offers.at(-1).id);
  s = startSeason(advanceYear(finish(s)));
  s = finish(s);
  strong(s, power); s.hero.eval = 80; s.hero.contract.until = s.season + left; // 契約の残り left（満了の年 = 0）
  return advanceYear(s);
}
// オフの状態で移籍オファーが付くシードを探す（多くのシードで付くので、最初の数個で見つかる）
function withOffers(first = 1, opts) {
  for (let seed = first; seed < first + 80; seed++) { const y = second(seed, opts); if (y.transferOffers.length) return y; }
  throw new Error('移籍オファーが付く状態が見つからない');
}
// 年度更新後の状態を、条件の試算用に作り替える（検査は通さない）。scoutTransfers は読むだけ
const craft = (y, { level = 1, age = 20, power = 200, eval: ev = 80, min = 3000, tenureSeasons = 2 } = {}) => {
  const s = structuredClone(y);
  s.club.level = level; strong(s, power); s.hero.born = openingDay(s.season) - Math.floor(age * 365.25) - 100;
  const last = s.history.at(-1); last.eval = ev; last.min = min;
  s.history = s.history.map((h, i) => ({ ...h, club: i >= s.history.length - tenureSeasons ? s.club.name : 'ほか', season: h.season }));
  return s;
};
const base = withOffers(1);
const rate = (state, left, pred) => { let n = 0; const N = 600; for (let seed = 1; seed <= N; seed++) { state.seed = seed; if (pred(scoutTransfers(state, left))) n++; } return n / N; };

await test('オファーが付くのは年度更新の直後のオフだけ・検査を通る・決定的', () => {
  ok(base);
  assert.equal(base.phase, 'offseason');
  assert.ok(base.transferOffers.length >= 1 && base.transferOffers.length <= TRANSFER.maxCount);
  assert.deepEqual(base.transferOffers, structuredClone(base).transferOffers);
  assert.equal(base.report.offers, base.transferOffers.length);
  assert.deepEqual([base.transfers, base.offerLog], [[], []]);
  const o = base.transferOffers;
  assert.ok(o.every((x) => x.club !== base.club.name && base.world[x.level].some((c) => c.name === x.club && c.strength === x.strength)));
  assert.equal(new Set(o.map((x) => x.club)).size, o.length);
  assert.ok(o.every((x, i) => !i || o[i - 1].level >= x.level));
  assert.throws(() => startCamp(base), /移籍オファーに答えてください/);
  // 新しい入団・シーズン中・キャンプ中は空
  assert.deepEqual(newSuccess(4).transferOffers, []);
  const s = startSeason(declineTransfers(base)); assert.deepEqual([s.phase, s.transferOffers], ['season', []]);
});
await test('発生条件: 在籍・評価・出場・段階・年齢・契約の残り', () => {
  const y = base, any = (s) => { for (let seed = 1; seed <= 300; seed++) { s.seed = seed; if (scoutTransfers(s, 0).length) return true; } return false; };
  assert.equal(any(craft(y)), true);
  assert.equal(any(craft(y, { tenureSeasons: 1 })), false); // 在籍1季
  assert.equal(any(craft(y, { eval: TRANSFER.minEval - 1 })), false);
  assert.equal(any(craft(y, { min: 38 * 90 * TRANSFER.minShare - 90 })), false);
  assert.equal(tenure(craft(y, { tenureSeasons: 1 })), 1);
  // 弱い選手は「同じ段階」だけ。J1 は上も飛び級も無い
  const kinds = (s) => { const k = new Set(); for (let seed = 1; seed <= 600; seed++) { s.seed = seed; for (const o of scoutTransfers(s, 0)) k.add(o.kind); } return [...k].sort(); };
  assert.deepEqual(kinds(craft(y, { level: TIER.J2, power: 10 })), ['same']);
  assert.deepEqual(kinds(craft(y, { level: TIER.J1 })), ['same']);
  assert.deepEqual(kinds(craft(y, { level: TIER.J2 })), ['same', 'up']);
  assert.deepEqual(kinds(craft(y, { level: TIER.J3, age: 20 })), ['jump', 'same', 'up']);
  assert.deepEqual(kinds(craft(y, { level: TIER.J3, age: TRANSFER.jumpAge + 1 })), ['same', 'up']); // 年をとると飛び級は無い
  const jump = craft(y, { level: TIER.J3, age: 20 });
  for (let seed = 1; seed <= 600; seed++) { jump.seed = seed; for (const o of scoutTransfers(jump, 0)) assert.ok(o.kind !== 'jump' || o.level === TIER.J1); }
});
await test('頻度: 同じ段階は約45%・上は約60%・飛び級は約50%（条件を満たす選手で）。契約が長いと減る・断った翌年は減る', () => {
  const has = (k) => (o) => o.some((x) => x.kind === k), ge = (a, b) => (r) => assert.ok(r >= a && r <= b, `${r} が ${a}〜${b} の外`);
  ge(0.36, 0.55)(rate(craft(base, { level: TIER.J2, power: 10 }), 1, has('same')));
  ge(0.50, 0.70)(rate(craft(base, { level: TIER.J2 }), 1, has('up')));
  ge(0.42, 0.58)(rate(craft(base, { level: TIER.J3, age: 20 }), 1, has('jump')));
  const y = craft(base, { level: TIER.J2 }), r = (left) => rate(y, left, (o) => o.length > 0);
  assert.ok(r(0) > r(1) && r(1) > r(2) && r(2) > r(5) * 0.99, '契約の残りが短いほどオファーが来やすい');
  assert.ok(r(2) < r(1));
  // 断った翌年（offerLog の最後が前の季の「残留」）は、その年だけ確率が下がる。断った年と同じ季なら変わらない
  const cool = (gap) => { const c = craft(base, { level: TIER.J2 }); const s = c.history.at(-1).season; c.offerLog = [{ season: s - gap, age: 20, offers: [], chosen: null }]; return rate(c, 1, (o) => o.length > 0); };
  assert.ok(cool(1) < cool(2) * 0.85 && cool(1) > cool(2) * 0.4, '断った翌年は少し減る');
  // 件数は 1〜3
  const counts = new Set(); const z = craft(base, { level: TIER.J3 }); for (let seed = 1; seed <= 300; seed++) { z.seed = seed; counts.add(scoutTransfers(z, 0).length); }
  assert.deepEqual([...counts].filter((n) => n).sort(), [1, 2, 3]);
});
await test('断る: 残留・何も変わらない・記録だけ残る・次の年の条件は悪くならない', () => {
  const y = base, before = structuredClone(y), d = declineTransfers(y);
  assert.deepEqual(y, before);
  assert.deepEqual([d.club, d.hero, d.manager, d.league, d.transfers, d.transferOffers], [y.club, y.hero, y.manager, y.league, [], []]);
  assert.deepEqual(d.offerLog, [{ season: y.history.at(-1).season, age: y.report.age, offers: y.transferOffers.map((o) => ({ club: o.club, level: o.level, kind: o.kind })), chosen: null }]);
  ok(d);
  // 断ったあとの条件の判定は、断る前と同じ（状態に断った印を持たない）
  const c = craft(y, { level: TIER.J2 });
  for (let seed = 1; seed <= 50; seed++) { c.seed = seed; const a = scoutTransfers(c, 1); const k = structuredClone(c); k.offerLog = d.offerLog; assert.deepEqual(scoutTransfers(k, 1), a); }
  assert.throws(() => declineTransfers(d), /答えられる状態/);
});
await test('選択して移籍: 新しいクラブ・チーム・監督・契約・評価。能力・特性・成績は引き継ぐ。背番号は新クラブで空き番号', () => {
  const y = base, o = y.transferOffers[0], before = structuredClone(y), t = acceptTransfer(y, o.id);
  assert.deepEqual(y, before);
  ok(t);
  assert.deepEqual([t.club.name, t.club.level, t.club.role, t.league.level, t.manager.style, t.phase, t.transferOffers, t.season], [o.club, o.level, o.role, o.level, o.style, 'offseason', [], y.season]);
  assert.deepEqual(t.league.clubs.map((c) => c.name), y.world[o.level].map((c) => c.name));
  assert.equal(t.club.players.length, 24);
  assert.equal(new Set([...t.club.players, t.hero].map((p) => p.id)).size, 25);
  assert.equal(new Set([...t.club.players, t.hero].map((p) => p.play.no)).size, 25);
  assert.ok(t.club.players.every((p) => p.name.join() !== t.hero.name.join()));
  assert.deepEqual(t.hero.contract, { until: y.season + CONTRACT_YEARS[o.role] - 1 });
  const last = y.history.at(-1), want = Math.round(last.eval + MANAGER_EVAL_PULL * (ROLES[o.role].eval - last.eval));
  assert.ok(Math.abs(t.hero.eval - want) <= 5, '評価は立場の初期値へ寄る（スタイルの相性 ±5）');
  assert.ok(t.hero.eval < last.eval === (ROLES[o.role].eval < last.eval));
  assert.deepEqual([t.hero.play.ab, t.hero.play.traits, t.hero.gauge, t.hero.style, t.hero.absent, t.history, t.world], [y.hero.play.ab, y.hero.play.traits, y.hero.gauge, y.hero.style, 0, y.history, y.world]);
  assert.deepEqual(t.transfers, [{ season: last.season, age: y.report.age, from: { club: y.club.name, level: y.club.level }, to: { club: o.club, level: o.level }, kind: o.kind, ovr: Math.round(overall(y.hero) * 10) / 10 }]);
  assert.deepEqual(t.offerLog.map((e) => e.chosen), [o.club]);
  // 新しいクラブでの開始: キャンプ → 開幕。クラブの強さは行き先どおり
  const c = startCamp(t); assert.deepEqual([c.phase, c.club.name, c.report], ['camp', o.club, null]); ok(c);
  assert.throws(() => acceptTransfer(t, o.id), /答えられる状態/);
  assert.throws(() => acceptTransfer(y, 'zz'), /オファーがありません/);
  assert.throws(() => acceptTransfer(newSuccess(2), 't1'), /答えられる状態/);
});
await test('飛び級: J3 から J1 へ。行き先の強さは world の J1 のクラブ・チームはその強さ・立場は強さの差から', () => {
  let found = null;
  for (let seed = 1; seed < 60 && !found; seed++) { const y = second(seed); const o = y.transferOffers.find((x) => x.kind === 'jump'); if (o) found = [y, o]; }
  assert.ok(found, '飛び級のオファーが出る状態が見つからない');
  const [y, o] = found, t = acceptTransfer(y, o.id);
  assert.deepEqual([y.club.level, o.level, t.club.level, t.league.level], [TIER.J3, TIER.J1, TIER.J1, TIER.J1]);
  assert.equal(t.transfers[0].kind, 'jump');
  assert.ok(o.strength >= THRESH[TIER.J1] - 20);
  ok(t); ok(startCamp(t));
});
await test('保存: 答え待ちのオファーも移籍後も保存して戻せる・改ざんは拒否・旧版（版6以前）は使えない', async () => {
  const y = base, t = acceptTransfer(y, y.transferOffers[0].id);
  for (const s of [y, t, declineTransfers(y)]) assert.deepEqual(deserialize(serialize(s)), s);
  const bad = (s, f) => { const x = structuredClone(s); f(x); assert.notDeepEqual(checkSuccess(x), []); assert.throws(() => deserialize(JSON.stringify(x))); };
  bad(y, (x) => { x.transferOffers[0].club = x.club.name; });
  bad(y, (x) => { x.transferOffers[0].club = '存在しないFC'; });
  bad(y, (x) => { x.transferOffers[0].kind = 'zz'; });
  bad(y, (x) => { x.transferOffers = [...x.transferOffers, ...x.transferOffers, ...x.transferOffers, ...x.transferOffers]; });
  bad(y, (x) => { delete x.transferOffers; });
  bad(y, (x) => { x.report.dismissed = true; });
  bad(t, (x) => { x.transfers.pop(); });
  bad(t, (x) => { x.offerLog[0].chosen = 'どこかFC'; });
  bad(t, (x) => { x.transfers[0].to.club = x.transfers[0].from.club; });
  bad(t, (x) => { x.transferOffers = structuredClone(y.transferOffers); });
  bad(startCamp(t), (x) => { x.transferOffers = structuredClone(y.transferOffers); });
  bad(newSuccess(9), (x) => { x.transfers.push({}); });
  for (const version of [1, 2, 3, 4, 5, 6]) {
    const data = structuredClone(t); data.version = version;
    assert.throws(() => deserialize(JSON.stringify(data)), (e) => e instanceof SuccessVersionError && e.schema === version && !e.newer && e.message === `この版のセーブは使えません（版 ${version}）`);
  }
  assert.throws(() => deserialize(JSON.stringify({ ...t, version: 9 })), (e) => e instanceof SuccessVersionError && e.newer); // B79-A5a で版8。版7は読める（successArc.js）
  // B32: ファイルの書き出し・読み込み（版7）。旧版のファイルは理由つきで拒否
  const blob = await exportSuccess(y);
  assert.deepEqual(await readSuccessFile(new File([blob], 'a.json.gz')), y);
  assert.deepEqual(await readSuccessFile(new File([serialize(t)], 'a.json')), t);
  await assert.rejects(readSuccessFile(new File([JSON.stringify({ ...JSON.parse(serialize(t)), version: 6 })], 'a.json')), /この版のセーブは使えません（版 6）/);
});
await test('解雇の年と引退の年は移籍オファーを出さない（解雇は入団オファーの画面・引退は総括）', () => {
  let s = newSuccess(3); s = joinClub(s, s.offers.at(-1).id);
  s = startSeason(advanceYear(finish(s)));
  s = finish(s, 0); strong(s); s.hero.eval = 20; s.hero.contract.until = s.season; s.history.forEach((h) => { h.min = 0; });
  // 解雇の条件: 評価≦35・直近の出場が少ない・総合力がクラブの強さより10以上低い → 能力を下げる
  strong(s, 20);
  const y = advanceYear(s);
  assert.equal(y.report.dismissed, true); assert.deepEqual(y.transferOffers, []); ok(y);
  let r = newSuccess(3); r = joinClub(r, r.offers[0].id); r = finish(r); r.hero.born = openingDay(r.season + 1) - Math.floor(38.5 * 365.25);
  const z = advanceYear(r); assert.deepEqual([z.phase, z.transferOffers], ['retired', []]); ok(z);
});
console.log(`successTransfer: ${passed} 件通過`);

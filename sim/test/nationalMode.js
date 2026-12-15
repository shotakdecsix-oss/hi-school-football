// B23 D-3: 日本代表監督モードの骨組み（独立 DB hsf-national・選手プール・歴代カードの解決）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AB, NAB } from '../../engine/abil.js';
import { WC_CARD_BALANCE } from '../../data/japanWcCardBalance.js';
import { createStore } from '../store.js';
import { newGame } from '../state.js';
import { newSuccess } from '../success/state.js';
import { createSuccessStore } from '../success/store.js';
import { createTeammates } from '../success/club.js';
import { selectLineup } from '../success/lineup.js';
import { inputTeam } from '../success/matchInput.js';
import { ABILITY_LABELS } from '../../ui/abilityLabels.js';
import { POSITIONS } from '../players.js';
import { ALL_CARDS, WC_CARDS, CARD_COUNT, allCardIds, cardById, cardToPlayer, resolveCards, duplicatePersons, personKey } from '../national/cards.js';
import { buildPool, poolPlayers, poolProblem, copySuccessPlayer, POOL_MODES, MIN_SUCCESS, SUCCESS_PREFIX } from '../national/pool.js';
import { newNational, pack, unpack, assertNational, squadPool, setSquad, NationalVersionError, VERSION } from '../national/save.js';
import { squadProblem, pickBlock, CALL_MIN, CALL_MAX } from '../national/squad.js';
import { createNationalStore, DB_NAME } from '../national/store.js';
import { fakeIdb } from './fakeIdb.js';

let passed = 0;
const test = async (name, fn) => { await fn(); console.log(`OK 日本代表モード: ${name}`); passed++; };
// 殿堂から渡される想定の「サクセスの選手」。ここでは簡易生成の25人を使う（D-6 の実データではない）。
const mates = (seed = 7) => createTeammates(seed, '試験クラブ', 100, null);

await test('歴代カード: 全189枚を選手に解決できる（ID一意・能力は有効・先発が組める）', () => {
  assert.equal(ALL_CARDS.length, CARD_COUNT);
  const ids = allCardIds();
  assert.equal(new Set(ids).size, 189);
  assert.deepEqual(Object.keys(WC_CARD_BALANCE).sort(), [...ids].sort());
  const players = resolveCards(ids);
  assert.equal(players.length, 189);
  for (const p of players) {
    assert.equal(p.play.ab.length, NAB, p.id);
    assert.ok(p.play.ab.every((v) => Number.isInteger(v) && v >= 10 && v <= 200), p.id);
    assert.ok(POSITIONS.includes(p.play.mainPosition) && p.play.pos[p.play.mainPosition] === 20, p.id);
    const [role, aptitudes, abilities] = WC_CARD_BALANCE[p.id];
    assert.deepEqual(p.play.ab, abilities, p.id);
    assert.equal(p.play.mainPosition, role, p.id);
    assert.equal(aptitudes.length, POSITIONS.length, p.id);
    assert.deepEqual(POSITIONS.map((position) => p.play.pos[position]), aptitudes, p.id);
    assert.ok(aptitudes.every((value) => Number.isInteger(value) && value >= 0 && value <= 20), p.id);
    const outfield = p.play.ab.slice(0, AB.GKR), keeper = p.play.ab.slice(AB.GKR);
    const mean = outfield.reduce((sum, value) => sum + value, 0) / outfield.length;
    assert.equal(p.play.ab[AB.GKR] > mean, role === 'GK', p.id + ' の負傷交代時のGK判定');
    if (role === 'GK') {
      const weakest = Math.min(...keeper), strongest = Math.max(...outfield);
      if (weakest <= strongest) {
        const keys = Object.keys(AB);
        const keeperLabel = ABILITY_LABELS[keys[AB.GKR + keeper.indexOf(weakest)]];
        const fieldLabel = ABILITY_LABELS[keys[outfield.indexOf(strongest)]];
        console.warn(`警告 日本代表GK: ${p.name.join(' ').trim()} ${p.card.wc}年 ${keeperLabel} ${weakest / 10} ≤ ${fieldLabel} ${strongest / 10}`);
      }
    } else {
      assert.deepEqual(keeper, [20, 20, 20, 20, 20], p.id);
    }
    assert.ok(Array.isArray(p.name) && p.name.length === 2 && p.name[0], p.id);
    assert.deepEqual(cardToPlayer(cardById(p.id)), p, '同じカードは同じ選手');
  }
  for (const [id, role] of [['wc2002-20', 'DM'], ['wc2014-04', 'RW'], ['wc2014-10', 'AM'], ['wc2026-08', 'RW']]) {
    assert.equal(players.find((p) => p.id === id).play.mainPosition, role, id);
  }
  // 大会ごとの名簿で、先発・控えを組んで試合入力まで通る
  for (const [wc, cards] of Object.entries(WC_CARDS)) {
    const squad = resolveCards(cards.map((c) => c.id));
    const lineup = selectLineup(squad, 'std', { day: 0 });
    const team = inputTeam(lineup, 'std');
    assert.equal(team.players.length, 11, wc);
    assert.ok(team.players.every((x) => x.ab.length === NAB && x.ab.every(Number.isFinite)), wc);
  }
  assert.throws(() => resolveCards(['wc9999-01']), /見つかりません/);
  assert.throws(() => resolveCards([ids[0], ids[0]]), /重複/);
});
await test('歴代カード: 同じ人の別の大会のカードを見つけられる（招集は1人1枚まで）', () => {
  const dups = duplicatePersons(allCardIds());
  assert.ok(dups.length > 0 && dups.every((d) => d.ids.length > 1 && new Set(d.ids.map((id) => personKey(cardById(id)))).size === 1));
  const kawashima = dups.find((d) => d.key === '川島永嗣');
  assert.ok(kawashima && kawashima.ids.length >= 3);
  assert.deepEqual(duplicatePersons([kawashima.ids[0]]), []);
});
await test('プール: 3種類を作れる（サクセスだけ・歴代だけ・両方）', () => {
  const squad = mates();
  const s = buildPool('success', squad), h = buildPool('history'), b = buildPool('both', squad);
  assert.deepEqual([s.cardIds.length, s.success.length], [0, squad.length]);
  assert.deepEqual([h.cardIds.length, h.success.length], [189, 0]);
  assert.deepEqual([b.cardIds.length, b.success.length], [189, squad.length]);
  assert.equal(poolPlayers(s).length, squad.length);
  assert.equal(poolPlayers(h).length, 189);
  const both = poolPlayers(b);
  assert.equal(both.length, squad.length + 189);
  assert.equal(new Set(both.map((p) => p.id)).size, both.length);
  assert.ok(both.slice(0, squad.length).every((p) => p.id.startsWith(SUCCESS_PREFIX)));
  assert.deepEqual(POOL_MODES, ['success', 'history', 'both']);
  // 歴代だけのときは、渡されたサクセスの選手を無視する
  assert.equal(buildPool('history', squad).success.length, 0);
  // 写しは元と独立（元を変えても写しは変わらない）。元の選手は変えない
  const before = structuredClone(squad), copy = copySuccessPlayer(squad[0]);
  copy.play.ab[0] = 1; copy.name[0] = 'x';
  assert.deepEqual(squad, before);
  assert.equal(copySuccessPlayer(squad[0]).play.ab[0], squad[0].play.ab[0]);
  // 写した選手の試合入力が作れる
  const lineup = selectLineup(poolPlayers(s), 'std', { day: 0 });
  assert.equal(inputTeam(lineup, 'std').players.length, 11);
});
await test('プール: 空・足りない・不正は始められない（SHO 2026-12-12）', () => {
  const squad = mates();
  assert.throws(() => buildPool('success', []), /殿堂に選手がいません/);
  // 22人は歴代のGK1人で補って23人（H-4 のあと SHO 2026-12-15）。23人以上でGKがいれば補わない
  const short = buildPool('success', squad.slice(0, MIN_SUCCESS - 1));
  assert.deepEqual([short.success.length, short.cardIds.length], [MIN_SUCCESS - 1, 1]);
  assert.equal(buildPool('success', squad.slice(0, MIN_SUCCESS)).success.length, MIN_SUCCESS);
  assert.deepEqual(buildPool('success', squad.slice(0, MIN_SUCCESS)).cardIds, []);
  const outfield = squad.filter((p) => p.play.mainPosition !== 'GK');
  const noGk = buildPool('success', [...outfield, { ...structuredClone(outfield[0]), id: 'extra' }]); // 23人でもGKがいない → 歴代のGK1人で補う
  assert.equal(noGk.cardIds.length, 1);
  assert.equal(poolPlayers(noGk).filter((p) => p.play.mainPosition === 'GK').length, 1);
  assert.doesNotThrow(() => buildPool('both', [])); // 歴代があれば両方は常に始められる
  assert.throws(() => buildPool('x'), /種類/);
  assert.throws(() => buildPool('both', [squad[0], squad[0]]), /重複/);
  assert.throws(() => copySuccessPlayer({ ...squad[0], play: { ...squad[0].play, ab: [1, 2] } }), /能力/);
  assert.match(poolProblem({ mode: 'history', cardIds: [], success: [] }), /歴代/);
  assert.match(poolProblem({ mode: 'history', cardIds: allCardIds(), success: [copySuccessPlayer(squad[0])] }), /入りません/);
});
await test('保存: 新規開始→保存→読み込みの往復（3種類のプール・自動2＋手動）', async () => {
  const idb = fakeIdb(), store = createNationalStore(idb);
  assert.equal(DB_NAME, 'hsf-national');
  await assert.rejects(store.latest(), /自動セーブがありません/);
  const squad = mates();
  const states = POOL_MODES.map((mode, i) => newNational(100 + i, { mode, successPlayers: squad, managerName: `監督${i}` }));
  const a = await store.save(states[0]), b = await store.save(states[1]);
  assert.deepEqual([a.id, b.id], ['auto0', 'auto1']);
  await store.save(states[2], 'manual1');
  for (const [id, s] of [['auto0', states[0]], ['auto1', states[1]], ['manual1', states[2]]]) {
    const loaded = await store.load(id);
    assert.deepEqual(loaded, s);
    assert.deepEqual(squadPool(loaded), squadPool(s)); // 名簿は保存した形から同じに作れる
  }
  assert.deepEqual((await store.latest()).state, states[1]);
  const list = await store.list();
  assert.equal(list.length, 3);
  assert.deepEqual(list.find((r) => r.id === 'manual1').mode, 'both');
  await assert.rejects(store.save(states[0], 'slot9'), /保存枠/);
  // 歴代カードの能力は保存しない（ID だけ）
  const raw = JSON.stringify([...idb.dbs.get('hsf-national').get('slots').rows.values()].find((r) => r.id === 'auto1'));
  assert.ok(!raw.includes('"ab"') && !raw.includes('records') && raw.includes('wc2010-01'));
});
await test('保存: 壊れた・版違いのセーブは受け付けない／読み書きしない', async () => {
  const s = newNational(5, { mode: 'history' });
  assert.throws(() => unpack({ ...s, version: 2 }), NationalVersionError);
  assert.throws(() => unpack({ ...s, version: 0 }), /版が不正/);
  assert.throws(() => unpack({ format: 'hsf-pro' }), /セーブではありません/);
  for (const mut of [(x) => { x.seed = -1; }, (x) => { x.pool.cardIds[0] = 'wc0000-01'; }, (x) => { x.pool.cardIds.pop(); x.pool.cardIds.push(x.pool.cardIds[0]); },
    (x) => { x.manager.name = ''; }, (x) => { x.phase = 'x'; }, (x) => { x.pool.mode = 'success'; }, (x) => { x.cycle.no = 0; }]) {
    const bad = structuredClone(s); mut(bad);
    assert.throws(() => assertNational(bad), /壊れています/);
  }
  assert.throws(() => newNational(1, { mode: 'history', managerName: '' }), /監督/);
  assert.throws(() => newNational(2 ** 32, { mode: 'history' }), /種/);
  assert.equal(pack(s).version, VERSION);
});
await test('既存モードのセーブは前後で一致（高校・サクセス）／ソースも他の保存先を参照しない', async () => {
  const idb = fakeIdb(), school = createStore(idb), success = createSuccessStore(idb), national = createNationalStore(idb);
  await school.save(newGame(1), 'manual1');
  await success.save(newSuccess(8), 'manual1');
  const snap = () => JSON.stringify(['hsf-game', 'hsf-success'].map((n) => [n, [...idb.dbs.get(n)].map(([k, v]) => [k, [...v.rows]])]));
  const before = snap();
  const squad = mates();
  await national.save(newNational(3, { mode: 'both', successPlayers: squad }));
  await national.save(newNational(4, { mode: 'success', successPlayers: squad }), 'manual2');
  await national.load('auto0'); await national.latest(); await national.list(); await national.remove('manual2');
  assert.equal(snap(), before);
  assert.deepEqual([...idb.dbs.keys()].sort(), ['hsf-game', 'hsf-national', 'hsf-success']);
  assert.equal((await school.list()).length, 1);
  assert.equal((await success.list()).length, 1);
  // 新しい保存まわりは他の保存先の名前・サクセス/プロの実装を一切参照しない
  for (const f of ['save.js', 'store.js', 'pool.js', 'cards.js']) {
    const text = readFileSync(new URL(`../national/${f}`, import.meta.url), 'utf8');
    assert.ok(!/hsf-(game|success|pro)/.test(text.replace(/\/\/.*$/gm, '')), f);
    assert.ok(!/from '\.\.\/(success|pro)\//.test(text) && !/from '\.\.\/store\.js'/.test(text), f);
  }
});
await test('招集: 23〜26人・GK2人以上・同じ人は1枚まで・選んだ時点で同じ人を選べない（保存と往復）', async () => {
  const state = newNational(9, { mode: 'history' }), pool = state.pool;
  const players = squadPool(state), seen = new Set(), pickable = [];
  for (const p of players) { const k = personKey(cardById(p.id)); if (!seen.has(k)) { seen.add(k); pickable.push(p); } }
  const gks = pickable.filter((p) => p.play.mainPosition === 'GK').map((p) => p.id), others = pickable.filter((p) => p.play.mainPosition !== 'GK').map((p) => p.id);
  const ids = [...gks.slice(0, 3), ...others.slice(0, CALL_MIN - 3)];
  assert.equal(squadProblem(pool, ids), null);
  assert.equal(squadProblem(pool, [...ids, ...others.slice(CALL_MIN - 3, CALL_MIN)]), null); // 26人
  assert.match(squadProblem(pool, ids.slice(0, -1)), /あと1人/);
  assert.match(squadProblem(pool, [...ids, ...others.slice(CALL_MIN - 3, CALL_MIN + 1)]), /26人まで/);
  assert.match(squadProblem(pool, [...gks.slice(0, 1), ...others.slice(0, CALL_MIN - 1)]), /GK/);
  assert.match(squadProblem(pool, [ids[0], ids[0]]), /重複/);
  assert.match(squadProblem(pool, ['wc9999-01']), /いない/);
  // 同じ人の別の大会のカードは入れられない・選べない
  const dup = duplicatePersons(allCardIds())[0].ids;
  assert.match(squadProblem(pool, [...ids.filter((id) => !dup.includes(id)).slice(0, CALL_MIN - 2), ...dup.slice(0, 2)]), /同じ人/);
  assert.equal(pickBlock(pool, [dup[0]], dup[1]), '同じ人を選択済み');
  assert.equal(pickBlock(pool, [dup[0]], dup[0]), null);
  assert.match(pickBlock(pool, [...ids, ...others.slice(CALL_MIN - 3, CALL_MIN)], others[CALL_MAX]), /26人まで/);
  // 確定→保存→読み込みで名簿が残る。名簿の無い旧形式のセーブも読める
  const confirmed = setSquad(state, ids);
  assert.deepEqual(confirmed.squad, ids);
  assert.throws(() => setSquad(state, ids.slice(1)), /あと/);
  const idb = fakeIdb(), store = createNationalStore(idb);
  await store.save(confirmed); await store.save(state, 'manual1');
  assert.deepEqual((await store.latest()).state.squad, ids);
  assert.equal((await store.load('manual1')).squad, undefined);
  assert.throws(() => assertNational({ ...state, squad: ids.slice(1) }), /壊れています/);
  assert.equal(confirmed.version, 1);
  // サクセスだけのプール（写しの選手）でも名簿を組める
  const sq = mates(), succ = newNational(4, { mode: 'success', successPlayers: sq }), pids = squadPool(succ).map((p) => p.id);
  assert.equal(squadProblem(succ.pool, pids.slice(0, 23)), null);
});
console.log(`日本代表モード: ${passed}件 OK`);

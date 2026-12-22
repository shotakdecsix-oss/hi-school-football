// 長期プレイ点検（日本代表）。招集の方針を変えて周期を重ね、成績と顔ぶれの変化を数える。
//   node tools/longplay-modes-national.mjs [--cycles 5] [--seeds 20] [--engine-games 24]
// 試合は画面の「簡易で進める」と同じ（simOne）。--engine-games は同じ相手を実エンジンでも回して、簡易との差を見る。
import { newNational, pack, unpack, setSquad, squadPool } from '../sim/national/save.js';
import { autoCall, randomCall } from '../sim/national/squad.js';
import * as C from '../sim/national/cycle.js';
import { prepareCycleMatch } from '../ui/nationalPlay.js';
import { createRunner } from '../sim/pro/match.js';
import { createMatch, run } from '../engine/match.js';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const CYCLES = Number(arg('cycles', 5)), SEEDS = Number(arg('seeds', 20)), ENGINE = Number(arg('engine-games', 24));
const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN);
const f = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// carry: 一度招集したら何もしない（前の名簿を引き継ぐ） / auto: 窓ごとにおまかせ / random: 窓ごとにランダム
function call(state, policy) {
  if (policy === 'carry' || !C.canCall(state)) return state;
  const kind = C.callKind(state);
  const ids = policy === 'auto' ? autoCall(state.pool, kind, C.formContext(state)) : randomCall(state.pool, kind, { seed: state.seed, key: C.callKey(state), draw: 0 });
  return ids ? C.confirmCall(state, ids) : state;
}
const counts = { saves: 0, diff: 0, errors: [], callErrors: [] };
export function play(seed, policy) {
  let s = newNational(seed, { mode: 'history', managerName: '点検' });
  s = C.beginCycle(setSquad(s, autoCall(s.pool, 'friendly', { seed, key: '1:0' })));
  const squads = [], strengths = [], names = new Map(squadPool(s).map((p) => [p.id, p]));
  while (true) {
    while (s.phase !== 'cycleEnd') {
      try { s = call(s, policy); } catch (e) { counts.callErrors.push(e.message); }
      squads.push({ cycle: s.cycle.no, ids: [...C.rosterIds(s)] });
      strengths.push(C.ownStrength(s));
      s = C.simStep(s);
      try { counts.saves++; const back = unpack(JSON.parse(JSON.stringify(pack(s)))); if (!same(back, s)) counts.diff++; s = back; } catch (e) { counts.errors.push(e.message); }
    }
    if (s.cycle.no >= CYCLES) break;
    s = C.startNextCycle(s);
  }
  return { seed, policy, history: s.history, squads, strengths, bytes: JSON.stringify(pack(s)).length, names, state: s };
}
const t0 = Date.now();
console.log(`日本代表長期 / 簡易 / ${SEEDS}種×${CYCLES}周期`);
console.log('方針 | 2次通過% | W杯出場% | W杯 [GL敗退..優勝の分布] | アジア杯の分布 | 親善 勝-分-敗 | 次の窓で入れ替わる人 | 全期間で呼んだ人 | 毎回いる人 | 平均年齢(カードの日付)');
for (const policy of ['carry', 'auto', 'random']) {
  const rs = Array.from({ length: SEEDS }, (_, i) => play(i + 1, policy));
  const hist = rs.flatMap((r) => r.history), dist = (k) => Object.entries(hist.reduce((m, h) => ((m[h[k]] = (m[h[k]] ?? 0) + 1), m), {})).map(([a, b]) => `${a}:${b}`).join(' ');
  const fr = hist.reduce((n, h) => n.map((v, i) => v + h.fr[i]), [0, 0, 0]);
  const swaps = rs.flatMap((r) => r.squads.slice(1).map((s, i) => s.ids.filter((id) => !r.squads[i].ids.includes(id)).length));
  const used = rs.map((r) => new Set(r.squads.flatMap((s) => s.ids)).size), always = rs.map((r) => r.squads[0].ids.filter((id) => r.squads.every((s) => s.ids.includes(id))).length);
  console.log(`${policy} | ${f(100 * hist.filter((h) => h.q2?.ok).length / hist.length, 0)} | ${f(100 * hist.filter((h) => h.wc >= 0).length / hist.length, 0)} | ${dist('wc')} | ${dist('ac')} | ${fr.join('-')} | ${f(mean(swaps))} | ${f(mean(used))} | ${f(mean(always))} | 強さ${f(mean(rs.flatMap((r) => r.strengths)))}`);
  if (policy === 'auto') {
    const r = rs[0], by = {};
    for (const q of r.squads) for (const id of q.ids) by[id] = (by[id] ?? 0) + 1;
    const cards = {};
    for (const id of Object.keys(by)) { const y = r.names.get(id)?.card?.wc ?? '他'; cards[y] = (cards[y] ?? 0) + 1; }
    console.log(`  種1で呼ばれたカードの大会年: ${Object.entries(cards).map(([a, b]) => `${a}:${b}人`).join(' ')}。周期ごとの顔ぶれの重なり: ${Array.from({ length: CYCLES - 1 }, (_, i) => { const a = r.squads.find((q) => q.cycle === i + 1).ids, b = r.squads.find((q) => q.cycle === i + 2).ids; return `${a.filter((x) => b.includes(x)).length}/${a.length}`; }).join(' ')}。保存 ${f(r.bytes / 1024, 0)}KB`);
  }
}
console.log(`[保存] ${counts.saves}回・不一致 ${counts.diff}・エラー ${[...new Set(counts.errors)].join(' / ') || 'なし'}。招集の失敗 ${counts.callErrors.length} ${[...new Set(counts.callErrors)].slice(0, 3).join(' / ')}（${f((Date.now() - t0) / 1000, 0)}秒）`);

// 簡易と実エンジンの差（同じ相手）
if (ENGINE) {
  let s = newNational(5, { mode: 'history', managerName: '点検' });
  s = C.beginCycle(setSquad(s, autoCall(s.pool, 'friendly', { seed: 5, key: '1:0' })));
  const simple = [0, 0, 0], eng = [0, 0, 0], goals = { s: [0, 0], e: [0, 0] };
  const res = (x) => (x[0] > x[1] ? 0 : x[0] === x[1] ? 1 : 2);
  let n = 0;
  while (n < ENGINE && s.phase !== 'cycleEnd') {
    const g = C.simGame(s), prepared = prepareCycleMatch(s);
    const runner = createRunner(prepared); runner.advance(); const view = runner.session.view();
    const score = view.frame.score;
    simple[res(g.score)]++; eng[res(score)]++; for (const k of [0, 1]) { goals.s[k] += g.score[k]; goals.e[k] += score[k]; }
    n++;
    s = C.applyGame(s, g);
  }
  console.log(`[同じ相手 ${n}試合] 簡易 勝-分-敗 ${simple.join('-')} 得失 ${goals.s.join('-')} ／ 実エンジン ${eng.join('-')} 得失 ${goals.e.join('-')}`);
}

// 長期プレイ点検（Jリーグ）。強・中・弱・自作クラブ × オフの方針2つで複数季を回す。
//   node tools/longplay-modes-pro.mjs [--seasons 10] [--seeds 3] [--engine] [--json 出力先]
// 既定の自分の試合は簡易モデル（他クラブと同じ simpleScore に自分の名簿の強さを入れる）。--engine は実エンジン（1季 数分）。
import { writeFileSync } from 'node:fs';
import { newPro, advanceWeek, nextFixture, tableOf, autoSetup, setupProblem } from '../sim/pro/state.js';
import { yearPreview, startNextSeason, planSquad } from '../sim/pro/season.js';
import { marketOf } from '../sim/pro/market.js';
import { prepareMatch, runMatch } from '../sim/pro/match.js';
import { cupFixture } from '../sim/pro/cup.js';
import { serialize, deserialize } from '../sim/pro/save.js';
import { payroll, yen } from '../sim/pro/finance.js';
import { simpleScore } from '../sim/success/league.js';
import { squadStrength } from '../sim/success/club.js';
import { overall } from '../sim/success/player.js';
import { ageOn } from '../sim/success/born.js';
import { PRO_DIVISIONS } from '../data/proClubs.js';
import { ROUNDS } from '../sim/pro/consts.js';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const engine = process.argv.includes('--engine'), SEASONS = Number(arg('seasons', 10)), SEEDS = Number(arg('seeds', 3));
const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN);
const f = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const clubsBy = (seed, level) => newPro(seed, { pick: PRO_DIVISIONS[3 - level][0] }).league.clubs.slice().sort((a, b) => b.strength - a.strength);
// 強=J1の最強、中=J2の中位、弱=J3の最弱、自作=J3
const starts = (seed) => ({ strong: { pick: clubsBy(seed, 3)[0].name }, middle: { pick: clubsBy(seed, 2)[10].name }, weak: { pick: clubsBy(seed, 1).at(-1).name }, own: { clubName: '点検FC' } });
const XI = (players) => squadStrength(players);

// オフの方針 buy: 予算内で、同じポジションの一番いい選手より強い市場の選手を強い順に取る。空きは満了の弱い選手を放出して作る
function choose(state, pre) {
  const market = marketOf(state, pre), choice = { release: [], sign: [], buy: [] };
  const weakExpired = pre.players.filter((p) => pre.expired.includes(p.id) && p.play.mainPosition !== 'GK').sort((a, b) => overall(a) - overall(b));
  const best = (role) => Math.max(0, ...pre.players.filter((p) => p.play.mainPosition === role).map(overall));
  for (const o of [...market].sort((a, b) => overall(b.player) - overall(a.player))) {
    if (choice.buy.length >= 8) break;
    if (overall(o.player) <= best(o.player.play.mainPosition) - 3) continue;
    let next = { ...choice, buy: [...choice.buy, o.player.id] };
    let plan;
    try {
      const open = 28 - pre.players.length + next.release.length;
      if (next.buy.length > open && weakExpired[next.release.length]) next = { ...next, release: [...next.release, weakExpired[next.release.length].id] };
      plan = planSquad(state, pre, next, market);
    } catch { continue; }
    if (plan.left >= 0) Object.assign(choice, next);
  }
  return { choice, market };
}
function playSeason(state, rec) {
  while (state.phase === 'season') {
    if (setupProblem(state)) { rec.setupProblems++; state = { ...state, setup: autoSetup(state.players) }; }
    let result;
    if (engine) result = runMatch(prepareMatch(state));
    else {
      const fx = nextFixture(state), opp = state.league.clubs[fx.isHome ? fx.away : fx.home].strength, own = XI(state.players);
      const [h, a] = simpleScore(state.seed, `lp:${state.season}:${state.round}`, fx.isHome ? own : opp, fx.isHome ? opp : own);
      const players = Object.fromEntries(state.setup.starters.map((id) => [id, { apps: 1, g: 0, a: 0 }]));
      result = { round: state.round, score: fx.isHome ? [h, a] : [a, h], goals: [], players, engine: 0 };
    }
    state = advanceWeek(state, result);
    if (state.round === 19) { // 季の途中の保存→読込
      try { const t = serialize(state); rec.saves++; rec.maxBytes = Math.max(rec.maxBytes, t.length); const b = deserialize(t); if (serialize(b) !== t) rec.diff++; state = b; }
      catch (e) { rec.errors.push(e.message); }
    }
  }
  return state;
}
export function run(seed, kind, policy) {
  let s = newPro(seed, starts(seed)[kind]);
  const rec = { seed, kind, policy, club: s.club.name, rows: [], saves: 0, diff: 0, maxBytes: 0, errors: [], setupProblems: 0 };
  const firstIds = new Set(s.players.map((p) => p.id));
  for (let y = 0; y < SEASONS; y++) {
    const str0 = XI(s.players), others = s.league.clubs.filter((c) => c.name !== s.club.name).map((c) => c.strength);
    s = playSeason(s, rec);
    const pre = yearPreview(s);
    const own = tableOf(s, s.club.level).find((t) => t.name === s.club.name);
    const row = { season: s.season, level: s.club.level, to: pre.level, rank: own.rank, strength: str0, gap: str0 - mean(others), age: mean(s.players.map((p) => ageOn(p.born, 0))),
      old: s.players.filter((p) => ageOn(p.born, 0) >= 33).length, young: s.players.filter((p) => ageOn(p.born, 0) <= 21).length,
      starterAge: mean(s.setup.starters.map((id) => ageOn(s.players.find((p) => p.id === id).born, 0))), retired: pre.retired.length, expired: pre.expired.length,
      budget: s.money.budget, payroll: payroll(s), fees: s.money.fees, income: pre.finance.income.total, over: pre.finance.over, pop: pre.finance.pop, target: pre.finance.target, warn: pre.finance.warn,
      original: s.players.filter((p) => firstIds.has(p.id)).length, champion1: pre.champions[3], ownWorld: pre.world[pre.level].find((c) => c.name === s.club.name).strength,
      levelMean: mean(pre.world[pre.level].map((c) => c.strength)) };
    const { choice, market } = policy === 'buy' ? choose(s, pre) : { choice: {}, market: [] };
    const plan = planSquad(s, pre, choice, market.length ? market : undefined);
    Object.assign(row, { bought: choice.buy?.length ?? 0, released: choice.release?.length ?? 0, rookies: plan.rookies, left: plan.left, nextBudget: plan.budget });
    try { s = startNextSeason(s, choice); }
    catch (e) { rec.errors.push(`${s.season}季オフ: ${e.message}`); try { s = startNextSeason(s, {}); } catch (e2) { rec.errors.push(`進めない: ${e2.message}`); rec.rows.push(row); break; } }
    try { const t = serialize(s); rec.saves++; rec.maxBytes = Math.max(rec.maxBytes, t.length); if (serialize(deserialize(t)) !== t) rec.diff++; } catch (e) { rec.errors.push(e.message); }
    rec.rows.push(row);
  }
  return rec;
}

const t0 = Date.now(), results = [];
const kinds = arg('kinds', 'strong,middle,weak,own').split(','), policies = arg('policies', 'none,buy').split(',');
for (let seed = 1; seed <= SEEDS; seed++) for (const kind of kinds) for (const policy of policies) {
  try { results.push(run(seed, kind, policy)); } catch (e) { results.push({ seed, kind, policy, rows: [], errors: [`例外 ${e.message} ${e.stack.split('\n')[1]}`], saves: 0, diff: 0, maxBytes: 0, setupProblems: 0 }); }
  if (engine) process.stderr.write(`[${Math.round((Date.now() - t0) / 1000)}s] ${kind} ${policy}\n`);
}
const lv = { 1: 'J3', 2: 'J2', 3: 'J1' };
console.log(`Jリーグ長期 / ${engine ? '実エンジン' : '簡易版'} / ${results.length}本×${SEASONS}季 / ${Math.round((Date.now() - t0) / 1000)}秒`);
console.log('\nクラブ 方針 | 順位の推移（部-順位） | 優勝回数 昇格 降格');
for (const r of results) console.log(`  s${r.seed} ${r.kind} ${r.policy} | ${r.rows.map((x) => `${lv[x.level]}-${x.rank}`).join(' ')} | 優勝${r.rows.filter((x) => x.rank === 1).length} 昇${r.rows.filter((x) => x.to > x.level).length} 降${r.rows.filter((x) => x.to < x.level).length}`);
console.log('\n[季ごとの平均] 季 | 型 | 相手平均との戦力差 | 平均年齢 先発年齢 33歳+ 21歳- | 引退 満了 | 開始時の選手 | 予算 年俸 余り | 順位');
for (const policy of policies) for (const kind of kinds) {
  const rs = results.filter((r) => r.kind === kind && r.policy === policy);
  for (const i of [0, 1, 2, 4, 6, 9, SEASONS - 1].filter((v, k, a) => v < SEASONS && a.indexOf(v) === k)) {
    const x = rs.map((r) => r.rows[i]).filter(Boolean), m = (k) => mean(x.map((r) => r[k]));
    console.log(`  ${kind} ${policy} ${i + 1} | ${f(m('gap'))} | ${f(m('age'))} ${f(m('starterAge'))} ${f(m('old'))} ${f(m('young'))} | ${f(m('retired'))} ${f(m('expired'))} | ${f(m('original'))} | ${yen(Math.round(m('budget')))} ${yen(Math.round(m('payroll')))} ${yen(Math.round(m('left')))} | ${f(m('rank'))}`);
  }
}
const rows = results.flatMap((r) => r.rows);
console.log(`\n[J1優勝の顔ぶれ] 種ごとの違うクラブ数: ${[...new Set(results.map((r) => r.seed))].map((s) => { const r = results.find((x) => x.seed === s); return `s${s} ${new Set(r.rows.map((x) => x.champion1)).size}/${r.rows.length}`; }).join(' ')}`);
console.log(`[資金] 超過の季 ${rows.filter((r) => r.over > 0).length}/${rows.length}・警告 ${rows.filter((r) => r.warn).length}・新人 平均 ${f(mean(rows.map((r) => r.rookies)))}人・購入 ${f(mean(rows.filter((r) => r.bought).map((r) => r.bought)))}人`);
console.log(`[保存] ${results.reduce((n, r) => n + r.saves, 0)}回・不一致 ${results.reduce((n, r) => n + r.diff, 0)}・最大 ${f(Math.max(...results.map((r) => r.maxBytes)) / 1024, 0)}KB。先発が組めず直した ${results.reduce((n, r) => n + r.setupProblems, 0)}回`);
console.log(`[エラー] ${[...new Set(results.flatMap((r) => r.errors))].slice(0, 8).join(' / ') || 'なし'}`);
const out = arg('json', null);
if (out) writeFileSync(out, JSON.stringify(results));

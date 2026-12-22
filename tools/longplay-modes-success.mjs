// 長期プレイ点検（サクセス）。画面を使わず sim/success を呼び、ポジションと選び方を変えて引退まで回す。
//   node tools/longplay-modes-success.mjs [--ablate] [--careers 72] [--from 1] [--engine] [--years 3] [--json 出力先]
// 既定は簡易版（本戦・カップ・サブ組は仮の結果。tools/successYears.js と同じ式）。--engine は実エンジン（1季 数分）。
// 続きもの（ARC）は本番どおり on。途中の保存→読込→続行が一致するかも数える。
import { writeFileSync } from 'node:fs';
import { newSuccess, joinClub, beginOffers, startCamp, advanceWeek, advanceYear, setTraining, setCampFocus, advanceCamp, prepareMatch, prepareSubMatch,
  prepareCampMatch, runMatch, clubStrength, ownIndex, cupFixture, acceptTransfer, declineTransfers, talkOffer, answerTalk, arcOffer, answerArc, squad } from '../sim/success/state.js';
import { simpleScore, standings } from '../sim/success/league.js';
import { overall, HERO_POSITIONS } from '../sim/success/player.js';
import { squadStrength } from '../sim/success/club.js';
import { REQUESTS, ROUNDS, CAMP_FOCUS, NT } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { openingDay } from '../sim/success/days.js';
import { heroAge } from '../sim/success/week.js';
import { serialize, deserialize } from '../sim/success/save.js';
import { randomInt } from '../sim/rng.js';
import { ENGINE_VERSION } from '../engine/consts.js';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const engine = process.argv.includes('--engine'), N = Number(arg('careers', engine ? 2 : 72)), from = Number(arg('from', 1)), YEARS = Number(arg('years', engine ? 3 : 40));
// 選び方の型。id: [練習の場面の選び方, 強度, 移籍, 面談, 続きもの]
export const POLICIES = {
  watanabe: ['rotate', 'normal', 'decline', 'first', 'first'], // 無難（場面を6週ごとに替える・残留）
  oneway: ['one', 'normal', 'up', 'first', 'bold'], // 同じ場面を引退まで
  hard: ['rotate', 'hard', 'all', 'challenge', 'bold'], // 強め・移籍は全部受ける
  light: ['request', 'light', 'up', 'mix', 'careful'], // 軽め・監督の今週の要求どおり
  trait: ['trait', 'normal', 'up', 'mix', 'mix'], // 特性の場面ばかり
  lazy: ['default', 'normal', 'decline', 'skip', 'later'], // 何も決めない
};
// --ablate: 無難(watanabe)から1項目だけ変えた型（強度だけ・場面の選び方だけ）
const ABLATE = { normal: ['rotate', 'normal'], light: ['rotate', 'light'], hard: ['rotate', 'hard'], one: ['one', 'normal'], trait: ['trait', 'normal'], request: ['request', 'normal'] };
if (process.argv.includes('--ablate')) {
  for (const k of Object.keys(POLICIES)) delete POLICIES[k];
  for (const [k, [how, intensity]] of Object.entries(ABLATE)) POLICIES[k] = [how, intensity, 'decline', 'first', 'first'];
}
const noise = (s, key, f, lo, hi) => randomInt(s.seed, 9100, `${s.season}:${s.round}:${key}`, f, lo, hi);
function stubPlayed(state, prepared, kind) {
  const hero = state.hero, status = prepared.status, key = `${kind}:${status}`, input = prepared.input;
  const strength = squadStrength(squad(state));
  let min = status === 'start' ? 90 : 0;
  const events = [];
  if (status === 'bench' && noise(state, key, 0, 0, 99) < 50) {
    min = 15;
    const bench = input.teams[0].bench.findIndex((p) => p.id === hero.id);
    if (bench >= 0) events.push([75 * 1200, 10, 0, 5, bench, 1]);
  }
  const appeared = min > 0;
  const own = kind === 'camp' || kind === 'sub' ? strength : clubStrength(state, ownIndex(state));
  const oppIdx = kind === 'main' || kind === 'cup' ? (prepared.fixture.isHome ? prepared.fixture.away : prepared.fixture.home) : prepared.opponentIndex;
  const score = simpleScore(state.seed, `stub:${state.season}:${state.round}:${kind}`, own, state.league.clubs[oppIdx].strength);
  const rating = appeared ? Math.max(4, Math.min(10, Math.round((6.4 + 0.04 * (overall(hero) - strength) + noise(state, key, 1, -2, 2) * 0.5) * 2) / 2)) : null;
  const fruits = appeared && hero.focus ? Array.from({ length: noise(state, key, 2, 0, 99) < 55 ? (noise(state, key, 3, 0, 99) < 25 ? 2 : 1) : 0 }, (_, i) => i) : [];
  return { season: state.season, round: prepared.round, plan: structuredClone(prepared.plan), score, lateDefense: 0,
    hero: { status, min, stats: null, cues: [] },
    judge: { match: { id: prepared.request.match, met: appeared && noise(state, key, 4, 0, 99) < 50 }, season: { id: prepared.request.season, met: appeared && noise(state, key, 5, 0, 99) < 50 }, fruits, rating },
    replay: { engine: ENGINE_VERSION, check: 'stub', input, events } };
}
const counters = { subCrash: 0 };
function stubWeek(state) {
  const prepared = prepareMatch(state);
  const played = prepared.simple ? runMatch(prepared) : stubPlayed(state, prepared, 'main');
  const cup = !cupFixture(state) ? undefined : (() => { const c = prepareMatch(state, { cup: true }); return c.simple ? runMatch(c) : stubPlayed(state, c, 'cup'); })();
  let sub;
  try { sub = prepareSubMatch(state, prepared, played, { cupMin: cup?.hero.min ?? 0 }); }
  catch (e) { if (/empty array/.test(e.message)) { counters.subCrash++; return advanceWeek(state, played, undefined, cup); } throw e; }
  return advanceWeek(state, played, sub ? stubPlayed(state, sub, 'sub') : undefined, cup);
}
const list = (pos) => REQUESTS[pos];
function pickScene(s, how) {
  const scenes = list(s.hero.play.mainPosition);
  if (how === 'one') return scenes[0];
  if (how === 'trait') { const t = scenes.filter((x) => SCENES[x].kind === 'trait' && !s.hero.play.traits.includes(x)); return (t.length ? t : scenes)[0]; }
  if (how === 'request') { try { return prepareMatch(s).request.match; } catch { return scenes[0]; } }
  return scenes[Math.floor(s.round / 6) % scenes.length];
}
const plan = (s, how, intensity) => {
  if (how === 'default') return s.plan ? s : setTraining(s, { scene: list(s.hero.play.mainPosition)[0] });
  const scene = pickScene(s, how);
  return setTraining(s, { scene: Object.hasOwn(SCENES, scene) ? scene : list(s.hero.play.mainPosition)[0], intensity });
};
const pickChoice = (picks, how, n) => (how === 'skip' || how === 'later' ? 'later' : how === 'challenge' && picks.includes('challenge') ? 'challenge' : how === 'mix' ? picks[n % picks.length] : picks[0]);

export function career(seed, policyId, position) {
  const [how, intensity, transfer, talk, arc] = POLICIES[policyId];
  let s = newSuccess(seed, { position });
  s = joinClub(s, s.offers[0].id);
  const rows = [], talks = {}, arcs = {}, save = { checks: 0, diff: 0, maxBytes: 0, errors: [] };
  let retired = null;
  for (let guard = 0; guard < YEARS; guard++) {
    const row = { season: s.season, age: heroAge(s.hero, openingDay(s.season)), level: s.club.level, role: s.club.role, club: s.club.name, pot: s.hero.pot, ovr0: overall(s.hero),
      apps: 0, start: 0, injured: 0, cup: 0, nt: 0, quiet: 0, breakOk: false, traits0: s.hero.play.traits.length };
    // キャンプ3週
    s = plan(setCampFocus(s, CAMP_FOCUS[(s.season - 1) % 3]), how, intensity);
    for (let w = 0; w < 3; w++) {
      const prep = !engine && w === 2 ? prepareCampMatch(s) : null;
      const out = advanceCamp(s, prep ? (prep.simple ? undefined : stubPlayed(s, prep, 'camp')) : undefined);
      s = out.state;
      if (out.camp) row.breakOk = out.camp.success;
    }
    for (let r = 0; r < ROUNDS; r++) {
      s = plan(s, how, intensity);
      const traitsBefore = s.hero.play.traits.length, lv = JSON.stringify(s.hero.traitLv ?? {});
      const out = engine ? advanceWeek(s) : stubWeek(s);
      s = out.state;
      const m = s.matches.at(-1);
      let event = false;
      if (m.hero.min > 0) row.apps++;
      if (m.hero.status === 'start') row.start++;
      if (m.hero.status === 'injured') row.injured++;
      if (out.cup) { row.cup++; event = true; }
      if (out.nt && !out.nt.out) { row.nt++; row.ntTeam = out.nt.team; event = true; }
      if (s.hero.play.traits.length > traitsBefore || JSON.stringify(s.hero.traitLv ?? {}) !== lv) event = true;
      const t = talkOffer(s);
      if (t) {
        event = true; const id = t.topic ?? t.id ?? '?'; talks[id] = (talks[id] ?? 0) + 1;
        const picks = t.choices.filter((c) => c !== 'later');
        s = answerTalk(s, pickChoice(picks, talk, s.hero.talk?.log.length ?? 0)).state;
      }
      const a = arcOffer(s);
      if (a) {
        event = true; arcs[`${a.type}:${a.ep}`] = (arcs[`${a.type}:${a.ep}`] ?? 0) + 1;
        const picks = a.choices.filter((c) => c !== 'later');
        s = answerArc(s, arc === 'later' ? 'later' : arc === 'careful' ? picks.at(-1) : arc === 'mix' ? picks[(a.ep + s.season) % picks.length] : picks[0]).state;
      }
      if (!event) row.quiet++;
      if (r === 19) { // 季の途中の保存→読込→1週進めて一致するか
        try {
          const text = serialize(s), back = deserialize(text);
          save.checks++; save.maxBytes = Math.max(save.maxBytes, text.length);
          const a1 = engine ? null : stubWeek(plan(s, how, intensity)).state, b1 = engine ? null : stubWeek(plan(back, how, intensity)).state;
          if (serialize(back) !== text || (a1 && serialize(a1) !== serialize(b1))) save.diff++;
        } catch (e) { save.errors.push(`${s.season}季: ${e.message}`); }
      }
    }
    row.ovrEnd = overall(s.hero); row.traits = s.hero.play.traits.length; row.traitList = [...s.hero.play.traits].sort().join('+');
    row.rank = standings(s.league, s.seed).find((t) => t.name === s.club.name).rank; row.eval = s.hero.eval;
    s = advanceYear(s);
    const rep = s.report;
    row.offers = rep.retired ? [] : s.transferOffers.map((o) => o.kind);
    row.dismissed = !!rep.dismissed;
    rows.push(row);
    try { const t = serialize(s); save.checks++; save.maxBytes = Math.max(save.maxBytes, t.length); if (serialize(deserialize(t)) !== t) save.diff++; } catch (e) { save.errors.push(`${row.season}季オフ: ${e.message}`); }
    if (rep.retired) { retired = rep.age; break; }
    if (guard + 1 >= YEARS) break;
    if (!rep.dismissed && s.transferOffers.length) {
      const pick = transfer === 'all' ? s.transferOffers[0] : transfer === 'up' ? s.transferOffers.find((o) => o.kind !== 'same') : undefined;
      if (pick) { s = acceptTransfer(s, pick.id); row.moved = pick.kind; } else s = declineTransfers(s);
    }
    if (rep.dismissed) { const o = beginOffers(s); s = joinClub(o, o.offers[0].id); } else s = startCamp(s);
  }
  return { seed, policy: policyId, position: s.hero.play.mainPosition, rows, retired, talks, arcs, save, ntLog: s.hero.nt ? Object.keys(s.hero.nt) : [], caps: s.hero.nt };
}

const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN);
const f = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const t0 = Date.now(), ids = Object.keys(POLICIES), results = [], errors = [];
for (let i = 0; i < N; i++) {
  // 同じ種・ポジションに6つの選び方を順に当てる（対で比べる）
  const k = Math.floor(i / ids.length), seed = from + k, policy = ids[i % ids.length], position = HERO_POSITIONS[k % HERO_POSITIONS.length];
  try { results.push(career(seed, engine ? arg('policy', 'watanabe') : policy, position)); }
  catch (e) { errors.push({ seed, policy, position, error: e.message, at: e.stack.split('\n')[1]?.trim() }); }
  if (engine || i % 12 === 11) process.stderr.write(`[${Math.round((Date.now() - t0) / 1000)}s] ${i + 1}/${N}\n`);
}
const peak = (c) => Math.max(...c.rows.map((r) => r.ovrEnd)), top = (c) => Math.max(...c.rows.map((r) => r.level));
const lvName = { 1: 'J3', 2: 'J2', 3: 'J1' };
const group = (title, key) => {
  console.log(`\n[${title}] | 人数 | 最高総合力 | J1到達% | J1で過ごした季 | 代表出場の季 | 季数 | 出場% | 特性`);
  const g = {};
  for (const c of results) (g[key(c)] ??= []).push(c);
  for (const [k, cs] of Object.entries(g)) console.log(`  ${k} | ${cs.length} | ${f(mean(cs.map(peak)))} | ${f(100 * cs.filter((c) => top(c) === 3).length / cs.length, 0)} | ${f(mean(cs.map((c) => c.rows.filter((r) => r.level === 3).length)))} | ${f(mean(cs.map((c) => c.rows.filter((r) => r.nt).length)))} | ${f(mean(cs.map((c) => c.rows.length)))} | ${f(100 * mean(cs.map((c) => c.rows.reduce((n, r) => n + r.apps, 0) / (c.rows.length * ROUNDS))), 0)} | ${f(mean(cs.map((c) => c.rows.at(-1).traits)))}`);
};
const paired = {};
for (const c of results) (paired[c.seed] ??= {})[c.policy] = c;
console.log(`サクセス長期 / エンジンv${ENGINE_VERSION} / ${engine ? '実エンジン' : '簡易版'} / ${results.length}人（例外 ${errors.length}） / ${Math.round((Date.now() - t0) / 1000)}秒`);
for (const e of errors.slice(0, 8)) console.log('  例外', JSON.stringify(e));
group('選び方', (c) => c.policy);
group('ポジション', (c) => c.position);
console.log(`\n[同じ種どうし] 最高総合力の差(選び方の最大−最小) 平均 ${f(mean(Object.values(paired).map((p) => { const v = Object.values(p).map(peak); return Math.max(...v) - Math.min(...v); })))}。無難との差: ${ids.slice(1).map((id) => `${id} ${f(mean(Object.values(paired).filter((p) => p[id] && p[ids[0]]).map((p) => peak(p[id]) - peak(p[ids[0]]))))}`).join(' ')}`);
const rows = results.flatMap((c) => c.rows);
const byAge = {};
for (const r of rows) (byAge[r.age] ??= []).push(r);
console.log('\n[年齢] 総合力(季末)/1季の伸び/J1の割合%/飛躍%/出場%: ' + Object.entries(byAge).map(([a, rs]) => `${a}:${f(mean(rs.map((r) => r.ovrEnd)), 0)}/${f(mean(rs.map((r) => r.ovrEnd - r.ovr0)))}/${f(100 * rs.filter((r) => r.level === 3).length / rs.length, 0)}/${f(100 * rs.filter((r) => r.breakOk).length / rs.length, 0)}/${f(100 * mean(rs.map((r) => r.apps)) / ROUNDS, 0)}`).join(' '));
const paths = results.map((c) => c.rows.map((r) => lvName[r.level]).filter((v, i, a) => v !== a[i - 1]).join('>'));
const count = (a) => Object.entries(a.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})).sort((x, y) => y[1] - x[1]);
console.log(`\n[段の道筋] ${count(paths).slice(0, 8).map(([k, v]) => `${k} ${v}人`).join(' / ')}`);
console.log(`[最初の段] ${count(results.map((c) => lvName[c.rows[0].level])).join(' ')}  [最高の段] ${count(results.map((c) => lvName[top(c)])).join(' ')}`);
console.log(`[到達点] 最高総合力の分布: ${count(results.map((c) => `${Math.floor(peak(c) / 10) * 10}台`)).sort().map((x) => x.join(':')).join(' ')}  潜在との差(最高時): ${f(mean(results.map((c) => c.rows[0].pot - peak(c))))}`);
console.log(`[引退年齢] ${count(results.map((c) => c.retired ?? '未')).sort().map((x) => x.join(':')).join(' ')}`);
const caps = results.filter((c) => c.rows.some((r) => r.nt));
console.log(`[代表] 出場あり ${caps.length}/${results.length}人。チーム別の季: ${count(rows.filter((r) => r.nt).map((r) => r.ntTeam)).join(' ')}`);
console.log(`[クラブ] 種類 ${new Set(rows.map((r) => r.club)).size}。解雇 ${rows.filter((r) => r.dismissed).length}回・移籍 ${rows.filter((r) => r.moved).length}回・オファーが来た季 ${rows.filter((r) => r.offers.length).length}/${rows.length}`);
console.log(`[静かな週] 出来事（カップ・代表・面談・続きもの・特性）が無い週: ${f(100 * mean(rows.map((r) => r.quiet)) / ROUNDS, 0)}%。33歳以上 ${f(100 * mean(rows.filter((r) => r.age >= 33).map((r) => r.quiet)) / ROUNDS, 0)}%`);
const sumObj = (k) => results.reduce((m, c) => { for (const [a, b] of Object.entries(c[k])) m[a] = (m[a] ?? 0) + b; return m; }, {});
console.log(`[面談の話題/人] ${Object.entries(sumObj('talks')).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${f(v / results.length)}`).join(' / ')}`);
console.log(`[続きもの/人] ${Object.entries(sumObj('arcs')).sort().map(([k, v]) => `${k} ${f(v / results.length)}`).join(' / ')}`);
console.log(`[特性3つ] 揃った季の中央: ${(() => { const a = results.map((c) => c.rows.find((r) => r.traits >= 3)?.season).filter(Boolean).sort((x, y) => x - y); return `${a[a.length >> 1] ?? '-'}季目（${a.length}/${results.length}人）`; })()}。組の上位: ${count(results.map((c) => c.rows.at(-1).traitList || 'なし')).slice(0, 5).map((x) => x.join(':')).join(' ')}（${new Set(results.map((c) => c.rows.at(-1).traitList)).size}通り）`);
console.log(`[保存] 確認 ${results.reduce((n, c) => n + c.save.checks, 0)}回・不一致 ${results.reduce((n, c) => n + c.save.diff, 0)}・エラー ${results.reduce((n, c) => n + c.save.errors.length, 0)} ${results.flatMap((c) => c.save.errors).slice(0, 3).join(' / ')}。最大 ${f(Math.max(...results.map((c) => c.save.maxBytes)) / 1024, 0)}KB`);
console.log(`[サブ組の相手が組めない] ${counters.subCrash}回`);
const out = arg('json', null);
if (out) writeFileSync(out, JSON.stringify({ results, errors }));

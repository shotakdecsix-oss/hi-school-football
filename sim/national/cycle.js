// B23 D-5: 4年周期の進行。サクセスの状態は知らない（試合の準備は sim/success/nationalMatch.js）。
// 周期 = 1〜4年。各年に親善の窓が3つ（1窓 = NT.games 試合）。年1〜3の最初の窓は W杯予選（日本＋アジアの3か国の総当たり2回戦 = 日本6試合・上位2か国が出場）。
// 年2の最後にアジアカップ、年4の最後に W杯（予選を勝ち抜いたときだけ）。大会の組み合わせ・結果は cup.js（B65）をそのまま使う。
// 保存（hsf-national 版1の任意項目）: run = 進行中の記録 { cur: 今の窓の試合, qual: 予選の日本の試合, cup: 今の大会の日本の試合, fr: 親善の[勝,分,負], ac, wc }・history = 終えた周期の成績。
// 試合の記録 { score: [日本, 相手], pk: [日本, 相手] | null }。結果は「遊んだ試合」でも「簡易」でも同じ形（同じ式で毎回同じ結果になる）。
import { NATIONS } from '../../data/nations.js';
import { NT, NT_NATIONS } from './consts.js';
import { ntStrength, nationGap, ntOpponents } from './call.js';
import { ntCupBracket, ntCupResult, pkOf } from './cup.js';
import { simpleScore } from './score.js';
import { squadStrength } from './roster.js';
import { NP, rand } from './rng.js';
import { assertNational, squadPool } from './save.js';
import { squadProblem, autoCall } from './squad.js';

export const YEARS = 4, WINDOWS = NT.windows.length, QUAL_GAMES = 6, QUAL_PLACES = 2, GAMES_MAX = 8;
// 周期の進行表。step はこの配列の番号（14 = 周期の終わり）
export const TIMELINE = (() => {
  const t = [];
  for (let year = 1; year <= YEARS; year++) {
    for (let w = 0; w < WINDOWS; w++) t.push({ kind: year <= 3 && w === 0 ? 'qual' : 'friendly', year, w });
    if (year === 2) t.push({ kind: 'ac', year });
    if (year === 4) t.push({ kind: 'wc', year });
  }
  return t;
})();
export const CUP_OF = { ac: 'ac', wc: 'wc' };
const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
const cs = (n) => ntStrength('a') + nationGap(n, 'a'); // 相手国の強さ
export const emptyRun = () => ({ cur: [], qual: [], cup: [], fr: [0, 0, 0], ac: null, wc: null });
export const runOf = (state) => ({ ...emptyRun(), ...state.run });
export const seasonOf = (state, year) => (state.cycle.no - 1) * YEARS + year; // 乱数の鍵に使う通し年

export function currentStep(state) {
  const i = state.cycle.step;
  if (i >= TIMELINE.length) return null;
  const t = TIMELINE[i];
  return { ...t, i, season: seasonOf(state, t.year), window: (t.year - 1) * WINDOWS + (t.w ?? 0) };
}
// ── 招集（窓・大会の直前に都度選ぶ。SHO 2026-12-12）──
// state.calls['周期:段'] = その窓・大会の名簿（選手ID）。state.squad = 直近に使った名簿（旧セーブはこれだけ）。
// 招集していない窓・大会を簡易で進める（または旧セーブ）ときは、前回の名簿をそのまま使う。その条件（W杯26人など）に合わなければ「おまかせ」。
export const callKey = (state) => `${state.cycle.no}:${state.cycle.step}`;
export const callKind = (state) => currentStep(state)?.kind ?? 'friendly';
export const callMade = (state) => !!state.calls?.[callKey(state)];
// 招集をやり直せるのは、その窓・大会の最初の試合の前まで
export const canCall = (state) => !!currentStep(state) && state.phase !== 'start' && runOf(state).cur.length === 0 && runOf(state).cup.length === 0;
export function carriedCall(state) {
  const kind = callKind(state);
  return state.squad && !squadProblem(state.pool, state.squad, kind) ? [...state.squad] : autoCall(state.pool, kind);
}
export const rosterIds = (state) => state.calls?.[callKey(state)] ?? carriedCall(state);
// 招集を確定する（この窓・大会の最初の試合の前だけ。条件に合わなければ例外）
export function confirmCall(state, ids) {
  if (!canCall(state)) throw new Error('いまは招集できません（この窓の試合が始まっています）');
  const problem = squadProblem(state.pool, ids, callKind(state));
  if (problem) throw new Error(problem);
  return assertNational({ ...structuredClone(state), squad: [...ids], calls: { ...state.calls, [callKey(state)]: [...ids] } });
}
export const ownStrength = (state) => {
  const byIdp = new Map(squadPool(state).map((p) => [p.id, p]));
  return squadStrength(rosterIds(state).map((id) => byIdp.get(id)));
};

// ── W杯予選の組 ──
// アジアの国（日本以外）を強さで3つの帯（上位6・次の8・残り）に分け、各帯から1か国
export function qualGroup(seed, cycleNo) {
  const afc = NT_NATIONS.filter((n) => n.conf === 'AFC').sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1));
  return [afc.slice(0, 6), afc.slice(6, 14), afc.slice(14)].map((band, i) => band[rand(seed, NP.ntCup, `q:${cycleNo}`, 900 + i, 0, band.length - 1)]);
}
// 順位表（日本の r 試合目までの結果）。日本の r 試合目の裏で、残りの2か国が戦う
export function qualTable(state) {
  const run = runOf(state), group = qualGroup(state.seed, state.cycle.no), rows = new Map(['jpn', ...group.map((g) => g.id)].map((id) => [id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  const add = (a, b, x, y) => { for (const [id, f, g] of [[a, x, y], [b, y, x]]) { const t = rows.get(id); t.p++; t.gf += f; t.ga += g; if (f > g) { t.w++; t.pts += 3; } else if (f === g) { t.d++; t.pts++; } else t.l++; } };
  run.qual.forEach((g, r) => {
    const foe = group[r % 3], others = [group[(r + 1) % 3], group[(r + 2) % 3]];
    add('jpn', foe.id, g.score[0], g.score[1]);
    const s = simpleScore(state.seed, `q${state.cycle.no}:o${r}`, cs(others[0]), cs(others[1]));
    add(others[0].id, others[1].id, s[0], s[1]);
  });
  const key = (t) => rand(state.seed, NP.ntCup, `q:${state.cycle.no}`, 950 + [...rows.keys()].indexOf(t.id), 0, 99999);
  const table = [...rows.values()].map((t) => ({ ...t, r: key(t) })).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.r - b.r).map(({ r, ...t }, i) => ({ ...t, rank: i + 1, name: t.id === 'jpn' ? '日本' : byId[t.id].name }));
  const done = run.qual.length >= QUAL_GAMES, me = table.find((t) => t.id === 'jpn');
  return { table, done, rank: me.rank, pts: me.pts, ok: done ? me.rank <= QUAL_PLACES : null };
}
export const qualified = (state) => qualTable(state).ok === true;

// ── 進行 ──
export function cupView(state) {
  const info = currentStep(state), id = info && CUP_OF[info.kind];
  return id ? ntCupBracket(state.seed, info.season, id, runOf(state).cup, false) : null;
}
// 次に戦う試合（無ければ null）。{ k: 窓・大会の中の番号, opp: 国ID, name, gap, color, ko, label }
export function nextGame(state) {
  const info = currentStep(state);
  if (!info) return null;
  const run = runOf(state), view = (nation, extra) => ({ opp: nation.id, name: nation.name, gap: nationGap(nation, 'a'), color: [...nation.color], ko: false, ...extra });
  if (info.kind === 'friendly') {
    const k = run.cur.length, o = ntOpponents({ seed: state.seed, season: info.season, window: info.window, team: 'a' })[k];
    return k < NT.games ? { k, opp: o.code, name: o.name, gap: o.gap, color: o.color, ko: false, label: 'friendly' } : null;
  }
  if (info.kind === 'qual') {
    const k = run.cur.length, nation = qualGroup(state.seed, state.cycle.no)[run.qual.length % 3];
    return k < NT.games && run.qual.length < QUAL_GAMES ? view(nation, { k, label: 'qual' }) : null;
  }
  const b = cupView(state);
  return b.next ? view(byId[b.next.opp], { k: b.next.k, ko: b.next.ko, label: info.kind, stage: b.next.stage }) : null;
}
const okGame = (g) => g && Array.isArray(g.score) && g.score.length === 2 && g.score.every((v) => Number.isInteger(v) && v >= 0 && v <= 99) &&
  (g.pk == null || (Array.isArray(g.pk) && g.pk.length === 2 && g.pk.every((v) => Number.isInteger(v) && v >= 0 && v <= 99) && g.pk[0] !== g.pk[1]));
// 試合の結果を反映した新しい状態。ko の同点は PK が要る
export function applyGame(state, game) {
  const info = currentStep(state), ng = nextGame(state);
  if (!info || !ng) throw new Error('いま進められる試合がありません');
  if (!okGame(game)) throw new Error('試合の結果が不正です');
  const g = { score: [...game.score], pk: game.pk ? [...game.pk] : null };
  if (!ng.ko) g.pk = null;
  else if (g.score[0] === g.score[1] && !g.pk) throw new Error('同点のままです（決着していません）');
  const next = structuredClone(state), run = (next.run = runOf(next));
  const ids = rosterIds(state); // この窓・大会の名簿（招集していなければ前回のまま）を記録に残す
  next.squad = [...ids]; next.calls = { ...next.calls, [callKey(state)]: ids };
  let done;
  if (info.kind === 'friendly' || info.kind === 'qual') {
    run.cur.push(g);
    if (info.kind === 'qual') run.qual.push(g);
    else run.fr[g.score[0] > g.score[1] ? 0 : g.score[0] === g.score[1] ? 1 : 2]++;
    done = run.cur.length >= NT.games;
  } else {
    run.cup.push(g);
    const b = ntCupBracket(next.seed, info.season, CUP_OF[info.kind], run.cup, false);
    done = !b.next || run.cup.length >= GAMES_MAX;
    if (done) run[info.kind] = ntCupResult(b) ?? 0;
  }
  if (done) { next.cycle.step++; run.cur = []; run.cup = []; }
  return settle(next);
}
// 次の段階へ: 出場できなかった W杯を飛ばし、周期が終われば記録して phase を変える
function settle(state) {
  const run = state.run;
  for (;;) {
    const info = currentStep(state);
    if (!info) break;
    if (info.kind === 'wc' && !qualified(state)) { run.wc = -1; state.cycle.step++; continue; }
    break;
  }
  const info = currentStep(state);
  if (!info) {
    if (state.phase !== 'cycleEnd') {
      const q = qualTable(state);
      state.history = [...state.history, { cycle: state.cycle.no, fr: [...run.fr], qual: { rank: q.rank, pts: q.pts, ok: q.ok === true }, ac: run.ac, wc: run.wc }];
    }
    state.phase = 'cycleEnd';
  } else state.phase = info.kind === 'ac' || info.kind === 'wc' ? 'cup' : 'window';
  return assertNational(state);
}
// 周期を始める（名簿を確定したあと）
export function beginCycle(state) {
  if (!state.squad) throw new Error('先に招集を確定してください');
  if (state.phase !== 'start') throw new Error('すでに始まっています');
  return settle({ ...structuredClone(state), run: emptyRun(), calls: { ...state.calls, [`${state.cycle.no}:0`]: [...state.squad] } });
}
export function startNextCycle(state) {
  if (state.phase !== 'cycleEnd') throw new Error('周期がまだ終わっていません');
  if (state.cycle.no >= 99) throw new Error('これ以上は続けられません');
  return settle({ ...structuredClone(state), cycle: { no: state.cycle.no + 1, step: 0 }, run: emptyRun() });
}
// 簡易の1試合（名簿の強さ vs 相手国の強さ。式は B65 と同じ simpleScore）
export function simGame(state, strength = ownStrength(state)) {
  const info = currentStep(state), ng = nextGame(state), run = runOf(state);
  const key = `${info.season}:cyc:${info.kind}:${info.i}:${ng.k}:${run.qual.length}`;
  const score = simpleScore(state.seed, key, strength, cs(byId[ng.opp]));
  return { score, pk: ng.ko ? pkOf(state.seed, info.season, 'cyc', key, score) : null };
}
// 今の窓・大会を、残りの試合ぜんぶ簡易の結果で進める。strength は試験用（省くと名簿の強さ）
export function simStep(state, strength) {
  const at = state.cycle.step, s = strength ?? ownStrength(state);
  let next = state;
  while (next.cycle.step === at && next.phase !== 'cycleEnd') next = applyGame(next, simGame(next, s));
  return next;
}
export function simCycle(state, strength) {
  let next = state;
  while (next.phase !== 'cycleEnd') next = simStep(next, strength);
  return next;
}

// B23 D-5: 4年周期の進行。サクセスの状態は知らない（試合の準備は sim/success/nationalMatch.js）。
// 周期 = 1〜4年。各年に窓が3つ（1窓 = NT.games 試合）。年2の最後にアジアカップ、年4の最後に W杯。大会の組み合わせ・結果は cup.js（B65）をそのまま使う。
// W杯予選（B23 E-1・docs/design/B23_予選形式.md の B案）: 2次（4か国・6試合）→ 3次（6か国・10試合）。どちらも上位2か国が通過。
//   2次 = 年1の窓2・3と年2の窓1、3次 = 年2の窓2・3と年3の窓1〜3、残りは親善。2次を落ちると 3次の窓は親善に戻り、アジアカップと W杯は不出場。
// 保存（hsf-national 版1の任意項目）: run = 進行中の記録 { cur: 今の窓の試合, qual: 予選の日本の試合（2次6 → 3次10の順）, cup: 今の大会の日本の試合, fr: 親善の[勝,分,負], ac, wc, fmt: 2 }
//   history = 終えた周期の成績（qual = 最後に戦った予選の段の結果・q2 = 2次の結果）。
//   fmt の無い run は暫定案（1段・6試合）のセーブ。その周期だけ旧い決まりのまま最後まで進め、次の周期から今の形になる。
// 試合の記録 { score: [日本, 相手], pk: [日本, 相手] | null }。結果は「遊んだ試合」でも「簡易」でも同じ形（同じ式で毎回同じ結果になる）。
import { NATIONS } from '../../data/nations.js';
import { NT, NT_NATIONS } from './consts.js';
import { ntStrength, nationGap, nationTarget, ntOpponents } from './call.js';
import { ntCupBracket, ntCupResult, pkOf } from './cup.js';
import { simpleScore } from './score.js';
import { squadStrength } from './roster.js';
import { NP, rand } from './rng.js';
import { assertNational, squadPool } from './save.js';
import { squadProblem, autoCall } from './squad.js';
import { withSeriesForm } from './form.js';

export const YEARS = 4, WINDOWS = NT.windows.length, QUAL2_GAMES = 6, QUAL3_GAMES = 10, QUAL_GAMES = QUAL2_GAMES + QUAL3_GAMES, QUAL_PLACES = 2, GAMES_MAX = 8;
// 予選の nextGame().gap の倍率（SHO 2026-12-12）。順位表の他国どうしの結果は nationTarget を使う（2026-12-25）
export const QUAL_GAP_K = 3, FMT = 2;
// 周期の進行表。step はこの配列の番号（14 = 周期の終わり）。plan は年ごとの窓の中身（0 = 親善・2/3 = 予選の段・1 = 暫定案の予選）
const timeline = (plan) => {
  const t = [];
  for (let year = 1; year <= YEARS; year++) {
    for (let w = 0; w < WINDOWS; w++) {
      const stage = plan[year - 1][w];
      t.push(stage === 0 ? { kind: 'friendly', year, w } : { kind: 'qual', year, w, stage });
    }
    if (year === 2) t.push({ kind: 'ac', year });
    if (year === 4) t.push({ kind: 'wc', year });
  }
  return t;
};
export const TIMELINE = timeline([[0, 2, 2], [2, 3, 3], [3, 3, 3], [0, 0, 0]]);
const LEGACY_TIMELINE = timeline([[1, 0, 0], [1, 0, 0], [1, 0, 0], [0, 0, 0]]); // fmt の無いセーブ用
export const CUP_OF = { ac: 'ac', wc: 'wc' };
const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
const blankRun = () => ({ cur: [], qual: [], cup: [], fr: [0, 0, 0], ac: null, wc: null });
export const emptyRun = () => ({ ...blankRun(), fmt: FMT });
export const runOf = (state) => (state.run ? { ...blankRun(), ...state.run } : emptyRun());
export const isLegacy = (state) => !!state.run && state.run.fmt === undefined;
// この状態での進行表（2次を落ちたら 3次の窓は親善）
export function timelineOf(state) {
  if (isLegacy(state)) return LEGACY_TIMELINE;
  if (!q2Failed(state)) return TIMELINE;
  return TIMELINE.map((t) => (t.stage === 3 ? { kind: 'friendly', year: t.year, w: t.w } : t));
}
export const seasonOf = (state, year) => (state.cycle.no - 1) * YEARS + year; // 乱数の鍵に使う通し年

export function currentStep(state) {
  const i = state.cycle.step;
  if (i >= TIMELINE.length) return null;
  const t = timelineOf(state)[i];
  return { ...t, i, season: seasonOf(state, t.year), window: (t.year - 1) * WINDOWS + (t.w ?? 0) };
}
// ── 招集（窓・大会の直前に都度選ぶ。SHO 2026-12-12）──
// state.calls['周期:段'] = その窓・大会の名簿（選手ID）。state.squad = 直近に使った名簿（旧セーブはこれだけ）。
// 招集していない窓・大会を簡易で進める（または旧セーブ）ときは、前回の名簿をそのまま使う。その条件（W杯26人など）に合わなければ「おまかせ」。
export const callKey = (state) => `${state.cycle.no}:${state.cycle.step}`;
export const formContext = (state) => ({ seed: state.seed, key: callKey(state) });
export const seriesPlayers = (state, players) => withSeriesForm(players, state.seed, callKey(state));
export const callKind = (state) => currentStep(state)?.kind ?? 'friendly';
export const callMade = (state) => !!state.calls?.[callKey(state)];
// 招集をやり直せるのは、その窓・大会の最初の試合の前まで
export const canCall = (state) => !!currentStep(state) && state.phase !== 'start' && runOf(state).cur.length === 0 && runOf(state).cup.length === 0;
export function carriedCall(state) {
  const kind = callKind(state);
  return state.squad && !squadProblem(state.pool, state.squad, kind) ? [...state.squad] : autoCall(state.pool, kind, formContext(state), state.squad);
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
// 抽選のポット（stage 2・3 は日本以外の AFC を強さ順に並べて切る。1か国ずつ引く）。stage 0 は暫定案
const POTS = {
  0: [[0, 6], [6, 14], [14]],
  2: [[8, 14], [14, 20], [20]], // 上位8は日本の組に入らない
  3: [[0, 3], [3, 6], [6, 9], [9, 13], [13, 17]],
};
// out = 組に入れない国のID（3次: 2次で敗退した国）。引いた国が out なら、同じ帯の残りから引き直す（ほかの枠は変わらない）
export function qualGroup(seed, cycleNo, stage = 2, out = []) {
  const afc = NT_NATIONS.filter((n) => n.conf === 'AFC').sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1));
  const key = stage === 0 ? `q:${cycleNo}` : `q${stage}:${cycleNo}`;
  return POTS[stage].map(([from, to], i) => {
    const band = afc.slice(from, to), pick = band[rand(seed, NP.ntCup, key, 900 + i, 0, band.length - 1)];
    if (!out.includes(pick.id)) return pick;
    const rest = band.filter((n) => !out.includes(n.id));
    return rest[rand(seed, NP.ntCup, `q${stage}r:${cycleNo}`, 900 + i, 0, rest.length - 1)];
  });
}
// この状態の組。3次は、2次の日本の組で敗退した国（3・4位）を除く（SHO 2026-12-12）
export function groupOf(state, stage) {
  const out = stage === 3 && runOf(state).qual.length >= QUAL2_GAMES ? qualTable(state, 2).table.filter((t) => t.id !== 'jpn' && t.rank > QUAL_PLACES).map((t) => t.id) : [];
  return qualGroup(state.seed, state.cycle.no, stage, out);
}
export const qualGap = (nation, stage) => (stage === 0 ? nationGap(nation, 'a') : Math.round(nationGap(nation, 'a') * QUAL_GAP_K * 10) / 10);
// 段ごとの日本の試合の記録（run.qual は 2次 → 3次の順）
const stageGames = (run, stage) => (stage === 2 ? run.qual.slice(0, QUAL2_GAMES) : stage === 3 ? run.qual.slice(QUAL2_GAMES) : run.qual);
const stageTotal = (stage) => (stage === 3 ? QUAL3_GAMES : QUAL2_GAMES);
// 2次を終えて落ちているか
const q2Failed = (state) => runOf(state).qual.length >= QUAL2_GAMES && qualTable(state, 2).ok === false;
export const qualStage = (state) => (isLegacy(state) ? 0 : runOf(state).qual.length >= QUAL2_GAMES && !q2Failed(state) ? 3 : 2);
// 順位表（日本の r 試合目までの結果）。日本の r 試合目の裏で、残りの国どうしが戦う（結果は種・周期・段・節だけで決まる）
export function qualTable(state, stage = qualStage(state)) {
  const run = runOf(state), no = state.cycle.no, group = groupOf(state, stage), m = group.length;
  const ids = ['jpn', ...group.map((g) => g.id)], rows = new Map(ids.map((id) => [id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  const add = (a, b, x, y) => { for (const [id, f, g] of [[a, x, y], [b, y, x]]) { const t = rows.get(id); t.p++; t.gf += f; t.ga += g; if (f > g) { t.w++; t.pts += 3; } else if (f === g) { t.d++; t.pts++; } else t.l++; } };
  const strength = (n) => nationTarget(n.a), played = stageGames(run, stage); // 他国どうしは遊ぶ試合と同じ物差し（SHO 2026-12-25。予選だけの3倍はやめた）
  let round = [];
  played.forEach((g, r) => {
    const foe = group[r % m];
    add('jpn', foe.id, g.score[0], g.score[1]);
    round = [{ a: 'jpn', b: foe.id, score: g.score }];
    for (let d = 1; d <= (m - 1) / 2; d++) {
      const a = group[(r + d) % m], b = group[(r + m - d) % m];
      const key = stage === 0 ? `q${no}:o${r}` : `q${no}:s${stage}:o${r}:${d}`;
      const s = simpleScore(state.seed, key, strength(a), strength(b));
      add(a.id, b.id, s[0], s[1]);
      round.push({ a: a.id, b: b.id, score: s });
    }
  });
  const lot = (t) => rand(state.seed, NP.ntCup, stage === 0 ? `q:${no}` : `q${stage}:${no}`, 950 + ids.indexOf(t.id), 0, 99999);
  const nameOf = (id) => (id === 'jpn' ? '日本' : byId[id].name);
  const table = [...rows.values()].map((t) => ({ ...t, r: lot(t) })).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.r - b.r)
    .map(({ r, ...t }, i) => ({ ...t, rank: i + 1, name: nameOf(t.id) }));
  const done = played.length >= stageTotal(stage), me = table.find((t) => t.id === 'jpn');
  return { stage, table, done, rank: me.rank, pts: me.pts, ok: done ? me.rank <= QUAL_PLACES : null, matchday: played.length,
    round: round.map((x) => ({ a: nameOf(x.a), b: nameOf(x.b), score: [...x.score] })) };
}
// W杯の出場（予選の最後の段を通過）・アジアカップの出場（2次を通過）
export const qualified = (state) => qualTable(state, isLegacy(state) ? 0 : 3).ok === true;
export const acQualified = (state) => isLegacy(state) || qualTable(state, 2).ok === true;

// ── 進行 ──
export function cupView(state) {
  const info = currentStep(state), id = info && CUP_OF[info.kind];
  return id ? ntCupBracket(state.seed, info.season, id, runOf(state).cup, false) : null;
}
// 次に戦う試合（無ければ null）。{ k: 窓・大会の中の番号, opp: 国ID, name, gap, color, ko, label }
export function nextGame(state) {
  const info = currentStep(state);
  if (!info) return null;
  const run = runOf(state), view = (nation, extra) => ({ opp: nation.id, name: nation.name, gap: nationGap(nation, 'a'), color: [...nation.color], ko: false, season: info.season, ...extra });
  if (info.kind === 'friendly') {
    const k = run.cur.length, o = ntOpponents({ seed: state.seed, season: info.season, window: info.window, team: 'a' })[k];
    return k < NT.games ? { k, opp: o.code, name: o.name, gap: o.gap, color: o.color, ko: false, season: info.season, label: 'friendly' } : null;
  }
  if (info.kind === 'qual') {
    const k = run.cur.length, stage = isLegacy(state) ? 0 : info.stage, played = stageGames(run, stage).length;
    if (k >= NT.games || played >= stageTotal(stage)) return null;
    const group = groupOf(state, stage), nation = group[played % group.length];
    // 予選の相手は周期の中で同じ顔ぶれ（季は周期の1年目に固定。名簿と名前の両方に使う）
    return view(nation, { k, label: 'qual', gap: qualGap(nation, stage), season: stage === 0 ? info.season : seasonOf(state, 1) });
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
    if (info.kind === 'ac' && !acQualified(state)) { run.ac = -1; state.cycle.step++; continue; }
    break;
  }
  const info = currentStep(state);
  if (!info) {
    if (state.phase !== 'cycleEnd') {
      const brief = (t) => ({ rank: t.rank, pts: t.pts, ok: t.ok === true });
      const legacy = isLegacy(state), q2 = legacy ? null : qualTable(state, 2), last = legacy ? qualTable(state, 0) : q2.ok ? qualTable(state, 3) : q2;
      const qual = { ...brief(last), ok: qualified(state) };
      state.history = [...state.history, { cycle: state.cycle.no, fr: [...run.fr], qual, ...(q2 ? { q2: brief(q2) } : {}), ac: run.ac, wc: run.wc }];
    }
    state.phase = 'cycleEnd';
  } else state.phase = info.kind === 'ac' || info.kind === 'wc' ? 'cup' : 'window';
  return assertNational(state);
}
// 大会の他国どうしの結果は保存せず毎回計算する。式が変わると、進行中の大会で日本の次の試合が無くなることがあるので、読み込み時にその大会を締める
export function repairState(state) {
  if (state.phase !== 'cup') return state;
  const info = currentStep(state), next = structuredClone(state), run = (next.run = runOf(next));
  if (!run.cup.length) { const s = settle(next); return s.cycle.step === state.cycle.step ? state : s; } // まだ1試合もしていない: 出場できなくなっていれば飛ばす
  const b = cupView(state);
  if (b.next) return state;
  run[info.kind] = ntCupResult(b) ?? 0; run.cup = []; next.cycle.step++;
  return settle(next);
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
  const score = simpleScore(state.seed, key, strength, ntStrength('a') + ng.gap);
  return { score, pk: ng.ko ? pkOf(state.seed, info.season, 'cyc', key, score) : null };
}
// onResult は表示用。計算に使った試合前の状態と、反映済みの試合結果を渡す。
export function simOne(state, strength, onResult) {
  const game = simGame(state, strength);
  const next = applyGame(state, game);
  onResult?.(state, game);
  return next;
}
// 今の窓・大会を、残りの試合ぜんぶ簡易の結果で進める。strength は試験用（省くと名簿の強さ）
export function simStep(state, strength, onResult) {
  const at = state.cycle.step, s = strength ?? ownStrength(state);
  let next = state;
  while (next.cycle.step === at && next.phase !== 'cycleEnd') next = simOne(next, s, onResult);
  return next;
}
export function simCycle(state, strength, onResult) {
  let next = state;
  while (next.phase !== 'cycleEnd') next = simStep(next, strength, onResult);
  return next;
}

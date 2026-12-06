// 代表の大会（B65 N-3）: ワールドカップ・アジアカップ・U-23アジアカップ・U-20ワールドカップ。オフ（年度更新のあと・キャンプの前）に出る。数値は consts.js の NT_CUPS。
// 保存するのは、主人公が呼ばれた大会の日本の試合の記録（hero.nt.cup.res）だけ。出場国・組み合わせ・他国どうしの結果は、シード・季・大会から毎回同じに決まる（cup.js と同じ作り）。
// hero.nt.cup = { id, season, team, first(0/1), res: [{ score: [日本, 相手], pk: [日本, 相手] | null, min, goals, rating }…日本の試合の順], done(0/1) }
// hero.nt.cups = [{ season, id, team, r（NT_CUP_RESULT の番号）, apps, goals }…最大 NT_CUP_LOG 件]（終わった大会の成績）
// season は大会の年（終えた季 s）。オフの画面の state.season は s + 1。呼ばれなかった大会は「見るだけ」（結果は同じ式で毎回出し、保存しない）。
import { NATIONS } from '../../data/nations.js';
import { RULES } from '../../data/rules.js';
import { NT_CUPS, NT_CUP_CYCLE, NT_CUP_RESULT, NT_KO_NAMES, NT_TEAMS, NT_ORDER, NT_KIT, NT_STYLE, NT_CUP_LOG, CUPS, GAUGE_FRUIT } from './consts.js';
import { ntStrength, nationGap, ntStart, ntLine, ntEligible, callRate, recentForm, } from './ntCall.js';
import { emptyNt } from './nt.js';
import { ntSquad, ntGameOf, nationStyle } from './ntMatch.js';
import { simpleScore } from './league.js';
import { createTeammates } from './club.js';
import { openingDay } from './days.js';
import { selectLineup } from './lineup.js';
import { matchInput, inputTeam } from './matchInput.js';
import { defaultInstr, checkInstr, centralSlot } from './practice.js';
import { matchRequest } from './request.js';
import { HERO_ID, overall } from './player.js';
import { injured } from '../injuries.js';
import { matchInjuries } from '../matchEvents.js';
import { ntCupExperience, ntCupFatigue, ntCupHurt } from './week.js';
import { addGauge } from './practice.js';
import { P, rand } from './rng.js';

const GAMES_MAX = 8;
const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
export const ntCupIds = (s) => NT_CUP_CYCLE[((s % 4) + 4) % 4];
const koRules = () => ({ ...RULES.league, ...CUPS.emperor.rules });

// ── 組み合わせと結果（純関数） ──
// 出場国（表の行）。quota の地域枠を強さ（表の値 ± 6）の上位から取り、足りない分は残りの上位。日本は必ず入る
export function ntCupField(seed, season, id) {
  const cup = NT_CUPS[id], key = `${season}:${id}`;
  const rows = NATIONS.map((n, i) => ({ n, k: n[cup.team] + (n.id === 'jpn' ? 0 : rand(seed, P.ntCup, key, 100 + i, -6, 6)) }));
  const order = (a, b) => b.k - a.k || (a.n.id < b.n.id ? -1 : 1), chosen = new Map();
  for (const [conf, q] of Object.entries(cup.quota)) for (const r of rows.filter((x) => x.n.conf === conf).sort(order).slice(0, q)) chosen.set(r.n.id, r);
  for (const r of rows.filter((x) => !chosen.has(x.n.id)).sort(order)) { if (chosen.size >= cup.size) break; chosen.set(r.n.id, r); }
  if (!chosen.has('jpn')) {
    const low = [...chosen.values()].sort(order).at(-1);
    chosen.delete(low.n.id); chosen.set('jpn', rows.find((x) => x.n.id === 'jpn'));
  }
  return [...chosen.values()].sort(order).map((r) => r.n);
}
// 組分け: 強さの順に4つのポット（各ポットは並びをシードで入れ替え）から1か国ずつ
function ntCupGroups(seed, season, id, field) {
  const key = `${season}:${id}`, n = field.length / 4, groups = Array.from({ length: n }, () => []);
  for (let pot = 0; pot < 4; pot++) {
    field.slice(pot * n, (pot + 1) * n).map((t, j) => ({ t, r: rand(seed, P.ntCup, key, 200 + pot * 100 + j, 0, 99999) })).sort((a, b) => a.r - b.r)
      .forEach((x, g) => groups[g].push(x.t));
  }
  return groups;
}
// 日本の試合の簡易の結果（組の試合・決勝トーナメント）。k は日本の試合の番号。同点は PK（日本 = 先）
function jpnSimple(seed, season, id, k, opp, ko) {
  const cup = NT_CUPS[id], mine = ntStrength(cup.team), score = simpleScore(seed, `${season}:ntcup:${id}:j${k}`, mine, mine + nationGap(opp, cup.team));
  return { score, pk: ko ? pkOf(seed, season, id, `j${k}`, score) : null };
}
const pkOf = (seed, season, id, tag, score) => score[0] !== score[1] ? null : (rand(seed, P.ntCup, `${season}:${id}`, 500 + [...tag].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), 0, 1) ? [5, 4] : [4, 5]);
const gd = (t) => t.gf - t.ga;

// id の大会の全体。res: 日本の試合の記録（組の3試合 → 決勝トーナメント）。fill: 記録が無い日本の試合を簡易の結果で埋める（呼ばれていない大会・「簡易で進める」）。
// 戻り値: { id, name, team, season, groups: [{ teams, table: [{ id, p, w, d, l, gf, ga, pts }…順位順], jpn }], jpnGroup, stages: [{ name, ties: [{ a, b, score, pk, winner, jpn }] }],
//   games: [{ k, stage, opp, score, pk, won }]（日本の試合）, next: { k, stage, opp, ko, gap } | null（記録が無く埋めないときの、日本の次の試合）, out: 0〜5 | null（日本の敗退の段階）, champion, done }
export function ntCupBracket(seed, season, id, res = [], fill = false) {
  const cup = NT_CUPS[id], team = cup.team, field = ntCupField(seed, season, id), key = `${season}:${id}`;
  const cs = (n) => ntStrength(team) + nationGap(n, team), groups = ntCupGroups(seed, season, id, field);
  const out = { id, name: cup.name, team, season, groups: [], jpnGroup: groups.findIndex((g) => g.some((t) => t.id === 'jpn')), stages: [], games: [], next: null, out: null, champion: false, done: false };
  let k = 0, pending = null;
  // 日本の1試合: 記録 → 無ければ（fill なら）簡易 → 無ければ保留
  const jpn = (opp, ko, stage) => {
    const r = res[k];
    let g = r ? { score: [...r.score], pk: r.pk ? [...r.pk] : null } : fill ? jpnSimple(seed, season, id, k, opp, ko) : null;
    if (!g) { pending = { k, stage, opp: opp.id, ko, gap: nationGap(opp, team) }; return null; }
    const won = g.score[0] !== g.score[1] ? g.score[0] > g.score[1] : (g.pk ? g.pk[0] > g.pk[1] : false);
    out.games.push({ k, stage, opp: opp.id, score: g.score, pk: g.pk, won }); k++;
    return g;
  };
  const MD = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  const tables = groups.map((teams) => teams.map((t) => ({ id: t.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })));
  const add = (tb, i, j, a, b) => {
    for (const [x, y, f, g] of [[i, j, a, b], [j, i, b, a]]) { const t = tb[x]; t.p++; t.gf += f; t.ga += g; if (f > g) { t.w++; t.pts += 3; } else if (f === g) { t.d++; t.pts++; } else t.l++; }
  };
  groups.forEach((teams, gi) => {
    let hold = false;
    for (let md = 0; md < 3 && !hold; md++) for (const [i, j] of MD[md]) {
      const a = teams[i], b = teams[j];
      if (a.id === 'jpn' || b.id === 'jpn') {
        const foe = a.id === 'jpn' ? b : a, g = jpn(foe, false, `グループ第${md + 1}戦`);
        if (!g) { hold = true; break; }
        a.id === 'jpn' ? add(tables[gi], i, j, g.score[0], g.score[1]) : add(tables[gi], i, j, g.score[1], g.score[0]);
      } else { const s = simpleScore(seed, `${key}:g:${a.id}-${b.id}`, cs(a), cs(b)); add(tables[gi], i, j, s[0], s[1]); }
    }
  });
  const rank = (t, gi) => rand(seed, P.ntCup, key, 800 + gi * 10 + groups[gi].findIndex((x) => x.id === t.id), 0, 99999);
  const cmp = (a, b) => b.pts - a.pts || gd(b) - gd(a) || b.gf - a.gf || a.r - b.r;
  out.groups = groups.map((teams, gi) => ({ teams: teams.map((t) => t.id), jpn: gi === out.jpnGroup,
    table: tables[gi].map((t) => ({ ...t, r: rank(t, gi) })).sort(cmp).map(({ r, ...t }) => t) }));
  if (pending) { out.next = pending; return out; }
  // 決勝トーナメントの出場: 各組の上位2か国 + 3位の上位 third か国。種 = 組1位 → 2位 → 3位の順、それぞれ成績順
  const rows = out.groups.flatMap((g, gi) => g.table.map((t, pos) => ({ ...t, pos, r: rank(t, gi) })));
  const pick = (pos) => rows.filter((t) => t.pos === pos).sort(cmp);
  const seeds = [...pick(0), ...pick(1), ...pick(2).slice(0, cup.third)].map((t) => t.id);
  if (!seeds.includes('jpn')) { out.out = 0; }
  let alive = seeds;
  while (alive.length > 1) {
    const n = alive.length, name = NT_KO_NAMES[n], ties = [], winners = [];
    for (let i = 0; i < n / 2; i++) {
      const a = byId[alive[i]], b = byId[alive[n - 1 - i]], isJ = a.id === 'jpn' || b.id === 'jpn', tie = { a: a.id, b: b.id, score: null, pk: null, winner: null, jpn: isJ };
      if (isJ && out.out === null) {
        const foe = a.id === 'jpn' ? b : a, g = jpn(foe, true, name);
        if (!g) { out.next = pending; out.stages.push({ name, ties }); return out; }
        const mine = out.games.at(-1);
        tie.score = a.id === 'jpn' ? g.score : [g.score[1], g.score[0]]; tie.pk = g.pk ? (a.id === 'jpn' ? g.pk : [g.pk[1], g.pk[0]]) : null;
        tie.winner = mine.won ? 'jpn' : foe.id;
        if (!mine.won) out.out = n === 2 ? 5 : { 32: 1, 16: 2, 8: 3, 4: 4 }[n];
      } else {
        tie.score = simpleScore(seed, `${key}:k${n}:${a.id}-${b.id}`, cs(a), cs(b)); tie.pk = pkOf(seed, season, id, `k${n}:${a.id}-${b.id}`, tie.score);
        tie.winner = tie.score[0] !== tie.score[1] ? (tie.score[0] > tie.score[1] ? a.id : b.id) : (tie.pk[0] > tie.pk[1] ? a.id : b.id);
      }
      ties.push(tie); winners.push(tie.winner);
    }
    out.stages.push({ name, ties });
    alive = seeds.filter((t) => winners.includes(t)); // 勝ち上がりごとに、種の順に組み直す
  }
  out.champion = alive[0] === 'jpn'; if (out.champion) out.out = 6;
  out.done = true;
  return out;
}
// 日本の大会の成績の番号（NT_CUP_RESULT）。終わっていなければ null
export const ntCupResult = (b) => (b.done || b.out !== null ? (b.out ?? 0) : null);

// ── 状態への反映 ──
// 招集の判定（年度更新の最後に1回。season.js から）。s = 終えた季。matches = その季の試合（活躍の見方）。呼ばれたら hero.nt.cup を作る。同じ年に2つ呼ばれることはない
export function ntCupJudge(state, { s, age, matches }) {
  const hero = state.hero, input = { age, level: state.club.level, overall: overall(hero),
    recent: recentForm(matches.filter((m) => m.season === s && m.hero.status !== 'nt').map((m) => ({ min: m.hero.min, rating: m.report?.rating ?? null, goals: m.hero.stats?.goals ?? 0, assists: m.hero.stats?.ast ?? 0 }))) };
  const eligible = ntEligible(input);
  for (const t of NT_ORDER.filter((x) => eligible.includes(x))) for (const id of ntCupIds(s).filter((i) => NT_CUPS[i].team === t)) {
    if (rand(state.seed, P.ntCup, `${s}:${id}`, 0, 0, 99) >= callRate(t, input.overall, input.recent)) continue;
    const nt = (hero.nt ??= emptyNt());
    nt.cup = { id, season: s, team: t, first: nt.n === 0 ? 1 : 0, res: [], done: 0 };
    nt.n++;
    return id;
  }
  return null;
}
// いま進められる大会（オフで、呼ばれていて、まだ終わっていない）。無ければ null。戻り値: { cup, bracket }（bracket.next が日本の次の試合）
export function ntCupActive(state) {
  const cup = state.hero.nt?.cup;
  if (state.phase !== 'offseason' || state.report?.dismissed || !cup || cup.done || cup.season !== state.season - 1) return null;
  const bracket = ntCupBracket(state.seed, cup.season, cup.id, cup.res, false);
  return bracket.next ? { cup, bracket } : null;
}
// オフの画面用: この年の大会の一覧。呼ばれた大会は記録から、他は見るだけ（簡易の結果）。解雇のオフ・大会の無い年は空
export function ntCupViews(state) {
  if (state.phase !== 'offseason' || state.report?.dismissed) return [];
  const s = state.season - 1, rec = state.hero.nt?.cup;
  return ntCupIds(s).map((id) => {
    const called = !!rec && rec.id === id && rec.season === s, bracket = ntCupBracket(state.seed, s, id, called ? rec.res : [], !called || rec.done === 1);
    return { id, name: NT_CUPS[id].name, team: NT_TEAMS[NT_CUPS[id].team].name, called, first: called && rec.first === 1, res: called ? rec.res : [], bracket, hurt: called && rec.hurt === 1, active: called && !rec.done && !!bracket.next };
  });
}
// 日本の1試合を hero.nt に反映（state は書き換える）。終わったら cups に成績を足す
function record(state, cup, game, { hurt = null, fruits = 0 } = {}) {
  const nt = state.hero.nt, hero = state.hero;
  cup.res.push(game);
  ntCupExperience(hero, game.min, state.clock.day); ntCupFatigue(hero, game.min, cup.res.length === 1); // 経験・疲労（遠征は最初の試合。B65 N-4）
  if (hero.focus && fruits) addGauge(hero, hero.focus.scene, fruits * GAUGE_FRUIT);
  if (hurt) { ntCupHurt(state, hero, hurt, `${cup.season}:cup:${cup.id}:${cup.res.length}`, state.clock.day); cup.hurt = 1; }
  if (game.min > 0) nt.apps++;
  nt.goals += game.goals;
  if (game.rating !== null) { nt.rated++; nt.rsum += game.rating * 2; }
  const b = ntCupBracket(state.seed, cup.season, cup.id, cup.res, false);
  if (b.next && cup.res.length < GAMES_MAX && !hurt) return;
  cup.done = 1;
  (nt.cups ??= []).push({ season: cup.season, id: cup.id, team: cup.team, r: ntCupResult(b) ?? 0, ...(hurt ? { h: 1 } : {}), apps: cup.res.filter((g) => g.min > 0).length, goals: cup.res.reduce((n, g) => n + g.goals, 0) });
  if (nt.cups.length > NT_CUP_LOG) nt.cups.splice(0, nt.cups.length - NT_CUP_LOG);
}
// 次の試合の準備（遊べる試合。ntMatch.js の prepareNtMatch と同じ作り）
export function prepareNtCupMatch(state, { instr } = {}) {
  const act = ntCupActive(state);
  if (!act) throw new Error('いま進められる代表の大会の試合がありません');
  const { cup, bracket } = act, next = bracket.next, hero = state.hero, day = state.clock.day, team = cup.team, nation = byId[next.opp];
  if (injured(hero, day)) throw new Error('怪我のため代表の試合に出られません');
  const start = ntStart({ seed: state.seed, season: cup.season, window: cup.id, game: next.k, team, first: cup.first === 1 && next.k === 0, overall: overall(hero) });
  const own = ntSquad(state, team, hero), other = createTeammates(state.seed, `${nation.name}代表`, ntStrength(team) + next.gap, null, { season: state.season, day: openingDay(state.season) });
  const benchOf = (all) => { const l = selectLineup(all.filter((p) => p.id !== HERO_ID), NT_STYLE, { day }); l.bench[l.bench.length - 1] = all.find((p) => p.id === HERO_ID); return l; };
  const lineup = start ? selectLineup(own, NT_STYLE, { day, forceStart: HERO_ID }) : benchOf(own);
  const style = nationStyle(state.seed, nation.id), opponentLineup = selectLineup(other, style);
  const initial = defaultInstr(hero, opponentLineup.starters), heroInstr = instr === undefined ? initial : checkInstr(instr);
  const seed = rand(state.seed, P.ntCup, `${cup.season}:${cup.id}`, 300 + next.k, 0, 999999999);
  return { season: state.season, round: 0, day, opponent: nation.name, fixture: { round: 0, isHome: true, nt: true },
    status: start ? 'start' : 'bench', ntCup: { id: cup.id, k: next.k, stage: next.stage, ko: next.ko }, cup: { id: 'nt', stage: 0, name: `${NT_CUPS[cup.id].name} ${next.stage}` },
    kits: [{ ...NT_KIT }, { main: nation.color[0], alt: nation.color[1] }], styles: [NT_STYLE, style], teamName: NT_TEAMS[team].name,
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([own, other]),
    input: matchInput(seed, inputTeam(lineup, NT_STYLE, heroInstr), inputTeam(opponentLineup, style), next.ko ? koRules() : RULES.league) };
}
// 試合の結果を反映した新しい state。result は runMatch・MatchView の結果（準備した試合と同じ入力のもの。違えば例外）
export function ntCupPlay(state, result) {
  const prepared = prepareNtCupMatch(state), act = ntCupActive(state);
  if (!result || result.simple || result.season !== prepared.season || result.replay?.input?.seed !== prepared.input.seed) throw new Error('この代表の大会の試合の結果ではありません');
  const { opp, ...g } = ntGameOf(prepared, result), ko = prepared.ntCup.ko;
  const pk = ko && g.score[0] === g.score[1] ? (result.pk && result.pk[0] !== result.pk[1] ? [...result.pk] : null) : null;
  if (ko && g.score[0] === g.score[1] && !pk) throw new Error('同点のままです（決着していません）');
  const next = structuredClone(state), cup = next.hero.nt.cup;
  // 試合中の負傷: 代表は負傷の通知を出して帰す（辞退。大会はそこで終わり。設計 §10）
  const row = matchInjuries(result.replay.input, result.replay.events).find((x) => x.team === 0 && x.id === HERO_ID) ?? null;
  record(next, cup, { ...g, pk }, { hurt: row, fruits: result.judge?.rating != null ? (result.judge.fruits?.length ?? 0) : 0 });
  return next;
}
// 残りの日本の試合を簡易の結果で進める（「簡易で進める」・キャンプへ進むとき）。大会が無ければ state をそのまま返す
export function ntCupSkip(state) {
  if (!ntCupActive(state)) return state;
  const next = structuredClone(state), hero = next.hero, cup = hero.nt.cup;
  for (let guard = 0; guard < GAMES_MAX; guard++) {
    const b = ntCupBracket(next.seed, cup.season, cup.id, cup.res, false);
    if (!b.next || cup.done) break;
    const { k, opp, ko } = b.next, s = jpnSimple(next.seed, cup.season, cup.id, k, byId[opp], ko);
    const line = ntLine({ seed: next.seed, key: `cup:${cup.season}:${cup.id}`, g: k, team: cup.team, first: cup.first === 1 && k === 0, overall: overall(hero), position: hero.play.mainPosition, score: s.score });
    const score = [line.us, s.score[1]], pk = ko && score[0] === score[1] ? pkOf(next.seed, cup.season, cup.id, `j${k}h`, score) : null;
    record(next, cup, { score, pk, min: line.min, goals: line.goals, rating: line.rating });
  }
  return next;
}

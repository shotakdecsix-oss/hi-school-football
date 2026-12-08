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
import { renameForeign } from './ntNames.js';
import { openingDay } from './days.js';
import { successWeather } from './weather.js';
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
// 組み合わせと結果の純関数は sim/national/cup.js に移した（B65 N-5）。ここは再 export
export { ntCupIds, ntCupField, ntCupBracket, ntCupResult } from '../national/cup.js';
import { ntCupIds, ntCupField, ntCupBracket, ntCupResult, jpnSimple, pkOf } from '../national/cup.js';
const koRules = () => ({ ...RULES.league, ...CUPS.emperor.rules });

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
  const own = ntSquad(state, team, hero), other = renameForeign(state.seed, state.season, nation.id, createTeammates(state.seed, `${nation.name}代表`, ntStrength(team) + next.gap, null, { season: state.season, day: openingDay(state.season) }));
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
    input: { ...matchInput(seed, inputTeam(lineup, NT_STYLE, heroInstr), inputTeam(opponentLineup, style), next.ko ? koRules() : RULES.league), ...successWeather(state, day + cup.res.length, `ntcup:${cup.id}`) } };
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

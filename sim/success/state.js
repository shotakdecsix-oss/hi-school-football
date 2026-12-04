// サクセスの状態と進行。高校モードの状態（sim/state.js）とは別。JSON にそのまま保存できる値だけを持つ。
// 関数は元の状態を変えず、新しい状態を返す。
import { EVAL_MIN, EVAL_MAX, FORMAT, VERSION, ROLES, ROUNDS, DAYS_PER_WEEK, CONTRACT_YEARS, GAUGE_FRUIT } from './consts.js';
import { seasonStartDay, openingDay } from './days.js';
import { advanceYear } from './season.js';
import { enterCamp, setCampFocus, startStyleWeek, prepareCampMatch, advanceCamp, breakChance } from './camp.js';
import { initialStyle, styleFit } from './style.js';
import { createRookie } from './player.js';
import { createOffers } from './offers.js';
import { createLeague, createWorld, simpleScore } from './league.js';
import { createTeammates, seasonRequest, squadStrength } from './club.js';
import { squad, ownIndex, nextFixture, clubStrength } from './fixture.js';
import { prepareMatch, prepareSubMatch, runMatch, matchSeed } from './match.js';
import { setTraining, addGauge } from './practice.js';
import { matchRequest } from './request.js';
import { evaluate, evaluateSub, evalReturn } from './rating.js';
import { seasonSummary } from './summary.js';
import { standings } from './league.js';
import { practiced, finishWeek } from './week.js';
import { NAB } from '../../engine/abil.js';

export { squad, ownIndex, nextFixture, clubStrength, prepareMatch, prepareSubMatch, runMatch, setTraining, matchRequest, seasonSummary, advanceYear, seasonStartDay, openingDay, setCampFocus, startStyleWeek, prepareCampMatch, advanceCamp, breakChance };
// 練習・成長の状態（主人公）。保存の版3で追加
export const heroTraining = () => ({ focus: null, gauge: {}, bank: Array(NAB).fill(0) });
// 年度またぎ（版5）: 契約（満了の季。入団で決まる）・プレースタイル（保持・標準・直接。段階2の初期値は標準）・その季の離脱日数
export const heroCareer = (style = 'std') => ({ contract: null, style, absent: 0, adapt: 0 });

const clampEval = (n) => Math.max(EVAL_MIN, Math.min(EVAL_MAX, n));
export function newSuccess(seed, options = {}) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('シードが不正です');
  const rookie = createRookie(seed, options), hero = { ...rookie, ...heroTraining(), ...heroCareer(initialStyle(rookie)) };
  return { format: FORMAT, version: VERSION, seed, phase: 'offer', season: 1, clock: { day: 0 }, round: 0,
    hero, offers: createOffers(seed, hero), plan: null, club: null, manager: null, league: null, matches: [], lastMatch: null,
    world: createWorld(seed), history: [], camp: null, subMatches: [], report: null };
}
// 入団（1年目の入団、または契約満了の解雇のあとの入団）。入団したらキャンプ3週（phase 'camp'）、そのあと開幕。
export function joinClub(state, offerId) {
  if (state.phase !== 'offer') throw new Error('入団先はすでに決まっています');
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) throw new Error('オファーがありません');
  const next = structuredClone(state), { season } = next;
  next.league = createLeague(next.seed, offer.level, { clubs: next.world[offer.level], season });
  next.club = { name: offer.club, level: offer.level, role: offer.role,
    players: createTeammates(next.seed, offer.club, offer.strength, next.hero, { season, day: openingDay(season) }) };
  next.manager = { style: offer.style, seasonRequest: seasonRequest(next.seed, offer.club, offer.style, next.hero.play.mainPosition, season) };
  next.hero.eval = clampEval(ROLES[offer.role].eval + styleFit(next.hero, offer.style));
  next.hero.contract = { until: season + CONTRACT_YEARS[offer.role] - 1 };
  return enterCamp(next);
}
// 契約満了で解雇されたあと: オフの画面（年度更新のまとめ）を読み終えて、入団オファーの画面へ
export function beginOffers(state) {
  if (state.phase !== 'offseason' || !state.report?.dismissed) throw new Error('入団オファーを選ぶ状態ではありません');
  return { ...structuredClone(state), phase: 'offer' };
}
// オフを読み終えてキャンプへ（開幕はキャンプ3週のあと）。
export function startCamp(state) {
  if (state.phase !== 'offseason' || state.report?.dismissed) throw new Error('キャンプを始められる状態ではありません');
  return enterCamp(state);
}
// 1週（1節）進める: 練習 → 自クラブの試合（エンジン。メンバー外・欠場の週は簡易モデル。他クラブは簡易モデル）→ サブ組の試合（本戦の出場が30分未満の週）→ 週の更新。
// result・sub は match.js の runMatch・createMatchRunner の結果（画面で試合を見たあとに渡す）。
// result を省くと、本戦もサブ組の試合も、ここで実行する。result だけ渡したときは、サブ組の試合は行わない。
export function advanceWeek(state, result, sub) {
  if (state.phase !== 'season') throw new Error('進められる節がありません');
  const fixture = nextFixture(state), r = state.round;
  const main = result && !result.simple && !sub ? null : prepareMatch(state);
  const played = result ?? runMatch(main);
  if (played.round !== r || played.season !== state.season) throw new Error('この節の試合結果ではありません');
  if (played.simple ? !main.simple || JSON.stringify(main.simple.score) !== JSON.stringify(played.score) : played.replay.input.seed !== matchSeed(state)) throw new Error('この節の試合結果ではありません');
  if (JSON.stringify(played.plan) !== JSON.stringify(state.plan)) throw new Error('試合のあとに練習が変わっています');
  const subPrepared = !result || sub ? prepareSubMatch(state, main, played) : null;
  if (sub && (!subPrepared || sub.round !== r || sub.season !== state.season || sub.replay.input.seed !== subPrepared.input.seed)) throw new Error('サブ組の試合結果ではありません');
  const subPlayed = sub ?? (!result && subPrepared ? runMatch(subPrepared) : null);
  const next = practiced(state);
  const ownScore = fixture.isHome ? [...played.score] : [played.score[1], played.score[0]];
  next.league.results.push(next.league.schedule[r].map(([h, a], i) => (i === fixture.match ? ownScore :
    simpleScore(next.seed, `${next.season}:${r}:${h}-${a}`, clubStrength(next, h), clubStrength(next, a)))));
  if (!played.simple) next.lastMatch = { season: next.season, round: r, ...structuredClone(played.replay) };
  const half = next.hero.adapt > 0; // スタイルを変えた直後の節は、評価の増えが半分
  const report = afterMatch(next, played, half), subRecord = subPlayed ? afterSubMatch(next, subPlayed, subPrepared, half) : null;
  const week = finishWeek(next, played, subPlayed);
  Object.assign(report, structuredClone(week), { rank: standings(next.league, next.seed).find((t) => t.name === next.club.name).rank });
  next.matches.push({ season: next.season, round: r, home: fixture.home, away: fixture.away, score: [...ownScore], hero: structuredClone(played.hero), report,
    ...(played.simple ? { simple: true } : {}) });
  if (subRecord) next.subMatches.push(subRecord);
  if (next.hero.adapt > 0) next.hero.adapt--;
  next.round++;
  next.clock.day += DAYS_PER_WEEK;
  if (next.round === ROUNDS) next.phase = 'seasonEnd';
  return { state: next, own: { ...fixture, score: [...ownScore] }, week, report: structuredClone(report), sub: subRecord && structuredClone(subRecord) };
}
// サブ組の試合の判定を反映する（週の更新の前）: 練習の成果のゲージと、監督の評価（増えるだけ・上限あり）。記録（subMatches の1件）を返す。
// 要求は本戦と同じ今週の要求。シーズンの要求の達成率には数えない。
function afterSubMatch(state, played, prepared, half) {
  const judge = played.judge, hero = state.hero, fruits = judge.rating !== null ? judge.fruits : [];
  if (hero.focus) addGauge(hero, hero.focus.scene, fruits.length * GAUGE_FRUIT);
  const change = evaluateSub(hero.eval, ROLES[state.club.role].eval, { requestOk: judge.match.met, rating: judge.rating, half });
  hero.eval = change.after;
  return { season: state.season, round: state.round, opponent: prepared.opponent, score: [...played.score], hero: structuredClone(played.hero),
    report: { focus: hero.focus?.scene ?? null, request: { ...judge.match }, rating: judge.rating, fruits: [...fruits], eval: change } };
}
// 試合の判定を反映する（週の更新の前）: 練習の成果のゲージと、監督の評価。state は書き換える。
// 出場なしの週は、立場の初期値への戻りだけ。
function afterMatch(state, played, half) {
  const judge = played.judge, hero = state.hero, appeared = !!judge && judge.rating !== null;
  const done = appeared ? judge.fruits : [];
  if (hero.focus) addGauge(hero, hero.focus.scene, done.length * GAUGE_FRUIT);
  const change = appeared ? evaluate(hero.eval, ROLES[state.club.role].eval,
    { requestOk: judge.match.met, seasonOk: judge.season.met, rating: judge.rating, fruits: done.length, half }) :
    { before: hero.eval, after: hero.eval + evalReturn(hero.eval, ROLES[state.club.role].eval), parts: null };
  hero.eval = change.after;
  return { focus: hero.focus?.scene ?? null, request: appeared ? { ...judge.match } : null, season: appeared ? { ...judge.season } : null,
    fruits: [...done], rating: appeared ? judge.rating : null, eval: change };
}

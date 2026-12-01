// サクセスの状態と進行。高校モードの状態（sim/state.js）とは別。JSON にそのまま保存できる値だけを持つ。
// 関数は元の状態を変えず、新しい状態を返す。
import { FORMAT, VERSION, ROLES, ROUNDS, DAYS_PER_WEEK, GAUGE_FRUIT } from './consts.js';
import { createRookie } from './player.js';
import { createOffers } from './offers.js';
import { createLeague, simpleScore } from './league.js';
import { createTeammates, seasonRequest, squadStrength } from './club.js';
import { squad, ownIndex, nextFixture, clubStrength } from './fixture.js';
import { prepareMatch, runMatch, matchSeed } from './match.js';
import { setTraining, addGauge } from './practice.js';
import { matchRequest } from './request.js';
import { evaluate, evalReturn } from './rating.js';
import { seasonSummary } from './summary.js';
import { standings } from './league.js';
import { practiced, finishWeek } from './week.js';
import { NAB } from '../../engine/abil.js';

export { squad, ownIndex, nextFixture, clubStrength, prepareMatch, runMatch, setTraining, matchRequest, seasonSummary };
// 練習・成長の状態（主人公）。保存の版3で追加
export const heroTraining = () => ({ focus: null, gauge: {}, bank: Array(NAB).fill(0) });

export function newSuccess(seed, options = {}) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('シードが不正です');
  const hero = { ...createRookie(seed, options), ...heroTraining() };
  return { format: FORMAT, version: VERSION, seed, phase: 'offer', season: 1, clock: { day: 0 }, round: 0,
    hero, offers: createOffers(seed, hero), plan: null, club: null, manager: null, league: null, matches: [], lastMatch: null };
}
export function joinClub(state, offerId) {
  if (state.phase !== 'offer') throw new Error('入団先はすでに決まっています');
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) throw new Error('オファーがありません');
  const next = structuredClone(state);
  next.league = createLeague(next.seed, offer.level);
  next.club = { name: offer.club, level: offer.level, role: offer.role, players: createTeammates(next.seed, offer.club, offer.strength, next.hero) };
  next.manager = { style: offer.style, seasonRequest: seasonRequest(next.seed, offer.club, offer.style, next.hero.play.mainPosition) };
  next.hero.eval = ROLES[offer.role].eval;
  next.phase = 'season';
  return next;
}
// 1週（1節）進める: 練習 → 自クラブの試合（エンジン。他は簡易モデル） → 週の更新。
// result は match.js の runMatch・createMatchRunner の結果（画面で試合を見たあとに渡す）。省略すると、ここで試合を実行する。
export function advanceWeek(state, result) {
  if (state.phase !== 'season') throw new Error('進められる節がありません');
  const fixture = nextFixture(state), r = state.round;
  const played = result ?? runMatch(prepareMatch(state));
  if (played.round !== r || played.season !== state.season || played.replay.input.seed !== matchSeed(state)) throw new Error('この節の試合結果ではありません');
  if (JSON.stringify(played.plan) !== JSON.stringify(state.plan)) throw new Error('試合のあとに練習が変わっています');
  const next = practiced(state);
  const ownScore = fixture.isHome ? [...played.score] : [played.score[1], played.score[0]];
  next.league.results.push(next.league.schedule[r].map(([h, a], i) => (i === fixture.match ? ownScore :
    simpleScore(next.seed, `${next.season}:${r}:${h}-${a}`, clubStrength(next, h), clubStrength(next, a)))));
  next.lastMatch = { season: next.season, round: r, ...structuredClone(played.replay) };
  const report = afterMatch(next, played);
  const week = finishWeek(next, played);
  Object.assign(report, structuredClone(week), { rank: standings(next.league, next.seed).find((t) => t.name === next.club.name).rank });
  next.matches.push({ season: next.season, round: r, home: fixture.home, away: fixture.away, score: [...ownScore], hero: structuredClone(played.hero), report });
  next.round++;
  next.clock.day += DAYS_PER_WEEK;
  if (next.round === ROUNDS) next.phase = 'seasonEnd';
  return { state: next, own: { ...fixture, score: [...ownScore] }, week, report: structuredClone(report) };
}
// 試合の判定を反映する（週の更新の前）: 練習の成果のゲージと、監督の評価。state は書き換える。
// 出場なしの週は、立場の初期値への戻りだけ。
function afterMatch(state, played) {
  const judge = played.judge, hero = state.hero, appeared = !!judge && judge.rating !== null;
  const done = appeared ? judge.fruits : [];
  if (hero.focus) addGauge(hero, hero.focus.scene, done.length * GAUGE_FRUIT);
  const change = appeared ? evaluate(hero.eval, ROLES[state.club.role].eval,
    { requestOk: judge.match.met, seasonOk: judge.season.met, rating: judge.rating, fruits: done.length }) :
    { before: hero.eval, after: hero.eval + evalReturn(hero.eval, ROLES[state.club.role].eval), parts: null };
  hero.eval = change.after;
  return { focus: hero.focus?.scene ?? null, request: appeared ? { ...judge.match } : null, season: appeared ? { ...judge.season } : null,
    fruits: [...done], rating: appeared ? judge.rating : null, eval: change };
}

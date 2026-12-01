// サクセスの状態と進行。高校モードの状態（sim/state.js）とは別。JSON にそのまま保存できる値だけを持つ。
// 関数は元の状態を変えず、新しい状態を返す。
import { FORMAT, VERSION, ROLES, ROUNDS, DAYS_PER_WEEK } from './consts.js';
import { createRookie } from './player.js';
import { createOffers } from './offers.js';
import { createLeague, simpleScore } from './league.js';
import { createTeammates, seasonRequest, squadStrength } from './club.js';

export function newSuccess(seed, options = {}) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('シードが不正です');
  const hero = createRookie(seed, options);
  return { format: FORMAT, version: VERSION, seed, phase: 'offer', season: 1, clock: { day: 0 }, round: 0,
    hero, offers: createOffers(seed, hero), club: null, manager: null, league: null };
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
export const squad = (state) => (state.club ? [...state.club.players, state.hero] : []);
// 簡易モデルで使う強さ。自クラブは今の選手から、他クラブは強さ値。
export const clubStrength = (state, index) => (state.league.clubs[index].name === state.club.name ? squadStrength(squad(state)) : state.league.clubs[index].strength);
export const ownIndex = (state) => state.league.clubs.findIndex((c) => c.name === state.club.name);
export function nextFixture(state) {
  if (state.phase !== 'season') return null;
  const own = ownIndex(state), match = state.league.schedule[state.round].findIndex((m) => m.includes(own));
  const [home, away] = state.league.schedule[state.round][match];
  return { round: state.round, match, home, away, isHome: home === own };
}
// 1週（1節）進める。第1回は自クラブの試合も簡易モデル。
export function advanceWeek(state) {
  if (state.phase !== 'season') throw new Error('進められる節がありません');
  const next = structuredClone(state), fixture = nextFixture(next), r = next.round;
  next.league.results.push(next.league.schedule[r].map(([h, a]) =>
    simpleScore(next.seed, `${next.season}:${r}:${h}-${a}`, clubStrength(next, h), clubStrength(next, a))));
  next.round++;
  next.clock.day += DAYS_PER_WEEK;
  if (next.round === ROUNDS) next.phase = 'seasonEnd';
  return { state: next, own: { ...fixture, score: next.league.results[r][fixture.match] } };
}

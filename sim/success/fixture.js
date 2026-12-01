// 状態を読むだけの関数（state.js と match.js の両方が使う）。
import { squadStrength } from './club.js';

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

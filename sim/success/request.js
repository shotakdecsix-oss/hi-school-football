// 監督の要求（設計書 6.3）。シーズンの要求は入団時に決まる（club.js）。試合ごとの要求はここで決める。
import { REQUESTS, STYLE_WEIGHT } from './consts.js';
import { P, rand } from './rng.js';

// 次の節の要求。主人公のポジションに合い、シーズンの要求とは別のもの。同じ状態からは同じ結果。
export function matchRequest(state) {
  const { style, seasonRequest } = state.manager;
  const list = REQUESTS[state.hero.play.mainPosition].filter((id) => id !== seasonRequest)
    .map((id) => [id, STYLE_WEIGHT[style][id] ?? 1]).filter(([, w]) => w > 0);
  let roll = rand(state.seed, P.matchRequest, `${state.season}`, state.round, 1, list.reduce((n, [, w]) => n + w, 0));
  return list.find(([, w]) => (roll -= w) <= 0)[0];
}

// 自クラブ（主人公を含む25人）と CPU 監督。
import { STYLES } from '../../data/styles.js';
import { SQUAD_COUNT, REQUESTS, STYLE_WEIGHT } from './consts.js';
import { createClubPlayer } from './player.js';
import { P, rand } from './rng.js';
import { generateSquad } from '../national/roster.js';

export { DEPTH, squadStrength } from '../national/roster.js';

// hero を省くと主人公なしの25人（相手クラブ）。
// season・day は2年目以降の乱数の対象と生年月日の補正に使う。
export function createTeammates(seed, clubName, strength, hero = null, { season = 1, day = 0 } = {}) {
  return generateSquad(seed, clubName, strength, hero, { season, day, counts: SQUAD_COUNT, createPlayer: createClubPlayer });
}

// 監督のスタイルと、主人公のポジションに合うシーズンの要求（場面ID）。2年目以降は season で対象を変える。
export function seasonRequest(seed, clubName, style, position, season = 1) {
  if (!Object.hasOwn(STYLES, style)) throw new Error('監督のスタイルが不正です');
  const list = REQUESTS[position].map((id) => [id, STYLE_WEIGHT[style][id] ?? 1]).filter(([, w]) => w > 0);
  let roll = rand(seed, P.request, season > 1 ? `${clubName}:${season}` : clubName, 0, 1, list.reduce((n, [, w]) => n + w, 0));
  for (const [id, w] of list) if ((roll -= w) <= 0) return id;
  throw new Error('要求を決められません');
}

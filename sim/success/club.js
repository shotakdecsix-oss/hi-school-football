// 自クラブ（主人公を含む25人）と CPU 監督。
import { STYLES } from '../../data/styles.js';
import { SQUAD_COUNT, REQUESTS, STYLE_WEIGHT } from './consts.js';
import { createClubPlayer } from './player.js';
import { P, rand } from './rng.js';
import { generateSquad } from '../national/roster.js';
import { POSITIONS } from '../players.js';
import { hasRealClub, realPlayers, realStrength, shiftPlayers, pickBalanced, isStarter } from '../realRoster.js';

export { DEPTH, squadStrength } from '../national/roster.js';

// hero を省くと主人公なしの25人（相手クラブ）。
// season・day は2年目以降の乱数の対象と生年月日の補正に使う。
// real（セーブの印）があって実在クラブなら実名の名簿。sub はサブ組（名簿の先発11以外）。gap は strength に含まれる、クラブの強さとの差（サブ組の SUB_OPP_GAP）。
export function createTeammates(seed, clubName, strength, hero = null, { season = 1, day = 0, real, sub = false, gap = 0 } = {}) {
  if (real && hasRealClub(clubName)) return realSquad(seed, clubName, strength - gap, hero, { real, sub });
  if (sub) clubName = `${clubName}サブ`;
  return generateSquad(seed, clubName, strength, hero, { season, day, counts: SQUAD_COUNT, createPlayer: createClubPlayer });
}

// 実名の名簿。相手は全員、自クラブ（hero あり）は主人公を除いて24人。強さは名簿の値のままが基準で、年度更新で動いた分だけ一律に足し引きする
function realSquad(seed, clubName, strength, hero, { real, sub }) {
  let players = realPlayers(seed, clubName, real);
  if (sub) players = players.filter((p) => !isStarter(clubName, p.id));
  if (hero) {
    const role = hero.play.mainPosition, quota = { ...SQUAD_COUNT, [role]: SQUAD_COUNT[role] - 1 };
    players = pickBalanced(clubName, players, Object.values(SQUAD_COUNT).reduce((a, b) => a + b) - 1, quota);
    players.sort((a, b) => POSITIONS.indexOf(a.play.mainPosition) - POSITIONS.indexOf(b.play.mainPosition));
  }
  return shiftPlayers(players, strength - realStrength(clubName));
}
// 主人公の背番号が実在の選手と重なるときは、主人公が空いた番号に移る（名簿の番号は変えない）
export function fitHeroNumber(hero, mates) {
  const used = new Set(mates.map((p) => p.play.no));
  if (!used.has(hero.play.no)) return;
  let no = hero.play.no;
  while (used.has(no)) no = no % 99 + 1;
  hero.play.no = no;
}
// 監督のスタイルと、主人公のポジションに合うシーズンの要求（場面ID）。2年目以降は season で対象を変える。
export function seasonRequest(seed, clubName, style, position, season = 1) {
  if (!Object.hasOwn(STYLES, style)) throw new Error('監督のスタイルが不正です');
  const list = REQUESTS[position].map((id) => [id, STYLE_WEIGHT[style][id] ?? 1]).filter(([, w]) => w > 0);
  let roll = rand(seed, P.request, season > 1 ? `${clubName}:${season}` : clubName, 0, 1, list.reduce((n, [, w]) => n + w, 0));
  for (const [id, w] of list) if ((roll -= w) <= 0) return id;
  throw new Error('要求を決められません');
}

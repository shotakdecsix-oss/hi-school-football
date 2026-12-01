// 自クラブ（主人公を含む25人）と CPU 監督。
import { POSITIONS } from '../players.js';
import { STYLES } from '../../data/styles.js';
import { SQUAD_COUNT, REQUESTS, STYLE_WEIGHT } from './consts.js';
import { createClubPlayer, overall } from './player.js';
import { P, rand } from './rng.js';

// 先発11人の総合力の平均（GK 1人 + 総合力の高いフィールド10人）。
export function squadStrength(players) {
  const sorted = [...players].sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id));
  const gk = sorted.find((p) => p.play.mainPosition === 'GK');
  const xi = [...(gk ? [gk] : []), ...sorted.filter((p) => p.play.mainPosition !== 'GK').slice(0, gk ? 10 : 11)];
  return Math.round(xi.reduce((n, p) => n + overall(p), 0) / xi.length * 10) / 10;
}
// 控えほど弱い。生成後に、チームメイトだけの先発の平均が strength になるよう能力を一律にずらす。
const DEPTH = [2, -4, -9, -12];
// hero を省くと主人公なしの25人（相手クラブ）。
export function createTeammates(seed, clubName, strength, hero = null) {
  const players = [], usedNames = new Set(hero ? [hero.name.join('|')] : []);
  let n = 0;
  for (const role of POSITIONS) {
    const count = SQUAD_COUNT[role] - (role === hero?.play.mainPosition ? 1 : 0);
    for (let d = 0; d < count; d++) {
      const id = `m${++n}`;
      const target = Math.round(strength + DEPTH[d] + rand(seed, P.mateAb, `${clubName}:${id}`, 100, -4, 4));
      const age = 18 + rand(seed, P.mateAb, `${clubName}:${id}`, 101, 0, 16);
      players.push(createClubPlayer(seed, { key: clubName, id, role, target, age, no: n, usedNames }));
    }
  }
  const shift = Math.round(strength - squadStrength(players));
  for (const p of players) p.play.ab = p.play.ab.map((v, i) => (i >= 27 && p.play.mainPosition !== 'GK' ? v : Math.max(10, Math.min(200, v + shift))));
  return players;
}
// 監督のスタイルと、主人公のポジションに合うシーズンの要求（場面ID）。
export function seasonRequest(seed, clubName, style, position) {
  if (!Object.hasOwn(STYLES, style)) throw new Error('監督のスタイルが不正です');
  const list = REQUESTS[position].map((id) => [id, STYLE_WEIGHT[style][id] ?? 1]).filter(([, w]) => w > 0);
  let roll = rand(seed, P.request, clubName, 0, 1, list.reduce((n, [, w]) => n + w, 0));
  for (const [id, w] of list) if ((roll -= w) <= 0) return id;
  throw new Error('要求を決められません');
}

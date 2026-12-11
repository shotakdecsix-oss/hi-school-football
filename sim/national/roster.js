import { POSITIONS, roleAbilityAverage } from '../players.js';
import { NP, rand } from './rng.js';

const overall = (p) => roleAbilityAverage(p.play.ab, p.play.mainPosition);

// 先発11人の総合力の平均（GK 1人 + 総合力の高いフィールド10人）。
export function squadStrength(players) {
  const sorted = [...players].sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id));
  const gk = sorted.find((p) => p.play.mainPosition === 'GK');
  const xi = [...(gk ? [gk] : []), ...sorted.filter((p) => p.play.mainPosition !== 'GK').slice(0, gk ? 10 : 11)];
  return Math.round(xi.reduce((n, p) => n + overall(p), 0) / xi.length * 10) / 10;
}

// 控えほど弱い。生成後、生成した選手だけで先発を組んだときの平均を strength に合わせる。
export const DEPTH = [2, -4, -9, -12];

// fixedPlayer のポジションに1枠を空ける。選手の生成方式とポジション別人数は呼び出し側が渡す。
export function generateSquad(seed, squadName, strength, fixedPlayer, { season = 1, day = 0, counts, createPlayer }) {
  const players = [], usedNames = new Set(fixedPlayer ? [fixedPlayer.name.join('|')] : []);
  const key = season > 1 ? `${squadName}#${season}` : squadName;
  for (const role of POSITIONS) {
    const count = counts[role] - (role === fixedPlayer?.play.mainPosition ? 1 : 0);
    for (let depth = 0; depth < count; depth++) {
      const no = players.length + 1;
      const id = `m${no}`, targetKey = `${key}:${id}`;
      const target = Math.round(strength + DEPTH[depth] + rand(seed, NP.mateAb, targetKey, 100, -4, 4));
      const age = 18 + rand(seed, NP.mateAb, targetKey, 101, 0, 16);
      players.push(createPlayer(seed, { key, id, role, target, age, no, usedNames }));
    }
  }
  const shift = Math.round(strength - squadStrength(players));
  for (const p of players) p.play.ab = p.play.ab.map((v, i) => (i >= 27 && p.play.mainPosition !== 'GK' ? v : Math.max(10, Math.min(200, v + shift))));
  for (const p of players) p.born += day;
  return players;
}

// エンジンへの試合の入力。自クラブは team 0（画面・MatchSession の前提）。ホームの有利は無い。
import { STYLES } from '../../data/styles.js';
import { RULES } from '../../data/rules.js';
import { normTactics } from '../../data/tactics.js';
import { engineAbilities, slotPositions, playerTraits } from '../friendly.js';

// 入力の能力は 0〜20（高校モードの保存の検査と同じ）。保存→再生が一致するよう、ここで丸める。
export const matchAbilities = (p, pos) => engineAbilities(p, pos).map((v) => Math.min(20, Math.round(v * 1000) / 1000));
export function inputPlayer(p, pos) {
  const traits = playerTraits(p);
  return { id: p.id, name: p.name.join(' '), no: p.play.no, inj: p.pers.inj, ab: matchAbilities(p, pos), ...(traits.length ? { traits } : {}) };
}
export function inputTeam(lineup, style) {
  const positions = slotPositions(lineup.formation);
  return { formation: lineup.formation, tactics: normTactics(STYLES[style].tac),
    players: lineup.starters.map((p, i) => inputPlayer(p, positions[i])),
    bench: lineup.bench.map((p) => inputPlayer(p, p.play.mainPosition)) };
}
// 試合中の怪我は第3回（怪我の持ち越し）で扱う。いまは起こさない。
export const matchInput = (seed, own, opponent) => ({ seed, teams: [own, opponent], changes: [], rules: { ...RULES.league, injury: false } });

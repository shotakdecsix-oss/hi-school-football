// エンジンへの試合の入力。自クラブは team 0（画面・MatchSession の前提）。ホームの有利は無い。
import { STYLES } from '../../data/styles.js';
import { RULES } from '../../data/rules.js';
import { normTactics } from '../../data/tactics.js';
import { engineAbilities, slotPositions, playerTraits } from '../friendly.js';
import { HERO_ID } from './player.js';
import { matchTraits, traitLevel } from './practice.js';
import { AB } from '../../engine/abil.js';
import { TRAIT_TIERS, TIER_BONUS } from '../../data/traitTiers.js';

// 入力の能力は 0〜20（高校モードの保存の検査と同じ）。保存→再生が一致するよう、ここで丸める。
export function matchAbilities(p, pos) {
  const ab = engineAbilities(p, pos);
  // 主人公の特性のレベル（B41）: 関係する能力へ一度だけ加点してから上限で切る。保存している play.ab は変えない
  if (p.id === HERO_ID) for (const id of p.play.traits) {
    const bonus = TIER_BONUS[traitLevel(p, id)], tier = TRAIT_TIERS[id];
    if (bonus && tier) { ab[AB[tier.main]] += bonus[0]; ab[AB[tier.sub]] += bonus[1]; }
  }
  return ab.map((v) => Math.min(20, Math.round(v * 1000) / 1000));
}
export function inputPlayer(p, pos, heroInstr) {
  const hero = p.id === HERO_ID, traits = hero ? matchTraits(p) : playerTraits(p);
  return { id: p.id, name: p.name.join(' '), no: p.play.no, inj: p.pers.inj, ab: matchAbilities(p, pos), ...(traits.length ? { traits } : {}),
    ...(hero && heroInstr ? { instr: { ...heroInstr } } : {}) };
}
export function inputTeam(lineup, style, heroInstr) {
  const positions = slotPositions(lineup.formation);
  return { formation: lineup.formation, tactics: normTactics(STYLES[style].tac),
    players: lineup.starters.map((p, i) => inputPlayer(p, positions[i], heroInstr)),
    bench: lineup.bench.map((p) => inputPlayer(p, p.play.mainPosition, heroInstr)) };
}
// 試合中の怪我あり。自クラブの怪我は週の更新で持ち越す（week.js）。
// rules を省くとリーグ戦。カップ戦は cup.js の cupRules を渡す。
export const matchInput = (seed, own, opponent, rules = RULES.league) => ({ seed, teams: [own, opponent], changes: [], rules: { ...rules, injury: true } });

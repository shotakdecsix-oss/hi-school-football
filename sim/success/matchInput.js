// エンジンへの試合の入力。自クラブは team 0（画面・MatchSession の前提）。ホームの有利は無い。
import { STYLES } from '../../data/styles.js';
import { AB } from '../../engine/abil.js';
import { tierBonus } from '../../data/traitTiers.js';
import { RULES } from '../../data/rules.js';
import { normTactics } from '../../data/tactics.js';
import { engineAbilities, slotPositions, playerTraits } from '../friendly.js';
import { HERO_ID } from './player.js';
import { matchTraits } from './practice.js';

// 入力の能力は 0〜20（高校モードの保存の検査と同じ）。保存→再生が一致するよう、ここで丸める。
// 主人公は特性のレベルの加点（data/traitTiers.js）を足してから切る。途中交代の作り直し（match.js）もこの関数を通る。保存の能力は変えない。
export function matchAbilities(p, pos) {
  const ab = engineAbilities(p, pos);
  if (p.id === HERO_ID) for (const [id, lv] of Object.entries(p.traitLv ?? {})) for (const [name, n] of tierBonus(id, lv)) ab[AB[name]] += n;
  return ab.map((v) => Math.min(20, Math.round(v * 1000) / 1000));
}
export function inputPlayer(p, pos, heroInstr) {
  const hero = p.id === HERO_ID, traits = hero ? matchTraits(p) : playerTraits(p);
  return { id: p.id, name: p.name.join(' '), no: p.play.no, inj: p.pers.inj, ab: matchAbilities(p, pos), ...(traits.length ? { traits } : {}),
    ...(hero && heroInstr ? { instr: { ...heroInstr } } : {}) };
}
export function inputTeam(lineup, style, heroInstr, shape) {
  const positions = slotPositions(lineup.formation, shape);
  return { formation: lineup.formation, tactics: normTactics(STYLES[style].tac),
    players: lineup.starters.map((p, i) => inputPlayer(p, positions[i], heroInstr)),
    bench: lineup.bench.map((p) => inputPlayer(p, p.play.mainPosition, heroInstr)) };
}
// 試合中の怪我あり。自クラブの怪我は週の更新で持ち越す（week.js）。
// rules を省くとリーグ戦。カップ戦は cup.js の cupRules を渡す。
export const matchInput = (seed, own, opponent, rules = RULES.league) => ({ seed, teams: [own, opponent], changes: [], rules: { ...rules, injury: true } });

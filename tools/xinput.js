// 試作で使う試合の入力: 4-4-2 同士。攻撃側 k の能力を diff だけ下げる
import { sampleInput } from '../engine/sample.js';
import { RULES } from '../data/rules.js';
export function diffInput(seed, diff, k) {
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
  for (const q of [0, 1]) for (const p of [...inp.teams[q].players, ...inp.teams[q].bench]) p.ab = Array.from({ length: 32 }, () => (q === k ? 10 - diff : 10));
  return inp;
}

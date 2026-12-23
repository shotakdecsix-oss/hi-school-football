import {slotPositions} from './friendly.js';
import {roleAbilityAverage} from './players.js';

export function lineupStrength(rows, positions) {
  return rows.reduce((sum, ab, i) => sum + roleAbilityAverage(ab, positions[i]), 0) / rows.length;
}

export function matchOutlook(own, other) {
  // 簡易対戦（competitions.js の simpleResult）と同じ得点分布。入力は比較画面の先発能力。
  const probabilities = diff => {
    const mean = Math.max(.15, Math.min(4.5, 1.3 * 2 ** (diff / 4)));
    const mass = [Math.exp(-mean)];
    for (let goals = 1; goals < 15; goals++) mass.push(mass.at(-1) * mean / goals);
    mass.push(1 - mass.reduce((sum, p) => sum + p, 0));
    return mass;
  };
  const a = probabilities(own - other), b = probabilities(other - own);
  const outcome = [0, 0, 0]; // 勝ち・分け・負け。PK戦は含まない。
  for (const [i, p] of a.entries()) {
    for (const [j, q] of b.entries()) outcome[1 - Math.sign(i - j)] += p * q;
  }
  const mode = mass => mass.indexOf(Math.max(...mass));
  return {score: [mode(a), mode(b)], outcome};
}

export function recordedOutlook(input) {
  const teams = input?.teams;
  if (teams?.length !== 2 || teams.some(t => t.players?.length !== 11)) return null;
  // 公式戦の入力はホーム・アウェイにかかわらず自校が先。
  return matchOutlook(...teams.map(t => lineupStrength(t.players.map(p => p.ab), slotPositions(t.formation, t.shape))));
}

export function outlookResult(outlook, score, outcome) {
  const expected = outlook.score[0] - outlook.score[1], actual = score[0] - score[1];
  if (outcome === 'loss' && score[0] === score[1]) return 'PK戦で敗れる';
  if (outcome === 'win') return expected < 0 ? '勝ち（番狂わせ）' : '勝ち';
  // 3点差以上の負けは、予想より良くても健闘にしない（B132。SHO 2026-12-23）
  if (expected < 0 && actual > expected && actual > -3) return '健闘';
  if (outcome === 'draw') return '引き分け';
  // B238: 1点差は惜敗、予想を下回る3点差以上だけ完敗
  if (actual === -1) return '惜敗';
  return actual <= -3 && actual < expected ? '完敗' : '負け';
}

// 補強市場（B109 P3）: 架空の自由契約18人＋他クラブの架空の選手12人。シードと季から毎回同じ一覧を作る（保存しない）。
import { createClubPlayer, overall } from '../success/player.js';
import { ageOn } from '../success/born.js';
import { randomInt } from '../rng.js';
import { QUOTA, PP } from './consts.js';
import { salaryFor, RAISE } from './finance.js';
import { THRESH, CLUB_CENTER } from '../success/consts.js';

export const FREE_COUNT = 18, TRANSFER_COUNT = 12;
const feeK = (age) => (age <= 23 ? 2 : age <= 28 ? 1.5 : 1);
// preview は season.js の yearPreview。戻り値: [{ player, salary, fee, from }]（from は他クラブの名前。自由契約は null）
export function marketOf(state, preview) {
  const season = state.season + 1, level = preview.level;
  const used = new Set([...preview.players, ...preview.retired].map((p) => p.name.join('|')));
  const roles = Object.entries(QUOTA).flatMap(([role, n]) => Array(n).fill(role));
  const clubs = [level, Math.min(3, level + 1), Math.max(1, level - 1)]
    .flatMap((l) => preview.world[l].filter((c) => c.name !== state.club.name));
  return Array.from({ length: FREE_COUNT + TRANSFER_COUNT }, (_, i) => {
    const id = `pro:s${season}m${i}`, r = (k, lo, hi) => randomInt(state.seed, PP.market, id, k, lo, hi);
    const free = i < FREE_COUNT, role = roles[(i * 5 + r(0, 0, 2)) % roles.length];
    const club = free ? null : clubs[r(1, 0, clubs.length - 1)];
    const target = free ? THRESH[level] + CLUB_CENTER + r(2, -10, 4) : club.strength + r(2, -3, 5);
    const age = free ? r(3, 20, 34) : r(3, 19, 30);
    const player = createClubPlayer(state.seed, { key: `pro-market#${season}`, id, role, target, age, no: 1, usedNames: used });
    player.play.season = { apps: 0, g: 0, a: 0 };
    const years = ageOn(player.born, 0), salary = Math.round((salaryFor(overall(player), years, level) * (free ? 1 : RAISE)) / 10) * 10;
    return { player, salary, fee: free ? 0 : Math.round((salary * feeK(years)) / 10) * 10, from: club?.name ?? null };
  });
}

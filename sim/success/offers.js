// 入団オファー2〜3件。能力が高いほど上の段階が混ざる。
import { TIER, THRESH, SCOUT_NOISE, ROLE_GAP } from './consts.js';
import { POOLS, clubProfile } from './league.js';
import { overall } from './player.js';
import { P, rand } from './rng.js';

export const expectedRole = (score, strength) => (score - strength >= ROLE_GAP.main ? 'main' : score - strength >= ROLE_GAP.rotation ? 'rotation' : 'young');
export function createOffers(seed, hero) {
  const score = overall(hero), seen = score + rand(seed, P.scout, hero.id, 0, -SCOUT_NOISE, SCOUT_NOISE);
  const top = seen >= THRESH[TIER.J1] ? TIER.J1 : seen >= THRESH[TIER.J2] ? TIER.J2 : TIER.J3;
  const count = rand(seed, P.offerCount, hero.id, 0, 2, 3);
  const used = new Set();
  return Array.from({ length: count }, (_, i) => {
    // 1件目は届いた中で一番上。2件目は1つ下（J3 が上限なら J3）。3件目は J3〜上限のどれか。
    const level = i === 0 ? top : i === 1 ? Math.max(TIER.J3, top - 1) : rand(seed, P.offerClub, hero.id, 100, TIER.J3, top);
    const pool = POOLS[level].filter((name) => !used.has(name));
    const name = pool[rand(seed, P.offerClub, hero.id, i, 0, pool.length - 1)];
    used.add(name);
    const club = clubProfile(seed, level, name);
    return { id: `o${i + 1}`, level, club: name, strength: club.strength, style: club.style, role: expectedRole(score, club.strength) };
  }).sort((a, b) => b.level - a.level || a.id.localeCompare(b.id));
}

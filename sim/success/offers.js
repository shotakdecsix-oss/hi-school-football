// 入団オファー2〜3件。能力が高いほど上の段階が混ざる。
import { TIER, THRESH, SCOUT_NOISE, ROLE_GAP } from './consts.js';
import { POOLS, clubProfile } from './league.js';
import { overall } from './player.js';
import { P, rand } from './rng.js';

export const expectedRole = (score, strength) => (score - strength >= ROLE_GAP.main ? 'main' : score - strength >= ROLE_GAP.rotation ? 'rotation' : 'young');
// options: { world, exclude, salt, record }。record（{ club, level }。卒業生の記録の入団先。B69）は必ず1件含める: 件数は変えず、同じ段階の1件（無ければ一番下）と差し替える。
// 2年目以降（契約満了の解雇）は、動いたあとのクラブ表（world）から、いまのクラブを除いて選ぶ。
export function createOffers(seed, hero, { world, exclude, salt, record } = {}) {
  const key = salt === undefined ? hero.id : `${hero.id}:${salt}`;
  const score = overall(hero), seen = score + rand(seed, P.scout, key, 0, -SCOUT_NOISE, SCOUT_NOISE);
  const top = seen >= THRESH[TIER.J1] ? TIER.J1 : seen >= THRESH[TIER.J2] ? TIER.J2 : TIER.J3;
  const count = rand(seed, P.offerCount, key, 0, 2, 3);
  const used = new Set();
  const offerOf = (id, level, name) => {
    const club = world ? world[level].find((c) => c.name === name) : clubProfile(seed, level, name);
    return { id, level, club: name, strength: club.strength, style: club.style, role: expectedRole(score, club.strength) };
  };
  const offers = Array.from({ length: count }, (_, i) => {
    // 1件目は届いた中で一番上。2件目は1つ下（J3 が上限なら J3）。3件目は J3〜上限のどれか。
    const level = i === 0 ? top : i === 1 ? Math.max(TIER.J3, top - 1) : rand(seed, P.offerClub, key, 100, TIER.J3, top);
    const pool = (world ? world[level].map((c) => c.name) : POOLS[level]).filter((name) => !used.has(name) && name !== exclude);
    const name = pool[rand(seed, P.offerClub, key, i, 0, pool.length - 1)];
    used.add(name);
    return offerOf(`o${i + 1}`, level, name);
  }).sort(order);
  if (!record || offers.some((o) => o.club === record.club)) return offers;
  const same = offers.findIndex((o) => o.level === record.level), at = same < 0 ? offers.length - 1 : same;
  offers[at] = offerOf(offers[at].id, record.level, record.club);
  return offers.sort(order);
}
const order = (a, b) => b.level - a.level || a.id.localeCompare(b.id);

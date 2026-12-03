import { AB, NAB } from '../engine/abil.js';
import { hashStr } from '../engine/core/rng.js';
import { FORMATIONS, ROLE } from '../data/formations.js';
import { matchKits } from '../data/kits.js';
import { RULES } from '../data/rules.js';
import { normTactics } from '../data/tactics.js';

export const WORLD_MATCH_RULES = { ...RULES.league, et: 15, ko: true, pk: true };

const ROLE_SKILLS = {
  [ROLE.G]: 'GKR GKC GK1 GKH GKD AGI CON',
  [ROLE.C]: 'TCK MRK POS ANT HED STR JMP',
  [ROLE.S]: 'CRS TCK ANT ACC SPD STM WRK',
  [ROLE.D]: 'PAS DEC ANT POS TCK CON',
  [ROLE.M]: 'PAS TRP DEC VIS WRK STM',
  [ROLE.W]: 'DRI TRP CRS ACC SPD OFF',
  [ROLE.A]: 'PAS TRP DEC VIS OFF DRI',
  [ROLE.F]: 'SHT TRP OFF CMP STR ACC',
};

function abilities(role, strengths) {
  // 設計書 §5.1: 全国トップ級は13〜15、世界トップは20。
  // 全能力の一律最大化を避け、フィールド能力の土台は16、役割の要は18.5、持ち味は20。
  const ab = Array.from({length:NAB}, (_, i) => i >= AB.GKR ? 5 : 16);
  if (role === ROLE.G) for (const skill of ['PAS','LNG','TRP','SHT','CRS','TCK','MRK','SET','OFF']) ab[AB[skill]] = 12;
  for (const skill of ROLE_SKILLS[role].split(' ')) ab[AB[skill]] = 18.5;
  for (const skill of strengths.split(' ')) ab[AB[skill]] = 20;
  return ab;
}

export function prepareWorldMatch(card) {
  const {id, title, teams} = card;
  return {
    id, title, venue: 'pro', homeName: teams[0].name, awayName: teams[1].name,
    colors: matchKits(teams.map(team => team.kit)),
    input: {
      seed: hashStr(id), rules: {...WORLD_MATCH_RULES}, changes: [],
      teams: teams.map((team, k) => ({
        formation: team.formation, tactics: normTactics(team.tactics), bench: [],
        players: team.players.map(([no, name, strengths], slot) => ({
          id: `${id}-${k}-${slot}`, no, name,
          ab: abilities(FORMATIONS[team.formation][slot][2], strengths),
        })),
      })),
    },
  };
}

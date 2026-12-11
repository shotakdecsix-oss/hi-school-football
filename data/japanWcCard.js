import { AB } from '../engine/abil.js';

// 2010年版と同じ主要能力・配分。既存の試作は比較対象として独立して残す。
const core = {
  GK: 'GKR GKC GK1 GKH GKD', CB: 'TCK MRK POS HED STR',
  LB: 'SPD STM TCK CRS', RB: 'SPD STM TCK CRS',
  DM: 'PAS TCK POS ANT', CM: 'PAS TRP DEC STM', AM: 'PAS VIS TRP OFF',
  LW: 'SPD DRI CRS ACC', RW: 'SPD DRI CRS ACC', FW: 'SHT OFF ACC HED',
};
const roleShape = {
  GK: { GKR: 8, GKC: 2, GK1: 2, GKH: -2, GKD: -10, POS: 18, ANT: 12, JMP: 18, AGI: 14, CMP: 12, SHT: -35, CRS: -30 },
  CB: { TCK: 3, MRK: 3, POS: 4, HED: -3, STR: -7, ANT: 13, JMP: 12, DRI: -15, CRS: -18 },
  LB: { SPD: 6, STM: 4, TCK: -3, CRS: -7, ACC: 12, WRK: 12, HED: -16, SHT: -14 },
  RB: { SPD: 6, STM: 4, TCK: -3, CRS: -7, ACC: 12, WRK: 12, HED: -16, SHT: -14 },
  DM: { PAS: 3, TCK: -2, POS: 1, ANT: -2, WRK: 12, DEC: 12, SHT: -14, CRS: -9 },
  CM: { PAS: 6, TRP: 2, DEC: 1, STM: -9, VIS: 12, LNG: 12, HED: -14, STR: -8 },
  AM: { PAS: 1, VIS: 6, TRP: 2, OFF: -9, DRI: 12, SET: 12, MRK: -18, TCK: -16 },
  LW: { SPD: 5, DRI: 1, CRS: -10, ACC: 4, AGI: 12, OFF: 12, HED: -15, TCK: -14 },
  RW: { SPD: 5, DRI: 1, CRS: -10, ACC: 4, AGI: 12, OFF: 12, HED: -15, TCK: -14 },
  FW: { SHT: 5, OFF: 5, ACC: 2, HED: -12, CMP: 12, STR: 10, TCK: -20, MRK: -18 },
};
const leagueBase = {
  'Jリーグ（1部制）': 121, J1: 121, J2: 107,
  '欧州主要1部': 125, '欧州主要2部': 111, 'その他1部': 123,
};

function makeAbilities(role, records, features, tournamentMinutes) {
  const { league, apps, starts, min, g, caps, nationalGoals, awards, outstanding } = records;
  const target = leagueBase[league]
    + Math.min(4, Math.floor(((caps ?? 0) + 10) / 20))
    + Math.min(2, Math.floor((nationalGoals ?? 0) / 8))
    + Math.round((apps + starts) / 4 + 4 * min / tournamentMinutes)
    + Math.min(3, g * 2)
    + (awards.length ? 2 : 0) + (outstanding ? 2 : 0);
  const important = core[role].split(' ');
  const shape = roleShape[role];
  const ab = Array(Object.keys(AB).length);
  for (const [key, index] of Object.entries(AB)) {
    const base = role !== 'GK' && key.startsWith('GK') ? 20
      : important.includes(key) ? target : target - (role === 'GK' ? 35 : 12);
    ab[index] = Math.max(10, Math.min(200, base + (shape[key] ?? 0) + (features[key] ?? 0))) / 10;
  }
  return ab;
}

export function makeJapanWcCards(wc, tournamentMinutes, sources, rows) {
  return rows.map((row) => {
    const [no, name, displayName, age, h, positions, club, league, totals, foot, options = {}] = row;
    const [apps, starts, min, g, caps, nationalGoals] = totals;
    const { awards = [], outstanding = false, traits = [], features = {}, src = [] } = options;
    const pos = positions.split(' ');
    const records = { club, league, apps, starts, min, g, caps, nationalGoals, awards, outstanding };
    return {
      id: `wc${wc}-${String(no).padStart(2, '0')}`,
      name, displayName, wc, no, pos, age, foot, h, traits, records,
      ab: makeAbilities(pos[0], records, features, tournamentMinutes),
      src: [...sources, ...src].map((source) => source + '（2026-12-11確認）'),
    };
  });
}

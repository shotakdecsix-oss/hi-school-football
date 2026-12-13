import { AB } from '../engine/abil.js';
import { WC_TRAITS, WC_STANDOUT } from './japanWcTraits.js';
import { withPlayTraits } from './japanWcPlayTraits.js';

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

// B23 段2: 得意・苦手・突出（SHO 2026-12-13 決定）。能力の単位は 0〜20（makeAbilities の結果）。
// 得意 +1.0・苦手 -0.8。総合（主要項目の平均）と外野27平均が変わらないよう、主要項目の中・外それぞれで
// 「触っていない項目」で釣り合わせる（1項目の下げ幅は最大 1.0）。突出は釣り合わせず、上限 17.0。
export const TRAIT_GOOD = 1.0, TRAIT_BAD = 0.8, TRAIT_CAP = 1.0, AB_MAX = 17.0;
export const OVR_MAX = 14.0; // 突出を足したあとの総合（主要項目の平均）の上限
export const STANDOUT_AMOUNT = { A: 3.4, S: 1.4, B: 1.8 };
export const STANDOUT_TWO = 0.75; // 突出の能力が2つのときは各75%
const keysOf = (s) => (s ? s.split(' ') : []);

// 既存の features と新しい指定が同じ項目にかかるときの整理。戻り値: { features, good, bad, standout }
export function planTraits(id, features) {
  const [goodStr = '', badStr = ''] = WC_TRAITS[id] ?? [];
  const so = WC_STANDOUT[id];
  const soKeys = so ? keysOf(so[1]) : [];
  const f = { ...features };
  const good = [];
  for (const k of keysOf(goodStr)) {
    if (soKeys.includes(k)) continue; // 突出が置き換える
    if ((f[k] ?? 0) >= TRAIT_GOOD * 10) continue; // 既存の features が同じ以上ならそのまま
    delete f[k]; good.push(k);
  }
  for (const k of soKeys) delete f[k];
  return { features: f, good, bad: keysOf(badStr), standoutTier: so?.[0], standout: soKeys };
}

export function applyTraits(role, ab, plan) {
  const { good, bad, standoutTier, standout } = plan;
  if (!good.length && !bad.length && !standout.length) return ab;
  const out = ab.slice();
  const gk5 = Object.keys(AB).filter((k) => k.startsWith('GK'));
  const field = Object.keys(AB).filter((k) => !k.startsWith('GK'));
  const coreKeys = core[role].split(' ');
  const pools = role === 'GK' ? [gk5, field] : [coreKeys, field.filter((k) => !coreKeys.includes(k))];
  const delta = {};
  for (const k of good) delta[k] = TRAIT_GOOD;
  for (const k of bad) delta[k] = -TRAIT_BAD;
  for (const pool of pools) {
    const touched = pool.filter((k) => k in delta);
    const free = pool.filter((k) => !(k in delta) && !standout.includes(k));
    if (!touched.length || !free.length) continue;
    const pos = touched.reduce((s, k) => s + Math.max(0, delta[k]), 0), neg = touched.reduce((s, k) => s + Math.min(0, delta[k]), 0);
    const room = TRAIT_CAP * free.length;
    if (pos + neg > room && pos > 0) { const r = Math.max(0, room - neg) / pos; for (const k of touched) if (delta[k] > 0) delta[k] *= r; }
    else if (pos + neg < -room && neg < 0) { const r = Math.max(0, room - pos) / -neg; for (const k of touched) if (delta[k] < 0) delta[k] *= r; }
    const net = touched.reduce((s, k) => s + delta[k], 0);
    for (const k of free) delta[k] = -net / free.length;
  }
  for (const [k, d] of Object.entries(delta)) out[AB[k]] = Math.max(1, Math.min(AB_MAX, out[AB[k]] + d));
  if (standout.length) {
    const w = standout.length > 1 ? STANDOUT_TWO : 1;
    for (const k of standout) out[AB[k]] = Math.min(AB_MAX, out[AB[k]] + STANDOUT_AMOUNT[standoutTier] * w);
  }
  const res = out.map((v) => Math.round(v * 10) / 10);
  // 突出は釣り合わせない決定の副作用で総合が上限を超えるカードは、超えた分を突出していない主要項目から下げる（突出した能力は変えない）。
  if (standout.length && role !== 'GK') {
    const mean = () => coreKeys.reduce((t, k) => t + res[AB[k]], 0) / coreKeys.length;
    const free = coreKeys.filter((k) => !standout.includes(k));
    for (let i = 0; i < 200 && free.length && mean() > OVR_MAX + 1e-9; i++) {
      const k = free.reduce((a, b) => (res[AB[a]] >= res[AB[b]] ? a : b));
      res[AB[k]] = Math.round((res[AB[k]] - 0.1) * 10) / 10;
    }
  }
  // GK は GK専用5項目の最低が外野27項目の最高を上回る（既存の規則）。釣り合わせで下がった分がこれを割るときは床まで戻す。
  if (role === 'GK') {
    const floor = Math.round((Math.max(...res.slice(0, AB.GKR)) + 0.1) * 10) / 10;
    for (const k of gk5) if (res[AB[k]] < floor) res[AB[k]] = floor;
  }
  return res;
}

export function makeJapanWcCards(wc, tournamentMinutes, sources, rows) {
  return rows.map((row) => {
    const [no, name, displayName, age, h, positions, club, league, totals, foot, options = {}] = row;
    const [apps, starts, min, g, caps, nationalGoals] = totals;
    const { awards = [], outstanding = false, traits = [], features: baseFeatures = {}, src = [] } = options;
    const id = `wc${wc}-${String(no).padStart(2, '0')}`;
    const plan = planTraits(id, baseFeatures);
    const features = plan.features;
    const pos = positions.split(' ');
    const records = { club, league, apps, starts, min, g, caps, nationalGoals, awards, outstanding };
    return {
      id,
      name, displayName, wc, no, pos, age, foot, h, traits: withPlayTraits(id, traits), records,
      ab: applyTraits(pos[0], makeAbilities(pos[0], records, features, tournamentMinutes), plan),
      src: [...sources, ...src].map((source) => source + '（2026-12-11確認）'),
    };
  });
}

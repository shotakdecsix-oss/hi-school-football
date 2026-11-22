// 県リーグの段（K1〜K6）。自校の組だけ実際に試合をし、他の組は簡易結果で順位を決め、年度末に昇降格する。
// 実際の神奈川: K1(10校)・K2(10校)・K3以下は地区別の組。ここでは検証用に、段ごとの校数と組数を profile.tiers で決める。
import { hash4, hashStr } from '../engine/core/rng.js';
import { PURPOSE } from './rng.js';
import { simpleResult, powerOf } from './competitions.js';

export const TIER_SIZE = 10; // 1組の校数

// 開始時の自校の段（学校の格 rep.std から。弱小 K6・標準 K4・強豪 K2）
export function ownStartTier(state, profile) {
  const std = state.schools[state.ownSchool]?.rep?.std ?? 0, n = profile.tiers.length;
  return Math.min(n - 1, std >= 90 ? 1 : std >= 40 ? Math.min(3, n - 1) : n - 1);
}
export const tierName = (profile, tier, block) => {
  const t = profile.tiers[tier];
  return t.blocks > 1 ? `${t.code}・${String.fromCharCode(65 + block)}組` : t.code;
};
// 段ごとに強い順の蛇行で組へ分ける（各組の強さをそろえる）
function splitBlocks(state, ids, blocks) {
  const sorted = ids.slice().sort((a, b) => powerOf(state, b) - powerOf(state, a) || a.localeCompare(b));
  const out = Array.from({ length: blocks }, () => []);
  sorted.forEach((id, i) => {
    const r = Math.floor(i / blocks), k = i % blocks;
    out[r % 2 ? blocks - 1 - k : k].push(id);
  });
  return out;
}
const capacity = profile => profile.tiers.map(t => t.blocks * TIER_SIZE);
export function hasTiers(profile) { return Array.isArray(profile?.tiers) && capacity(profile).reduce((a, b) => a + b, 0) <= profile.schoolCount; }
function setTier(state, ids, tier, blocks) {
  splitBlocks(state, ids, blocks).forEach((list, b) => list.forEach(id => { state.schools[id].tier = tier; state.schools[id].block = b; }));
}
// 最初の年: 自校を開始の段へ、他校は強い順に上の段から埋める
export function assignInitialTiers(state, profile, teams) {
  const cap = capacity(profile), ownTier = ownStartTier(state, profile);
  const others = teams.filter(id => id !== state.ownSchool).sort((a, b) => powerOf(state, b) - powerOf(state, a) || a.localeCompare(b));
  const members = cap.map(() => []);
  members[ownTier].push(state.ownSchool);
  let t = 0;
  for (const id of others) { while (t < cap.length && members[t].length >= cap[t]) t++; if (t < cap.length) members[t].push(id); }
  members.forEach((ids, tier) => setTier(state, ids, tier, profile.tiers[tier].blocks));
  for (const id of others.slice(cap.reduce((a, b) => a + b, 0) - 1)) { state.schools[id].tier = -1; state.schools[id].block = 0; } // リーグに入りきらない学校（リーグ外）
}
export function blockTeams(state, profile, tier, block) {
  return Object.values(state.schools).filter(s => s.tier === tier && s.block === block && !s.nationalGuest).map(s => s.id)
    .sort((a, b) => (a === state.ownSchool ? -1 : b === state.ownSchool ? 1 : a.localeCompare(b)));
}
// 他の組の1年分（総当たり2回）を簡易結果で。[id, 勝点, 得失差, 得点] の順位表
function simulatedTable(state, ids, year) {
  const row = Object.fromEntries(ids.map(id => [id, { id, pts: 0, gd: 0, gf: 0 }]));
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    const m = { id: `L${year}-${a}-${b}`, home: a, away: b, rules: { ko: false } };
    const r = simpleResult(state, m);
    row[a].gf += r.h; row[b].gf += r.a; row[a].gd += r.h - r.a; row[b].gd += r.a - r.h;
    if (r.h === r.a) { row[a].pts++; row[b].pts++; } else row[r.h > r.a ? a : b].pts += 3;
  }
  return Object.values(row).sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.id.localeCompare(y.id));
}
// 年度末: 昇降格。段の境目ごとに下の段の上位 q 校が昇格、上の段の下位 q 校が降格
export const PROMOTE_Q = [2, 2, 4, 6, 8];
export function promoteRelegate(state, profile, year, ownLeague) {
  const rows = []; // {id, tier, block, pos, ppg}
  profile.tiers.forEach((t, tier) => {
    for (let block = 0; block < t.blocks; block++) {
      const ids = blockTeams(state, profile, tier, block);
      let table;
      if (ownLeague && ownLeague.tier === tier && ownLeague.block === block) {
        table = ownLeague.table.map(r => ({ id: r[0], pts: r[7], gd: r[5] - r[6], gf: r[5] }));
      } else table = simulatedTable(state, ids, year);
      const games = (ids.length - 1) * 2 || 1;
      table.forEach((r, pos) => rows.push({ id: r.id, tier, block, pos, ppg: r.pts / games, gd: r.gd, key: hash4(state.meta.seed, PURPOSE.draw, hashStr(`lg${year}`), hashStr(r.id)) }));
    }
  });
  const moves = [];
  for (let t = 1; t < profile.tiers.length; t++) {
    const q = PROMOTE_Q[t - 1] ?? 2;
    const lower = rows.filter(r => r.tier === t).sort((a, b) => a.pos - b.pos || b.ppg - a.ppg || b.gd - a.gd || a.key - b.key).slice(0, q);
    const upper = rows.filter(r => r.tier === t - 1).sort((a, b) => b.pos - a.pos || a.ppg - b.ppg || a.gd - b.gd || a.key - b.key).slice(0, q);
    lower.forEach(r => moves.push([r.id, t, t - 1])); upper.forEach(r => moves.push([r.id, t - 1, t]));
  }
  const next = new Map(rows.map(r => [r.id, r.tier]));
  for (const [id, , to] of moves) next.set(id, to);
  profile.tiers.forEach((t, tier) => {
    const ids = [...next].filter(([, v]) => v === tier).map(([k]) => k);
    setTier(state, ids, tier, t.blocks);
  });
  return moves;
}

// 会場（ピッチ・観客席）の決め方。見た目だけ（エンジン・結果に影響しない）。方針は docs/会場の素案_2026-11-22.md（SHO 確認済み）。
// 学校の設備レベル 0〜3（school.facility。無ければ、自校は公立 0・私立 2、他校は校IDから決める）→ 会場 id（render/venue.js）。
import { hashStr } from '../engine/core/rng.js';

export const FACILITY_MAX = 3;
export const VENUE_ORDER = ['yard', 'dirt', 'turf', 'turf2', 'pro'];
const BY_LEVEL = ['yard', 'dirt', 'turf', 'turf2'];

// 学校の設備レベル。school.facility（0〜3の整数）があればそれ。他校は 公立 0〜2・私立 1〜3 を校IDで固定。
export function facilityOf(school, id = '', own = false) {
  const f = school?.facility;
  if (Number.isInteger(f) && f >= 0 && f <= FACILITY_MAX) return f;
  if (own) return school?.kind === 'private' ? 2 : 0;
  const h = hashStr(String(school?.id ?? id)) % 100;
  return school?.kind === 'private' ? (h < 20 ? 1 : h < 70 ? 2 : 3) : (h < 50 ? 0 : h < 85 ? 1 : 2);
}
const atLeast = (id, floor) => VENUE_ORDER[Math.max(VENUE_ORDER.indexOf(id), VENUE_ORDER.indexOf(floor))];

// 会場 id。host はホーム校の id。comp が無いとき（練習試合）・リーグはホーム校の設備。
// カップ: 決勝・全国は pro、準決勝は turf2・準々決勝は turf 以上（開催校の設備が上ならそちら）、それ以前は開催校の設備。
export function venueOf(state, comp, round, host) {
  const own = host === state.ownSchool, base = BY_LEVEL[facilityOf(state.schools?.[host], host, own)];
  if (!comp || comp.kind !== 'cup') return base;
  if (comp.code === 'national') return 'pro';
  // 途中から参加する学校のある大会は、参加数より日程の回戦数を優先する。旧データには日程がない場合もある。
  const total = comp.plan?.days?.length || Math.max(1, Math.ceil(Math.log2(Math.max(2, comp.teams?.length || 2)))), left = total - round;
  return left <= 0 ? 'pro' : left === 1 ? atLeast(base, 'turf2') : left === 2 ? atLeast(base, 'turf') : base;
}

// 特性のレベル（B41 第2段。docs/design/success-trait-levels-2026-12-08.md §3）。高校側（B82）でも同じ表を使う。
// main・sub は能力名（engine/abil.js の AB）。top は Lv3 の名前。加点は試合の入力の能力（0〜20）に足す量で [Lv2, Lv3]。
export const TIER_ADD = { main: [1, 2], sub: [0, 1] };
const t = (main, sub, top) => ({ main, sub, top });
export const TRAIT_TIERS = {
  run_behind: t('OFF', 'ACC', '裏抜けの名手'),
  cut_in: t('DRI', 'AGI', '切れ込みの名手'),
  one_touch: t('TRP', 'PAS', 'ダイレクトの名手'),
  long_shot: t('SHT', 'CMP', 'ミドルの名手'),
  long_feed: t('LNG', 'VIS', '精密ロングフィード'),
  body_block: t('TCK', 'POS', '鉄壁ブロック'),
  free_kick: t('SET', 'CRS', 'FKの名手'),
  long_throw: t('STR', 'SET', '超ロングスロー'), // 投げる距離は特性で固定。加点は距離を伸ばさない
  pk_master: t('CMP', 'SHT', 'PKの達人'),
  late_hero: t('STM', 'WRK', '90分の男'),
  clutch: t('CMP', 'DEC', '不屈'),
};
// その特性のレベル lv（1〜3）の加点 [[能力名, 量]]。Lv1 は空
export function tierBonus(id, lv) {
  const tier = TRAIT_TIERS[id];
  if (!tier || !(lv >= 2)) return [];
  return ['main', 'sub'].map((k) => [tier[k], TIER_ADD[k][lv - 2]]).filter(([, n]) => n > 0);
}

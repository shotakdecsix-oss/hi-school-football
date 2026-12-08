// 特性のレベル（B41 第2段。設計 docs/design/success-trait-levels-2026-12-08.md §3）。高校側（B82）と共通の表。
// main は主の能力、sub は副の能力、top は Lv3 の名前。TIER_BONUS は [主の加点, 副の加点] をレベルごとに持つ。
// 戻し方: TIER_BONUS を全部 0 にすると、試合の効きはレベル制の前と同じ。
export const TIER_BONUS = { 2: [1, 0], 3: [2, 1] };
const t = (main, sub, top) => ({ main, sub, top });
export const TRAIT_TIERS = {
  run_behind: t('OFF', 'ACC', '裏抜けの名手'),
  cut_in: t('DRI', 'AGI', '切れ込みの名手'),
  one_touch: t('TRP', 'PAS', 'ダイレクトの名手'),
  long_shot: t('SHT', 'CMP', 'ミドルの名手'),
  long_feed: t('LNG', 'VIS', '精密ロングフィード'),
  body_block: t('TCK', 'POS', '鉄壁ブロック'),
  free_kick: t('SET', 'CRS', 'FKの名手'),
  long_throw: t('STR', 'SET', '超ロングスロー'), // 投げる距離は特性で固定。加点はスローを伸ばさない（§4）
  pk_master: t('CMP', 'SHT', 'PKの達人'),
  late_hero: t('STM', 'WRK', '90分の男'),
  clutch: t('CMP', 'DEC', '不屈'),
};

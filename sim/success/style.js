// 主人公のプレースタイル（保持・標準・直接）。標準は効きなし。設計 docs/設計/サクセス年度またぎ.md §5。
import { AB } from '../../engine/abil.js';
import { STYLE_FIT, STYLE_PICK_GAP, STYLE_PICK_BIAS, STYLE_WEIGHT } from './consts.js';

const avg = (ab, names) => names.reduce((n, k) => n + ab[AB[k]], 0) / names.length;
// 能力の傾向から決める初期スタイル
export function initialStyle(hero) {
  const hold = avg(hero.play.ab, ['PAS', 'TRP', 'VIS', 'DEC']), direct = avg(hero.play.ab, ['SPD', 'ACC', 'LNG', 'OFF']);
  const d = hold - direct - STYLE_PICK_BIAS;
  return d >= STYLE_PICK_GAP ? 'hold' : d <= -STYLE_PICK_GAP ? 'direct' : 'std';
}
// 監督のスタイルとの相性（評価の初期値への加減）。標準・スタイルなし（旧セーブ）は 0
export const styleFit = (hero, managerStyle) => (!hero.style || hero.style === 'std' ? 0 : hero.style === managerStyle ? STYLE_FIT.same : STYLE_FIT.diff);
// 練習の成長の倍率: 得意スタイルが重い場面なら ×growth
export const styleGrowth = (hero, sceneId) => ((STYLE_WEIGHT[hero.style]?.[sceneId] ?? 1) > 1 ? STYLE_FIT.growth : 1);

// エクストリーム発動中の、画面の縁の虹色オーラ（見た目だけ。タップは通す）。
import {html} from './vendor/preact-htm.js';

export const EXTREME_PREF = 'match.extreme'; // 表示設定（端末内の保存。セーブには入らない）
export const auraClass = (on, quality) => `extreme-aura${on ? ' on' : ''}${quality === 0 ? ' lite' : ''}`;
export function ExtremeAura({ on, quality }) {
  return html`<div class=${auraClass(on, quality)} aria-hidden="true"><i></i></div>`;
}

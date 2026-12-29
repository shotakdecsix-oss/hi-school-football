import { html } from './vendor/preact-htm.js';
import { GUIDE_NAME } from './guideRules.js';

// 雇う女子マネージャーの立ち絵（SHOがGeminiで生成。assets/guide/）。在籍枠の順番で決まり、人数が変わっても同じ枠は同じ絵。
// 案内役（ui/guide.js）とは別の人で、こちらだけが人数・費用・効果に数えられる。
// 雇う子の名前（何人目かで決まる。保存しない。名前はここだけで変える）
export const HIRED_NAMES = ['ゆい', 'さくら', 'はるか'];

export function ManagerPortrait({ slot }) {
  return html`<img src=${new URL(`../assets/guide/hired${slot + 1}.webp`, import.meta.url).href} width="94" height="132" alt=${`女性マネージャー ${HIRED_NAMES[slot]}（雇用 ${slot + 1}人目）`}/>`;
}

// 固定の案内役（立ち絵は吹き出しと同じ assets/guide/normal.webp）。人数・費用・効果には数えず、解雇もない。
export function GuidePortrait() {
  return html`<img src=${new URL('../assets/guide/normal.webp', import.meta.url).href} width="121" height="132" alt=${`案内役の${GUIDE_NAME}`}/>`;
}

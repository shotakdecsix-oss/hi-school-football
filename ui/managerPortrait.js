import { html } from './vendor/preact-htm.js';

// 雇う女子マネージャーの立ち絵（SHOがGeminiで生成。assets/guide/）。在籍枠の順番で決まり、人数が変わっても同じ枠は同じ絵。
// 案内役（ui/guide.js）とは別の人で、こちらだけが人数・費用・効果に数えられる。
export function ManagerPortrait({ slot }) {
  return html`<img src=${new URL(`../assets/guide/hired${slot + 1}.webp`, import.meta.url).href} width="94" height="132" alt=${`女性マネージャー ${slot + 1}人目`}/>`;
}

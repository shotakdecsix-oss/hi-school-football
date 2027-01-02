// 全モード共通の順位表。行の表示内容と境界は呼び出し側が渡す。
import { html } from './vendor/preact-htm.js';

export function StandingsTable({ class: tableClass = '', label, caption, rows, cuts = [] }) {
  const head = ['順', 'チーム', '試', '勝', '分', '敗', '差', '点'];
  return html`<table class=${`standings-table ${tableClass}`} aria-label=${label}>
    ${caption ? html`<caption>${caption}</caption>` : null}
    <thead><tr>${head.map((h, i) => html`<th scope="col" class=${i >= 3 && i <= 5 ? 'standings-detail' : ''}>${h}</th>`)}</tr></thead>
    <tbody>${rows.map((row, index) => html`<tr key=${row.key} class=${row.class}>
      ${row.cells.map((c, i) => i === 1 ? html`<th scope="row">${c}</th>` : html`<td class=${i >= 3 && i <= 5 ? 'standings-detail' : ''}>${c}</td>`)}
      </tr>${cuts.filter(c => c.after === index).map(c => html`<tr class="standings-cut" key=${c.label}><td colspan="8">${c.label}</td></tr>`)}`)}</tbody>
  </table>`;
}

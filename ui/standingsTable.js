// 順位表の共通部品（代表・J）。列と行の見た目は呼ぶ側が渡す。
import { html } from './vendor/preact-htm.js';

// head=列の見出し、rows=行 [{key, class, cells}]（2列目はチーム名の見出し）、cut=この行の下に通過の線と言葉 {after, label}
export function StandingsTable({ class: tableClass, label, head, rows, cut = null }) {
  return html`<table class=${tableClass} aria-label=${label}>
    <thead><tr>${head.map((h) => html`<th>${h}</th>`)}</tr></thead>
    <tbody>${rows.map((row, index) => html`<tr key=${row.key} class=${row.class}>
        ${row.cells.map((c, i) => (i === 1 ? html`<th scope="row">${c}</th>` : html`<td>${c}</td>`))}
      </tr>${cut && index === cut.after ? html`<tr class="nat-cut" key="cut"><td colspan=${head.length}>▲ ${cut.label}</td></tr>` : null}`)}</tbody>
  </table>`;
}

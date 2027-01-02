// 日付・節などの見出しと行の内容を受け取る日程一覧。
import { html } from './vendor/preact-htm.js';

export function ScheduleList({ rows, empty, class: className = 'fixture-pages', rowTag = 'article', containerTag = 'div', header, children }) {
  return html`<${containerTag} class=${className}>${header}${rows.map(row => html`<${rowTag} key=${row.key} class=${row.class} style=${row.style} aria-current=${row.current || null}>${row.period}${row.content}</${rowTag}>`)}${children}${!rows.length && empty ? html`<p class="empty-state">${empty}</p>` : null}</${containerTag}>`;
}

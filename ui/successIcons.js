import { html } from './vendor/preact-htm.js';

const paths = {
  week: 'M5 5h14v15H5zM8 3v4m8-4v4M5 10h14m-10 5h3m3 0h1',
  camp: 'm2 19 7-12 4 7 3-5 6 10H2zm5-9 2 2 2-2M17 4h.01',
  player: 'M19 20v-2a3 3 0 0 0-3-3H8a3 3 0 0 0-3 3v2m11-12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  team: 'M12 3c3 2 5 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6c3 0 5-1 8-3zm0 5v8m-4-4h8',
  table: 'M5 19h14M7 16v-4m5 4V5m5 11V8',
  cups: 'M8 4h8v7a4 4 0 0 1-8 0zM8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 3v5m-4 0h8',
  target: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 7-7m-4 0h4v4',
  train: 'M3 18h18M6 15l2.5-9h1l2.5 9m-7 0h8m1-4 1.5-6h1l2.5 6m-6 0h7',
  trait: 'M12 3v7m0 4v7M3 12h7m4 0h7m-5-4 2-2m-2 10 2 2m-10-2-2 2m2-10L6 6',
  instr: 'M5 19 19 5m-7 0h7v7M5 9V5h4m10 10v4h-4',
  body: 'M4 10v4m3-6v8m10-8v8m3-6v4M7 12h10',
  tech: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9-3 3 2-1 4h-4l-1-4zM12 9V3m3 8 5-2m-6 6 3 4m-7-4-3 4m2-8L4 9',
  report: 'M6 4h12v16H6zM9 8h6m-6 4h6m-6 4h4',
  talk: 'M4 5h16v11h-8l-5 4v-4H4zM8 9h8m-8 4h5',
  next: 'm10 6 6 6-6 6',
  transfer: 'M3 7h16m-4-4 4 4-4 4m6 6H5m4-4-4 4 4 4',
};

export function SuccessIcon({ name }) {
  return html`<svg class="sx-icon" width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d=${paths[name]}/>
  </svg>`;
}

export function SuccessHeading({ icon, label, children }) {
  return html`<header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name=${icon}/></span>
    <div>${label ? html`<span class="eyebrow">${label}</span>` : null}<h2>${children}</h2></div>
  </header>`;
}

import { html } from './vendor/preact-htm.js';

const paths = {
  home: 'M3 10 12 3l9 7M5 9v12h14V9M10 21v-6h4v6',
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
  story: 'M4 5h5a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H4zm16 0h-5a3 3 0 0 0-3 3v11a2 2 0 0 1 2-2h6z',
  talk: 'M4 5h16v11h-8l-5 4v-4H4zM8 9h8m-8 4h5',
  next: 'm10 6 6 6-6 6',
  transfer: 'M3 7h16m-4-4 4 4-4 4m6 6H5m4-4-4 4 4 4',
  wallet: 'M20 8V6H6a2 2 0 0 0 0 4h14v9H6a2 2 0 0 1-2-2V8m16 4h-4v4h4',
  mind: 'M9 18h6m-5 3h4M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3m-3.5 3.5v2',
  pulse: 'M3 12h4l2-5 4 10 2-5h6',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4',
  rain: 'M7 14a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.6 1.5A3.3 3.3 0 0 1 17 14zM8 17l-1 3m6-3-1 3m6-3-1 3',
  wind: 'M3 8h10a2.5 2.5 0 1 0-2.5-2.5M3 12h15a2.5 2.5 0 1 1-2.5 2.5M3 16h8',
  rest: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  kit: 'M4 9h16v10H4zM4 13h16M9 9V6h6v3m-4 4v2h2v-2',
  speed: 'M4 17a8 8 0 1 1 16 0M12 17l4-5M6.5 12.5h.01M12 9v.01M17.5 12.5h.01',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12 5 5 9-10',
  trash: 'M4 7h16M10 4h4M6 7l1 13h10l1-13M10 11v6m4-6v6',
  save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  load: 'M12 4v10m-4-4 4 4 4-4M5 19h14',
  skip: 'M5 5l9 7-9 7zM18 5v14',
  stairs: 'M3 20h5v-5h5v-5h5V5h3',
  flag: 'M6 21V4m0 1h11l-2.5 4L17 13H6',
  star: 'm12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.7l-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z',
  medal: 'M8 3h8l-3 6m-2 0L8 3m4 18a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  crown: 'M4 18h16l1-10-5 4-4-7-4 7-5-4z',
  band: 'M5 8h14v8H5zM9 8v8m6-8v8',
  ball: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-9-3 3.5 2.6-1.4 4.1H9.9l-1.4-4.1zM12 9V3m3.5 8.6L20 10m-5.9 5.7 2.7 3.8m-9.6 0 2.7-3.8M8.5 11.6 4 10',
  finish: 'M6 21V3m0 2h12v9H6m4-9v9m4-9v9M6 9.5h12', // ゴールの旗（チェッカー）。「終了」を添えて使う
  highlight: 'm12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z', // 見せ場（ハイライト）
};

export function LineIcon({ name, className = 'line-icon' }) {
  return html`<svg class=${className} width="16" height="16" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d=${paths[name]}/>
  </svg>`;
}

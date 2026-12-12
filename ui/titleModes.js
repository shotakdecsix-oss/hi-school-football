// タイトル画面のモードのカード（同じ形で横に4枚）。絵は自作の線画で、ロゴ・エンブレムは使わない。説明は「？」に出す。
import { html, useRef, useState } from './vendor/preact-htm.js';

const ART = {
  // 校舎と旗
  hs: 'M6 42h36M10 42V22h28v20M8 22l16-10 16 10M24 12V4h9l-3 3 3 3h-9M21 42v-9h6v9M15 27h3M30 27h3M15 34h3M30 34h3',
  // 星と選手
  success: 'M24 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1zM24 27a4 4 0 1 0 0 8a4 4 0 1 0 0-8M14 44c1-6 5-8 10-8s9 2 10 8',
  // 優勝杯
  league: 'M14 6h20v12a10 10 0 0 1-20 0zM14 10H7c0 7 3 10 8 10M34 10h7c0 7-3 10-8 10M24 28v9M16 43h16M19 37h10v6H19z',
  // 地球
  national: 'M24 5a19 19 0 1 0 0 38a19 19 0 1 0 0-38M5 24h38M24 5c-11 10-11 28 0 38M24 5c11 10 11 28 0 38',
};
const LOCK = 'M12 22h24v18H12zM17 22v-6a7 7 0 0 1 14 0v6';
const art = (d, cls) => html`<svg class=${cls} viewBox="0 0 48 48" aria-hidden="true"><path d=${d}/></svg>`;

// 3モード共通のボタン（位置と言葉は同じ）
export function ModeActions({ label, busy, canContinue, onNew, onContinue, onLoad, status }) {
  return html`<div class="title-actions" role="group" aria-label=${`${label}の開始`}>
    <button class=${canContinue ? '' : 'primary'} disabled=${busy} onClick=${onNew}>はじめから</button>
    <button class=${canContinue ? 'primary' : ''} disabled=${busy || !canContinue} onClick=${onContinue}>続きから</button>
    <button disabled=${busy} onClick=${onLoad}>読み込む</button>${status}</div>`;
}

// schoolHelp: 高校監督の「？」に出す文（県名・開始日・実在校の注記）。actions: 高校監督のボタン。saves: 続きがあるか
export function TitleModes({ schoolHelp, actions, busy, saves }) {
  const dialog = useRef(), [open, setOpen] = useState(null);
  const entry = (label, page, canContinue) => {
    const go = (name) => () => { location.href = `./${page}?go=${name}`; };
    return html`<${ModeActions} label=${label} busy=${busy} canContinue=${canContinue} onNew=${go('new')} onContinue=${go('continue')} onLoad=${go('load')}/>`;
  };
  const modes = [
    { key: 'hs', name: '高校監督', help: ['春から始まる、監督の一年。', ...schoolHelp], body: actions },
    { key: 'success', name: 'サクセス', help: ['専属コーチとして、プロ入りした選手を引退まで支えます。', '横向きで遊びます。'], body: entry('サクセス', 'success.html', saves.success) },
    { key: 'league', name: 'Jリーグ', help: ['GM兼監督としてプロリーグを戦います。', '横向きで遊びます。'], body: entry('Jリーグ', 'pro.html', saves.league) },
    { key: 'national', name: '日本代表', help: ['日本代表の監督として、親善試合・W杯予選・アジアカップ・W杯の4年周期を戦います。', '横向きで遊びます。'], body: entry('日本代表', 'national.html', saves.national) },
  ];
  // 版違いで「続きから」が使えないときは、理由を説明の先頭に出す
  const show = (m) => { const why = saves.why?.[m.key]; setOpen(why ? { ...m, help: [why, ...m.help] } : m); dialog.current.showModal(); };
  return html`${modes.map((m) => html`<section key=${m.key} class=${m.soon ? 'title-mode soon' : 'title-mode'} aria-label=${m.name} aria-disabled=${m.soon ? 'true' : null}>
      ${m.help ? html`<button class="title-help" aria-label=${`${m.name}の説明`} aria-haspopup="dialog" onClick=${() => show(m)}>？</button>` : null}
      ${art(ART[m.key], 'title-art')}
      <h2>${m.name}</h2>
      ${m.soon ? html`<div class="title-soon">${art(LOCK, 'title-lock')}<span lang="en">Coming soon</span></div>` : m.body}
    </section>`)}
    <dialog ref=${dialog} aria-labelledby="title-help-heading">
      <div class="dialog-heading"><h2 id="title-help-heading">${open?.name}</h2><button onClick=${() => dialog.current.close()}>閉じる</button></div>
      ${open?.help.map((line) => html`<p>${line}</p>`)}
    </dialog>`;
}

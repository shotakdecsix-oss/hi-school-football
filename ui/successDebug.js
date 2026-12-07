// テスト用パネル（?debug=nt のときだけ successApp.js が出す）。通常の画面には出ない。見た目はこのファイル内で完結する。
import { html, useState } from './vendor/preact-htm.js';
import { NT_TEAMS, NT_CUPS } from '../sim/success/consts.js';
import { debugLevel, debugCupIds } from '../sim/success/debugNt.js';
import { overall } from '../sim/success/player.js';
import { ability } from './successText.js';

const box = { position: 'fixed', left: '6px', bottom: '6px', zIndex: 90, maxWidth: 'min(420px, 92vw)', maxHeight: '85vh', overflow: 'auto',
  background: '#2a1a00', color: '#fff', border: '2px dashed #ffb300', borderRadius: '8px', padding: '4px 8px', fontSize: '13px' };
const row = { display: 'flex', flexWrap: 'wrap', gap: '4px', margin: '4px 0', alignItems: 'center' };

export function DebugNt({ state, onCopy, onAbility, onWindow, onOffseason, onForceWindow, onForceCup }) {
  const [busy, setBusy] = useState(false);
  // 先に「処理中」を描いてから重い処理をする
  const run = (fn) => () => { setBusy(true); setTimeout(() => { try { fn(); } finally { setBusy(false); } }, 30); };
  const button = (label, fn) => html`<button disabled=${busy} onClick=${run(fn)}>${label}</button>`;
  const playing = state && state.phase !== 'retired' && state.club, cups = state ? debugCupIds(state) : [];
  return html`<details style=${box}><summary>テスト用（代表）${busy ? '・処理中…' : ''}</summary>
    <p style=${{ margin: '4px 0' }}>テスト用の保存枠を使用中。通常のセーブは書き換えません。</p>
    <div style=${row}>${button('テスト用：通常のセーブを複製して開く', onCopy)}</div>
    ${playing ? html`
      <div style=${row}>能力（総合 ${ability(overall(state.hero))}）：${Object.keys(NT_TEAMS).reverse().map((t) => button(`${t === 'a' ? 'A代表' : t === 'u23' ? 'U-23' : 'U-20'}級 ${ability(debugLevel(t))}`, () => onAbility(t)))}</div>
      <div style=${row}>${button('テスト用：次の窓の週へ', onWindow)}${button('テスト用：次のオフへ', onOffseason)}</div>
      <div style=${row}>招集を強制：${state.phase === 'offseason' ? cups.map((id) => button(NT_CUPS[id].name, () => onForceCup(id))) :
        Object.keys(NT_TEAMS).reverse().map((t) => button(NT_TEAMS[t].name, () => onForceWindow(t)))}</div>
      <p style=${{ margin: '4px 0' }}>進める間の試合は簡易の結果（出番なし）。</p>` : html`<p style=${{ margin: '4px 0' }}>入団済みのテスト用セーブを開くと、他のボタンが出ます。</p>`}
  </details>`;
}

// 設定画面（⚙）の「見た目」: プリセット（ポップ・ダーク・カスタム）・基本 4 色・アクセントの追従/固定・プレビュー・標準に戻す。
import {html} from './vendor/preact-htm.js';
import {DEFAULT_CUSTOM, deriveVars, normalizeCustom, MIN_TEXT} from './themeCore.js';
import {contrastRatio} from './onAccent.js';

const POP = {'--bg-app': '#D8F0DF', '--bg-panel': '#FDF6E3', '--bg-tile': '#FFFDF5', '--text-main': '#2B241D', '--ds-text-muted': '#645646', '--ds-border': '#3A2E25', '--home-accent': '#F97316', '--on-accent': '#000000'};
const DARK = {'--bg-app': '#0B0F0E', '--bg-panel': '#121715', '--bg-tile': '#1B221F', '--text-main': '#F8FAFC', '--ds-text-muted': '#94A3B8', '--ds-border': '#2D3833', '--home-accent': '#7E22CE', '--on-accent': '#FFFFFF'};
const NOTE = {text: '文字と背景のコントラストが足りなかったので、読める色（4.5 以上）に自動で補正しました。', border: '枠が面と区別しにくかったので、見える色に自動で補正しました。', accent: 'アクセントが背景に埋もれるので、見える色に自動で補正しました。', bg: '背景が中間の明るさで文字が読めないので、背景を少し調整しました。', invalid: '読めない値があったので、標準の色に戻しました。'};
const FIELDS = [['bg', '背景'], ['text', '文字'], ['border', '枠'], ['accent', 'アクセント']];
export const MODE_LABEL = {pop: 'ポップ（標準）', dark: 'ダーク', custom: 'カスタム'};

export function AppearancePreview({mode, custom, schoolAccent}) {
  const vars = mode === 'pop' ? POP : mode === 'dark' ? DARK : deriveVars(custom, schoolAccent);
  const style = `background:${vars['--bg-app']};color:${vars['--text-main']};border:1.5px solid ${vars['--ds-border']};`;
  return html`<div class="appearance-preview" aria-label="プレビュー" style=${style}>
    <div class="ap-panel" style=${`background:${vars['--bg-panel']};border:1px solid ${vars['--ds-border']};`}>
      <strong>次の公式戦</strong>
      <span style=${`color:${vars['--ds-text-muted']}`}>4/5（日）· 総体</span>
      <span class="ap-tile" style=${`background:${vars['--bg-tile']};`}>厚木高校（F）</span>
      <span class="ap-primary" style=${`background:${vars['--home-accent']};color:${vars['--on-accent']};`}>1日進める →</span>
    </div>
  </div>`;
}

export function AppearanceSettings({mode, setMode, custom, setCustom, schoolAccent, notes, setNotes}) {
  const change = patch => { const r = normalizeCustom({...custom, ...patch}); setCustom(r.value); setNotes(r.notes.filter(n => n !== 'invalid' || !patch.accentMode)); };
  const reset = () => { setMode('pop'); setCustom({...DEFAULT_CUSTOM}); setNotes([]); };
  return html`<section class="appearance-settings" aria-label="見た目">
    <h3>見た目</h3>
    <div class="appearance-modes" role="group" aria-label="見た目のプリセット">
      ${Object.entries(MODE_LABEL).map(([k, label]) => html`<button type="button" aria-pressed=${mode === k} onClick=${() => { setMode(k); setNotes([]); }}>${label}</button>`)}
    </div>
    ${mode === 'custom' ? html`<div class="appearance-custom">
      ${FIELDS.map(([k, label]) => html`<label class="appearance-color"><span>${label}</span><input type="color" value=${custom[k]} aria-label=${label + 'の色'} onChange=${e => change({[k]: e.currentTarget.value})}/><code>${custom[k]}</code></label>`)}
      <div class="appearance-accent-mode" role="group" aria-label="アクセントの決め方">
        <button type="button" aria-pressed=${custom.accentMode === 'school'} onClick=${() => change({accentMode: 'school'})}>学校色に追従</button>
        <button type="button" aria-pressed=${custom.accentMode === 'fixed'} onClick=${() => change({accentMode: 'fixed'})}>固定色</button>
      </div>
      ${notes.length ? html`<p class="appearance-warn" role="status">${notes.map(n => NOTE[n]).filter(Boolean).join(' ')}</p>` : null}
    </div>` : null}
    <${AppearancePreview} mode=${mode} custom=${custom} schoolAccent=${schoolAccent}/>
    <div class="actions"><button type="button" onClick=${reset}>標準に戻す</button></div>
    <small class="muted">${mode==='pop'?'ホームと選手一覧に反映。順次拡大。':'高校ホーム・選手一覧と案内、代表ホーム、設定に反映。順次拡大。'}能力の金・虹・緑、意味色（良い・普通・注意・悪い）、試合の保持者輪は変えられません。</small>
  </section>`;
}

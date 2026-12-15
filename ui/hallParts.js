// 殿堂の画面の小部品（B23 H-3）。一覧の1行・登録元の一覧（この端末／ファイル）。
import { html, useRef } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { Gauge } from './proParts.js';
import { Portrait } from './portrait.js';
import { overall } from '../sim/success/player.js';

export const fullName = (p) => p.name.join(' ').trim();
// 出どころの印: 絵＋1字（高校＝チーム、サクセス＝選手）。押すと説明（title）。
const FROM = { hs: ['team', '高', '高校の代表経験者'], sx: ['player', 'サ', 'サクセスの引退選手'] };
export function Mark({ entry }) {
  const [icon, ch, title] = FROM[entry.record.from];
  return html`<span class="hall-mark" title=${title}><${LineIcon} name=${icon}/>${ch}</span>`;
}
// 能力が「現在」のもの（最高の記録が無かった）には札を付ける
export const AtTag = ({ entry }) => (entry.record.at === 'current'
  ? html`<small class="hall-at" title="代表時の最高の記録が無いため、いまの能力です">現在</small>` : null);

export function EntryInfo({ entry }) {
  return html`<${Portrait} player=${{ name: entry.name, face: entry.face, play: { cond: { form: 0 } } }} size=${36}/>
    <span class="hall-name"><b>${fullName(entry)}</b><small>${entry.play.mainPosition} <${Mark} entry=${entry}/> <${AtTag} entry=${entry}/></small></span>
    <${Gauge} ovr=${overall(entry)}/>`;
}

export function FileButton({ accept = '.json,.gz,.json.gz,application/json,application/gzip', label, title = label, icon = 'load', onFile }) {
  const input = useRef(null);
  return html`<button aria-label=${title} title=${title} onClick=${() => input.current.click()}><${LineIcon} name=${icon}/>${label}</button>
    <input ref=${input} type="file" accept=${accept} hidden onChange=${(e) => { const f = e.currentTarget.files[0]; e.currentTarget.value = ''; if (f) onFile(f); }}/>`;
}

// 登録元の一覧。item = { key, label, sub?, reason?, text?, run? }。run が無い間は「読み込み中」。
function Items({ items }) {
  return items.map((i) => html`<div class="sx-slot" key=${i.key}><strong>${i.label}</strong>
    <span>${i.reason ?? i.sub ?? '読み込み中…'}</span>
    <button disabled=${!!i.reason || !i.run} onClick=${i.run}>${i.text}</button></div>`);
}
export function Sources({ device, deviceError, file, fileError, onFile, emptyText }) {
  return html`<h3>この端末</h3>
    ${device === null ? html`<p>読み込み中…</p>` : deviceError ? html`<p class="inline-notice" role="alert">${deviceError}</p>` :
      device.length ? html`<${Items} items=${device}/>` : html`<p class="inline-notice">${emptyText}</p>`}
    <h3>ファイル <${FileButton} label="選ぶ" onFile=${onFile}/></h3>
    ${fileError ? html`<p class="inline-notice" role="alert">${fileError}</p>` : null}
    ${file ? html`<${Items} items=${file}/>` : null}`;
}
// 読み込みの例外の英語を日本語にする
export const readError = (e) => (e instanceof SyntaxError || e instanceof TypeError || e instanceof RangeError ? 'ファイルが壊れているか、セーブではありません' : e.message);

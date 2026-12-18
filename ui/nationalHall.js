// 殿堂の画面（B23 H-3。national.html の中）。一覧・削除・ファイルの書き出し／読み込み・登録元の選択。
// 高校のセーブを読むコード（hallPick.js）は、登録を開いたときだけ import() する。
import { html, useState, useEffect } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { createHallStore } from '../sim/hall/store.js';
import { exportHall, readHallFile, EXPORT_NAME } from '../sim/hall/file.js';
import { EntryInfo, FileButton, readError } from './hallParts.js';
import { Help } from './proParts.js';
import { NationalBanner, NationalCrest } from './nationalArt.js';

const store = createHallStore();

export function HallScreen({ onBack }) {
  const [players, setPlayers] = useState(null), [notice, setNotice] = useState(''), [confirm, setConfirm] = useState(''), [mode, setMode] = useState(null), [pick, setPick] = useState(null);
  const refresh = () => store.list().then(setPlayers).catch((e) => { setPlayers([]); setNotice(e.message); });
  useEffect(() => { refresh(); }, []);
  async function openPick(kind) {
    setMode(kind); setNotice('');
    try { setPick(await import('./hallPick.js')); } catch (e) { setMode(null); setNotice(`読み込めません：${e.message}`); }
  }
  async function add(entries) {
    await store.add(entries);
    await refresh(); setMode(null); setNotice(`✓${entries.length}人を登録`);
  }
  async function remove(id) {
    if (confirm !== id) { setConfirm(id); return; }
    setConfirm('');
    try { await store.remove(id); await refresh(); setNotice('✓削除'); } catch (e) { setNotice(e.message); }
  }
  async function exportFile() {
    try {
      const url = URL.createObjectURL(await exportHall(await store.load()));
      const a = Object.assign(document.createElement('a'), { href: url, download: EXPORT_NAME });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice('✓書き出し');
    } catch (e) { setNotice(e.message); }
  }
  async function importFile(file) {
    try { const hall = await readHallFile(file); await store.add(hall.players); await refresh(); setNotice(`✓${hall.players.length}人を読み込み`); }
    catch (e) { setNotice(readError(e)); }
  }
  if (mode) {
    if (!pick) return html`<div class="sx-body nat-hall"><p class="loading">読み込み中…</p></div>`;
    const Pick = mode === 'hs' ? pick.HsPick : pick.SxPick;
    return html`<div class="sx-body nat-hall"><${Pick} have=${new Set((players ?? []).map((p) => p.id))} onAdd=${add} onBack=${() => setMode(null)}/></div>`;
  }
  return html`<div class="sx-body nat-hall"><section class="card hall-main">
    <${NationalBanner} title="殿堂"/>
    <header><h2><${NationalCrest} size=${30}/> <${LineIcon} name="crown"/> 殿堂 ${players ? players.length : ''}</h2>
      <${Help}>高校の代表経験者と、引退したサクセスの選手を登録します。元のセーブは読むだけです。日本代表モードの「殿堂」プールで使えます（新しく始めるときの分から）。「現在」は代表時の最高の記録が無く、いまの能力です。<//>
      <span class="hall-tools"><button onClick=${() => openPick('hs')}><${LineIcon} name="plus"/>高校</button>
        <button onClick=${() => openPick('sx')}><${LineIcon} name="plus"/>サクセス</button>
        <button aria-label="ファイルへ書き出す" title="ファイルへ書き出す" disabled=${!players?.length} onClick=${exportFile}><${LineIcon} name="save"/></button>
        <${FileButton} label="" title="ファイルから読み込む" onFile=${importFile}/>
        <button onClick=${onBack}>戻る</button></span></header>
    <div class="hall-list">${players === null ? html`<p>読み込み中…</p>` : players.length ? players.map((p) => html`<div class="hall-row" key=${p.id}>
      <${EntryInfo} entry=${p}/>
      <button aria-label="削除" title="削除" onClick=${() => remove(p.id)}><${LineIcon} name="trash"/>${confirm === p.id ? '本当に' : ''}</button></div>`) :
      html`<p class="inline-notice"><${LineIcon} name="crown"/> まだ誰もいません</p>`}</div>
    <p role="status">${notice}</p></section></div>`;
}

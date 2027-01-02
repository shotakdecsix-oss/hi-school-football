import { html, useRef, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { LibraryPhasePreview } from './libraryPhasePreview.js';
import { shapeName } from '../data/shape.js';
import { CLASSIC_TEAM_NAMES, CLASSIC_TEAM_TACTICS } from '../data/classicTeams.js';
import { NATIONAL_HISTORICAL_TACTICS } from '../data/nationalHistoricalTactics.js';
import { createTacticsLibrary, LIBRARY_LIMIT, LIBRARY_MODES, LIBRARY_NAME_MAX, previewLibraryTactic, previewClassicTactic } from '../sim/tacticsLibrary.js';

const library = createTacticsLibrary();
const PAGE_SIZE = 4;
const nameOf = (entry) => typeof entry.name === 'string' ? entry.name : '名前不明';
const formationOf = (entry) => typeof entry.formation === 'string' ? entry.formation : '陣形不明';
const historicalFormation = (entry) => entry.shape ? shapeName(entry.shape) : entry.formation;
// onUse(make, 元の名前, 元) — make(base) がその元で base（今の下書き）を作り直す。api は外から開く口（'classic' / 'device'）
export function TacticsLibrary({ mode, setup, busy, onUse, api = null, hidden = false }) {
  const dialog = useRef(null), lock = useRef(false);
  const listRequest = useRef(0);
  const hasHistory = mode === 'national';
  const [view, setView] = useState('list'), [rows, setRows] = useState([]), [page, setPage] = useState(0);
  const [history, setHistory] = useState(false), [classic, setClassic] = useState(false), [group, setGroup] = useState('世界'), [includeInstr, setIncludeInstr] = useState(false);
  const [loading, setLoading] = useState(false), [readError, setReadError] = useState('');
  const [chosen, setChosen] = useState(null), [name, setName] = useState(''), [error, setError] = useState('');
  const [working, setWorking] = useState(false);


  function step(next) { setError(''); setView(next); }
  async function run(work) {
    if (lock.current) return;
    lock.current = true;
    setWorking(true);
    setError('');
    try { await work(); } catch (cause) { setError(cause.message || '端末保存にアクセスできません'); }
    finally { lock.current = false; setWorking(false); }
  }
  async function refresh() {
    const list = await library.list();
    setRows(list);
    setPage((current) => Math.min(current, Math.max(0, Math.ceil(list.length / PAGE_SIZE) - 1)));
  }
  async function loadRows() {
    const request = ++listRequest.current;
    setLoading(true);
    setReadError('');
    try {
      const list = await library.list();
      if (request === listRequest.current) setRows(list);
    } catch (cause) {
      if (request === listRequest.current) setReadError(cause.message || '端末保存にアクセスできません');
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }
  function switchSource(next) {
    setHistory(next === 'history'); setClassic(next === 'classic');
    setPage(0);
    setError('');
  }
  function open(next, source = 'device') {
    switchSource(source); setChosen(null); setIncludeInstr(false); setName(''); step(next);
    dialog.current.showModal();
    if (next === 'list' && source === 'device' && library.available) { setRows([]); loadRows(); }
  }
  if (api) api.current = (source) => open('list', source === 'classic' && hasHistory ? 'history' : source);
  function confirmUse() {
    const entry = chosen, library = classic || history, include = includeInstr;
    const make = (base) => library ? previewClassicTactic(entry, mode, base, include) : previewLibraryTactic(entry, mode, base);
    try {
      make(setup);
      dialog.current.close();
      onUse(make, classic ? entry.name : nameOf(entry), {});
    } catch (cause) { setError(cause.message); }
  }
  let summary;
  if (view === 'use' && chosen) {
    try { summary = classic || history ? previewClassicTactic(chosen, mode, setup, includeInstr) : previewLibraryTactic(chosen, mode, setup); } catch (cause) { summary = { error: cause.message }; }
  }
  const title = { transfer: '別のセーブと受け渡し', save: '持ち出す', list: history || classic ? 'お手本から選ぶ' : '取り込む', use: 'この戦術を使う？', details: '戦術の備考', rename: '名前を変更', remove: '受け渡しから削除？' }[view];
  const editName = view === 'save' || view === 'rename';
  const classicEntries = CLASSIC_TEAM_TACTICS.map(entry => ({ ...entry, ...CLASSIC_TEAM_NAMES[entry.id] })).filter(entry => entry.group === group);
  const entries = classic ? classicEntries : history ? NATIONAL_HISTORICAL_TACTICS : rows;
  const pageSize = classic ? 3 : PAGE_SIZE;
  function submitName(event) {
    event.preventDefault();
    run(async () => {
      if (view === 'save') { await library.save(name, mode, setup); step('saved'); }
      else { await library.rename(chosen.id, name); await refresh(); step('list'); }
    });
  }
  return html`<div class="tactics-library" data-hidden=${hidden ? '' : null}>
    <button disabled=${busy} aria-haspopup="dialog" onClick=${() => open('transfer')}>別のセーブと受け渡し</button>
    <button disabled=${busy} aria-haspopup="dialog" onClick=${() => open('list', hasHistory ? 'history' : 'classic')}>お手本から選ぶ</button>
    <dialog ref=${dialog} class=${`tactics-library-dialog${(history || classic) && view === 'list' ? ' library-history-list' : ''}${classic ? ' library-classic' : ''}${view === 'use' ? ' library-use' : ''}`} aria-label="戦術の選択" onCancel=${(event) => { if (lock.current) event.preventDefault(); }} onClose=${() => step('list')}>
      <div class="dialog-heading"><h2>${title ?? '戦術ライブラリ'}</h2><button disabled=${working} onClick=${() => dialog.current.close()}>閉じる</button></div>
      ${view === 'transfer' ? html`<div class="library-actions"><button disabled=${working || !library.available} onClick=${() => step('save')}>持ち出す</button><button disabled=${working || !library.available} onClick=${() => { step('list'); setRows([]); loadRows(); }}>取り込む</button></div>` : null}
      ${editName ? html`<form onSubmit=${submitName}><label>戦術名 <input key=${view} required maxLength=${LIBRARY_NAME_MAX} value=${name} onInput=${e => setName(e.currentTarget.value)}/></label>
        <button class="primary" disabled=${working || !name.trim()} type="submit">保存</button>
        ${view === 'rename' ? html`<button type="button" disabled=${working} onClick=${() => step('list')}>一覧へ</button>` : null}</form>` : null}
      ${view === 'saved' ? html`<p role="status">持ち出しました。</p>` : null}
      ${view === 'list' ? html`${history || classic ? html`<div class="library-actions library-sources" role="group" aria-label="戦術の種類">
          
          ${hasHistory ? html`<button aria-pressed=${history} onClick=${() => switchSource('history')}>歴代の戦術</button>` : null}
          <button aria-pressed=${classic} onClick=${() => switchSource('classic')}>歴代の名チーム</button>
        </div>` : null}
        ${classic ? html`<div class="library-actions" role="group" aria-label="地域">${['世界','日本','高校'].map(g => html`<button aria-pressed=${group === g} onClick=${() => { setGroup(g); setPage(0); }}>${g}</button>`)}</div>` : null}
        ${history || classic ? null : !library.available || readError ? html`<p role="alert">${readError || 'この端末では使えません'}</p>` : html`<p role="status">${loading ? '読み込み中…' : rows.length ? `${rows.length} / ${LIBRARY_LIMIT}件` : '保存された戦術がありません'}</p>`}
        <ul>${entries.slice(page * pageSize, (page + 1) * pageSize).map(entry => html`<li key=${entry.id}>
          <button class="library-entry" disabled=${working} onClick=${() => { setChosen(entry); setIncludeInstr(history || classic); step('use'); }}><strong>${nameOf(entry)}</strong><small>${history || classic ? (classic ? entry.label : historicalFormation(entry)) : `${LIBRARY_MODES[entry.mode] ?? '不明'} · ${formationOf(entry)}`}</small></button>
          ${history || classic ? null : html`<button disabled=${working} onClick=${() => { setChosen(entry); setName(nameOf(entry)); step('rename'); }} aria-label=${`名前を変更 ${nameOf(entry)}`} title="名前を変更"><${LineIcon} name="report"/></button>
          <button disabled=${working} onClick=${() => { setChosen(entry); step('remove'); }} aria-label=${`削除 ${nameOf(entry)}`} title="削除"><${LineIcon} name="trash"/></button>`}
        </li>`)}</ul>
        ${entries.length > pageSize ? html`<div class="library-actions"><button disabled=${working || page === 0} onClick=${() => setPage(page - 1)}>前へ</button>
          <button disabled=${working || (page + 1) * pageSize >= entries.length} onClick=${() => setPage(page + 1)}>次へ</button></div>` : null}` : null}
      ${view === 'use' ? html`<div class="library-actions"><p><strong>${nameOf(chosen)}</strong> ・ ${history || classic ? (classic ? chosen.label : historicalFormation(chosen)) : summary?.setup?.shape && !summary.warning ? shapeName(summary.setup.shape) : formationOf(chosen)}</p>
        ${history ? html`<button aria-label="戦術の備考" onClick=${() => step('details')}>？</button>` : null}</div>
        ${summary?.setup && !summary?.error ? html`<${LibraryPhasePreview} key=${chosen.id} setup=${summary.setup}/>` : null}
        ${classic ? html`<p class="library-feature"><b>確度 ${chosen.confidence}</b> ・ ${chosen.how}</p>${chosen.instrBySlot ? html`<label><input type="checkbox" checked=${includeInstr} onChange=${e=>setIncludeInstr(e.currentTarget.checked)}/> 個人指示も入れる</label>` : null}` : null}
        ${summary?.error || summary?.warning ? html`<p role=${summary?.error ? 'alert' : 'status'}>${summary.error ?? summary.warning}</p>` : null}
        ${history ? html`<p>役割・6局面の配置もこの大会のものになります。</p>${chosen.instrBySlot ? html`<label><input type="checkbox" checked=${includeInstr} onChange=${e=>setIncludeInstr(e.currentTarget.checked)}/> 個人指示も入れる</label>` : null}` : null}
        <div class="library-actions"><button class="primary" disabled=${busy || !!summary?.error} onClick=${confirmUse}>これで作る</button><button onClick=${() => step('list')}>一覧へ</button></div>` : null}
      ${view === 'details' ? html`<p><strong>${nameOf(chosen)}</strong> ・ 確度 ${chosen.confidence}</p>
        <p>${chosen.feature}</p><p>${chosen.note}</p>
        <button onClick=${() => step('use')}>確認へ戻る</button>` : null}
      ${view === 'remove' ? html`<p>${nameOf(chosen)}</p><div class="library-actions"><button class="danger" disabled=${working} onClick=${() => run(async () => { await library.remove(chosen.id); await refresh(); step('list'); })}>削除する</button>
        <button disabled=${working} onClick=${() => step('list')}>一覧へ</button></div>` : null}
      ${error ? html`<p role="alert">${error}</p>` : null}
    </dialog></div>`;
}

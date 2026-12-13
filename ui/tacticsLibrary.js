import { html, useRef, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { shapeName } from '../data/shape.js';
import { createTacticsLibrary, LIBRARY_LIMIT, LIBRARY_MODES, LIBRARY_NAME_MAX, previewLibraryTactic } from '../sim/tacticsLibrary.js';

const library = createTacticsLibrary();
const PAGE_SIZE = 4;
const nameOf = (entry) => typeof entry.name === 'string' ? entry.name : '名前不明';
const formationOf = (entry) => typeof entry.formation === 'string' ? entry.formation : '陣形不明';

export function TacticsLibrary({ mode, setup, busy, onUse }) {
  const dialog = useRef(null), lock = useRef(false);
  const [view, setView] = useState('list'), [rows, setRows] = useState([]), [page, setPage] = useState(0);
  const [chosen, setChosen] = useState(null), [name, setName] = useState(''), [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  if (!library.available) return html`<small class="library-unavailable">戦術ライブラリには IndexedDB が必要です</small>`;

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
  function open(next) {
    setPage(0); setChosen(null); setName(''); step(next);
    dialog.current.showModal();
    if (next === 'list') { setRows([]); run(refresh); }
  }
  function confirmUse() {
    try {
      const draft = previewLibraryTactic(chosen, mode, setup);
      onUse(draft.setup, draft.warning);
      dialog.current.close();
    } catch (cause) { setError(cause.message); }
  }
  let summary;
  if (view === 'use' && chosen) {
    try { summary = previewLibraryTactic(chosen, mode, setup); } catch (cause) { summary = { error: cause.message }; }
  }
  const title = { save: 'ライブラリに保存', list: '戦術ライブラリ', use: 'この戦術を使う？', rename: '名前を変更', remove: 'ライブラリから削除？' }[view];
  const editName = view === 'save' || view === 'rename';
  function submitName(event) {
    event.preventDefault();
    run(async () => {
      if (view === 'save') { await library.save(name, mode, setup); step('saved'); }
      else { await library.rename(chosen.id, name); await refresh(); step('list'); }
    });
  }
  return html`<div class="tactics-library">
    <button disabled=${busy} aria-haspopup="dialog" onClick=${() => open('save')}><${LineIcon} name="save"/> ライブラリに保存</button>
    <button disabled=${busy} aria-haspopup="dialog" onClick=${() => open('list')}><${LineIcon} name="load"/> ライブラリから使う</button>
    <dialog ref=${dialog} class="tactics-library-dialog" aria-label="戦術ライブラリ" onCancel=${(event) => { if (lock.current) event.preventDefault(); }}>
      <div class="dialog-heading"><h2>${title ?? '戦術ライブラリ'}</h2><button disabled=${working} onClick=${() => dialog.current.close()}>閉じる</button></div>
      ${editName ? html`<form onSubmit=${submitName}><label>戦術名 <input key=${view} required maxLength=${LIBRARY_NAME_MAX} value=${name} onInput=${e => setName(e.currentTarget.value)}/></label>
        <button class="primary" disabled=${working || !name.trim()} type="submit">保存</button>
        ${view === 'rename' ? html`<button type="button" disabled=${working} onClick=${() => step('list')}>一覧へ</button>` : null}</form>` : null}
      ${view === 'saved' ? html`<p role="status">ライブラリに保存しました。</p>` : null}
      ${view === 'list' ? html`<p role="status">${working ? '読み込み中…' : rows.length ? `${rows.length} / ${LIBRARY_LIMIT}件` : error ? '' : '保存された戦術がありません'}</p>
        <ul>${rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(entry => html`<li key=${entry.id}>
          <button class="library-entry" disabled=${working} onClick=${() => { setChosen(entry); step('use'); }}><strong>${nameOf(entry)}</strong><small>${LIBRARY_MODES[entry.mode] ?? '不明'} · ${formationOf(entry)}</small></button>
          <button disabled=${working} onClick=${() => { setChosen(entry); setName(nameOf(entry)); step('rename'); }} aria-label=${`名前を変更 ${nameOf(entry)}`} title="名前を変更"><${LineIcon} name="report"/></button>
          <button disabled=${working} onClick=${() => { setChosen(entry); step('remove'); }} aria-label=${`削除 ${nameOf(entry)}`} title="削除"><${LineIcon} name="trash"/></button>
        </li>`)}</ul>
        ${rows.length > PAGE_SIZE ? html`<div class="library-actions"><button disabled=${working || page === 0} onClick=${() => setPage(page - 1)}>前へ</button>
          <button disabled=${working || (page + 1) * PAGE_SIZE >= rows.length} onClick=${() => setPage(page + 1)}>次へ</button></div>` : null}` : null}
      ${view === 'use' ? html`<p><strong>${nameOf(chosen)}</strong> ・ ${summary?.setup?.shape && !summary.warning ? shapeName(summary.setup.shape) : formationOf(chosen)}</p>
        <p role=${summary?.error ? 'alert' : 'status'}>${(summary?.error ?? summary?.warning) || '下書きに反映します。'}</p>
        <div class="library-actions"><button class="primary" disabled=${busy || !!summary?.error} onClick=${confirmUse}>下書きに反映</button><button onClick=${() => step('list')}>一覧へ</button></div>` : null}
      ${view === 'remove' ? html`<p>${nameOf(chosen)}</p><div class="library-actions"><button class="danger" disabled=${working} onClick=${() => run(async () => { await library.remove(chosen.id); await refresh(); step('list'); })}>削除する</button>
        <button disabled=${working} onClick=${() => step('list')}>一覧へ</button></div>` : null}
      ${error ? html`<p role="alert">${error}</p>` : null}
    </dialog></div>`;
}

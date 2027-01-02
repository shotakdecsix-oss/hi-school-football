// 戦術帳の棚（便B）。「自分の枠」（枠の一覧を渡したときだけ）と、新しく作る元（フォーメーション・お手本・別のセーブ）を同じ場所で切り替える。
// どの棚も、左にカード・右に選んだものの図とボタン。高校・代表・J で同じ部品。違いは渡すもの（own・history）だけ。
import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { FormationPreview } from './formationPreview.js';
import { LibraryPhasePreview } from './libraryPhasePreview.js';
import { FORMATIONS } from '../data/formations.js';
import { shapeName } from '../data/shape.js';
import { CLASSIC_TEAM_NAMES, CLASSIC_TEAM_TACTICS } from '../data/classicTeams.js';
import { createTacticsLibrary, LIBRARY_LIMIT, LIBRARY_MODES, LIBRARY_NAME_MAX, previewLibraryTactic, previewClassicTactic } from '../sim/tacticsLibrary.js';

const library = createTacticsLibrary();
const PAGE_SIZE = 6;
const GROUPS = ['世界', '日本', '高校'];
const HISTORY = '歴代の日本代表';
const nameOf = (entry) => typeof entry.name === 'string' ? entry.name : '名前不明';
const formationOf = (entry) => typeof entry.formation === 'string' ? entry.formation : '陣形不明';
const shortName = (entry) => nameOf(entry).replace(/（[^（）]*）|\([^()]*\)/g, '').trim() || nameOf(entry);
const drawable = (entry) => entry.shape || FORMATIONS[entry.formation] ? html`<${FormationPreview} tactic=${entry}/>` : null;

// own: {count, grid, panel}（枠の一覧）または null。history: 歴代の代表の戦術または null。
// fromFormation(base, 陣形) = 標準の配置・指示の下書き。onUse(make, 元の名前): make(base) がその元で下書きを作り直す。
// strong: 「これで作る」を橙にする（帯に保存の橙ボタンが無いとき）
export function TacticsBook({ mode, setup, busy, shelf, onShelf, own = null, history = null, fromFormation, onUse, strong = true }) {
  const lock = useRef(false);
  const classics = CLASSIC_TEAM_TACTICS.filter((entry) => entry.modes.includes(mode)).map((entry) => ({ ...entry, ...CLASSIC_TEAM_NAMES[entry.id] }));
  const groups = history ? [...GROUPS, HISTORY] : GROUPS;
  const [group, setGroup] = useState(history ? HISTORY : GROUPS[0]);
  const [page, setPage] = useState(0), [picked, setPicked] = useState(null), [detail, setDetail] = useState(false), [includeInstr, setIncludeInstr] = useState(true);
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(false), [form, setForm] = useState(null), [name, setName] = useState('');
  const [status, setStatus] = useState(''), [error, setError] = useState(''), [working, setWorking] = useState(false);
  function reset() { setPage(0); setPicked(null); setDetail(false); setForm(null); setStatus(''); setError(''); setIncludeInstr(true); }
  useEffect(reset, [shelf]);
  async function run(work) {
    if (lock.current) return;
    lock.current = true; setWorking(true); setError(''); setStatus('');
    try { await work(); } catch (cause) { setError(cause.message || '端末保存にアクセスできません'); }
    finally { lock.current = false; setWorking(false); }
  }
  useEffect(() => {
    if (shelf !== 'device') return;
    if (!library.available) { setError('この端末では使えません'); return; }
    let live = true;
    setLoading(true);
    library.list().then((list) => { if (live) setRows(list); }, (cause) => { if (live) setError(cause.message || '端末保存にアクセスできません'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [shelf]);

  const historical = shelf === 'classic' && group === HISTORY;
  const entries = shelf === 'formation' ? Object.keys(FORMATIONS).map((f) => ({ id: f, name: f, formation: f }))
    : shelf === 'classic' ? (historical ? history : classics.filter((entry) => entry.group === group))
    : shelf === 'device' ? rows : [];
  const pages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE)), at = Math.min(page, pages - 1);
  const shown = entries.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const chosen = shown.find((entry) => entry.id === picked) ?? shown[0] ?? null;
  const subOf = (entry) => shelf === 'formation' ? null : shelf === 'device' ? `${LIBRARY_MODES[entry.mode] ?? '不明'} · ${formationOf(entry)}`
    : entry.label ?? (entry.shape ? shapeName(entry.shape) : entry.formation);
  const make = (entry) => (base) => shelf === 'formation' ? { setup: fromFormation(base, entry.formation) }
    : shelf === 'classic' ? previewClassicTactic(entry, mode, base, includeInstr) : previewLibraryTactic(entry, mode, base);
  let summary = null;
  if (chosen && shelf !== 'formation') { try { summary = make(chosen)(setup); } catch (cause) { summary = { error: cause.message }; } }
  function use() {
    try { make(chosen)(setup); onUse(make(chosen), nameOf(chosen)); } catch (cause) { setError(cause.message); }
  }
  function submit(event) {
    event.preventDefault();
    run(async () => {
      if (form === 'export') { await library.save(name, mode, setup); setStatus('持ち出しました'); }
      else await library.rename(chosen.id, name);
      setRows(await library.list()); setForm(null);
    });
  }

  const shelfButton = (id, label) => html`<button data-shelf=${id} aria-pressed=${shelf === id} onClick=${() => onShelf(id)}>${label}</button>`;
  const cards = html`<div class="book-cards" role="group" aria-label="元の一覧">${shown.map((entry) => html`<button key=${entry.id} class="library-entry" aria-pressed=${chosen === entry} onClick=${() => { setPicked(entry.id); setForm(null); setError(''); setStatus(''); setIncludeInstr(true); }}>
      ${drawable(entry)}<strong title=${nameOf(entry)}>${shelf === 'classic' ? shortName(entry) : nameOf(entry)}</strong></button>`)}
    ${shelf === 'device' && !entries.length ? html`<p role="status">${loading ? '読み込み中…' : error ? '' : '保存された戦術がありません'}</p>` : null}</div>`;
  const detailView = detail && chosen ? html`<div class="book-detail">
      ${summary?.setup ? html`<${LibraryPhasePreview} key=${chosen.id} setup=${summary.setup}/>` : null}
      ${shelf !== 'classic' ? null : historical ? html`<p>確度 ${chosen.confidence} ・ ${chosen.feature}</p><p>${chosen.note}</p><p>役割・6局面の配置もこの大会のものになります。</p>`
        : html`<p><b>確度 ${chosen.confidence}</b> ${chosen.how}</p>`}
    </div>` : null;
  const foot = html`<div class="book-foot">
      ${shelf === 'classic' ? html`<span role="group" aria-label="地域">${groups.map((g) => html`<button aria-pressed=${group === g} onClick=${() => { reset(); setGroup(g); }}>${g === HISTORY ? '歴代代表' : g}</button>`)}</span>` : null}
      ${shelf === 'device' && rows.length ? html`<small>${rows.length} / ${LIBRARY_LIMIT}件</small>` : null}
      ${pages > 1 ? html`<span class="book-pager"><button aria-label="前へ" disabled=${at === 0} onClick=${() => { setPage(at - 1); setPicked(null); setDetail(false); }}>◀</button><small>${at + 1}/${pages}</small><button aria-label="次へ" disabled=${at >= pages - 1} onClick=${() => { setPage(at + 1); setPicked(null); setDetail(false); }}>▶</button></span>` : null}
    </div>`;
  const nameForm = html`<form class="book-name" onSubmit=${submit}><input required maxLength=${LIBRARY_NAME_MAX} aria-label="戦術の名前" value=${name} onInput=${(e) => setName(e.currentTarget.value)}/>
      <div class="slot-actions"><button type="submit" disabled=${working || !name.trim()}>${form === 'export' ? '保存' : '決定'}</button><button type="button" onClick=${() => setForm(null)}>やめる</button></div></form>`;
  const panel = html`<aside class="slot-panel" aria-label="選んだ元">
      ${chosen ? html`<p class="slot-count"><strong>${nameOf(chosen)}</strong>${subOf(chosen) && !detail ? html`<small>${subOf(chosen)}</small>` : null}</p>
        ${detail ? null : drawable(shelf === 'formation' ? chosen : summary?.setup && !summary.warning ? summary.setup : chosen)}
        ${summary?.error || summary?.warning ? html`<small role=${summary.error ? 'alert' : 'status'}>${summary.error ?? summary.warning}</small>` : null}
        ${shelf === 'classic' && chosen.instrBySlot ? html`<label class="book-instr"><input type="checkbox" checked=${includeInstr} onChange=${(e) => setIncludeInstr(e.currentTarget.checked)}/> 個人指示も入れる</label>` : null}
        <button class=${`book-use${strong ? ' strong' : ''}`} disabled=${busy || !!summary?.error} onClick=${use}>これで作る</button>
        ${shelf === 'classic' ? html`<button aria-pressed=${detail} onClick=${() => setDetail(!detail)}>${detail ? '一覧へ' : 'くわしく'}</button>` : null}` : null}
      ${shelf !== 'device' ? null : form ? nameForm : html`
        ${chosen ? html`<div class="slot-actions"><button disabled=${working} onClick=${() => { setName(nameOf(chosen)); setForm('rename'); }}><${LineIcon} name="report"/> 名前</button>
          <button class="danger" disabled=${working} onClick=${() => setForm('remove')}><${LineIcon} name="trash"/> 削除</button></div>` : null}
        <button disabled=${busy || working || !library.available} onClick=${() => { setName(''); setStatus(''); setForm('export'); }}><${LineIcon} name="save"/> 今の戦術を持ち出す</button>`}
      ${status ? html`<small role="status">${status}</small>` : null}${error ? html`<small role="alert">${error}</small>` : null}
    </aside>`;
  const removing = shelf === 'device' && form === 'remove' && chosen ? html`<aside class="slot-panel" aria-label="選んだ元"><p class="slot-count"><strong>${nameOf(chosen)}</strong></p><p class="slot-ask" role="alert">受け渡しから削除する？</p>
      <div class="slot-actions"><button class="danger" disabled=${working} onClick=${() => run(async () => { await library.remove(chosen.id); setRows(await library.list()); setPicked(null); setForm(null); })}><${LineIcon} name="check"/> はい</button><button onClick=${() => setForm(null)}>やめる</button></div></aside>` : null;

  return html`<div class="book-shelves" role="group" aria-label="棚">
      ${own ? shelfButton('own', `自分の枠 ${own.count}`) : null}<b>＋ 新しく作る</b>
      ${shelfButton('formation', `フォーメーション ${Object.keys(FORMATIONS).length}`)}${shelfButton('classic', `お手本 ${classics.length + (history?.length ?? 0)}`)}${shelfButton('device', '別のセーブ')}
    </div>
    ${shelf === 'own' && own ? html`<div class="book-main">${own.grid}</div>${own.panel}`
      : html`<div class="book-main">${detail ? detailView : cards}${detail ? null : foot}</div>${removing ?? panel}`}`;
}

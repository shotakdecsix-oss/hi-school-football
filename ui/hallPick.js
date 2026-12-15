// 殿堂への登録元を選ぶ画面（B23 H-3）。高校・サクセスのセーブは読むだけ（list・peek・load・ファイル）。
// 高校側のコードを読み込むので、nationalHall.js からは import() で、開いたときだけ読む。
import { html, useState, useEffect } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { createStore, slotLabel } from '../sim/store.js';
import { readSaveFile, statesOf } from '../sim/save.js';
import { createSuccessStore } from '../sim/success/store.js';
import { readSuccessFile } from '../sim/success/file.js';
import { hsEntries, fromSuccess } from '../sim/hall/convert.js';
import { EntryInfo, Sources, readError, fullName } from './hallParts.js';

const SX_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };
const unusable = (s) => (s.newer ? '新しい版のセーブです。アプリを更新してください' : `古い版（版${s.schema}）のセーブは使えません`);

// 高校のセーブ1枠 → 代表経験者の一覧
function hsItem(key, label, state, open) {
  const school = state.schools?.[state.ownSchool]?.name ?? '';
  try {
    const rows = hsEntries(state);
    return { key, label: `${label}${school ? ` ・ ${school}` : ''}`, reason: rows.length ? null : '代表経験者がいません',
      sub: `代表経験者 ${rows.length}人`, text: '選ぶ', run: () => open({ label: school || label, rows }) };
  } catch (e) { return { key, label, reason: `読めません：${e.message}` }; }
}
// サクセスのセーブ1枠 → 登録する選手（引退していなければ理由）
function sxItem(key, label, state, add) {
  if (state.phase !== 'retired') return { key, label: `${label} ・ ${fullName(state.hero)}`, reason: '引退していません' };
  try { const entry = fromSuccess(state); return { key, label: `${label} ・ ${fullName(entry)}`, sub: '引退', text: '登録', run: () => add([entry]) }; }
  catch (e) { return { key, label, reason: `読めません：${e.message}` }; }
}

// 1枠ずつ読む（まとめて読むと端末が重くなる）
function useDevice(make, read) {
  const [device, setDevice] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      const slots = await make();
      const items = slots.map((s) => ({ key: s.id, label: s.label, reason: s.unusable ? unusable(s) : null }));
      if (alive) setDevice([...items]);
      for (let i = 0; i < slots.length && alive; i++) {
        if (items[i].reason) continue;
        try { items[i] = await read(slots[i]); } catch (e) { items[i] = { ...items[i], reason: `読めません：${e.message}` }; }
        if (alive) setDevice([...items]);
      }
    })().catch((e) => { if (alive) { setDevice([]); setError(`この端末のセーブを読めません：${e.message}`); } });
    return () => { alive = false; };
  }, []);
  return [device, error];
}

export function HsPick({ have, onAdd, onBack }) {
  const [open, setOpen] = useState(null), [chosen, setChosen] = useState([]), [file, setFile] = useState(null), [fileError, setFileError] = useState(''), [error, setError] = useState('');
  const show = (o) => { setOpen(o); setChosen([]); };
  const [device, deviceError] = useDevice(
    async () => { const store = createStore(); const slots = await store.list(); return slots.map((s) => ({ ...s, label: `${slotLabel(s.id)}${s.school ? ` ・ ${s.school}` : ''}`, store })); },
    async (s) => hsItem(s.id, slotLabel(s.id), (await s.store.peek(s.id)).state, show));
  async function pick(input) {
    setFile(null); setFileError('');
    try {
      const items = statesOf(await readSaveFile(input)).map(({ id, state }, i) => hsItem(`file${i}`, id ? slotLabel(id) : 'ファイル', state, show));
      if (!items.length) throw new Error('セーブが入っていません');
      setFile(items);
    } catch (e) { setFileError(`読み込めません：${readError(e)}`); }
  }
  if (open) {
    const all = chosen.length === open.rows.length, toggle = (id) => setChosen(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
    return html`<section class="card hall-pick"><header><h2>${open.label}</h2>
      <button aria-pressed=${all} onClick=${() => setChosen(all ? [] : open.rows.map((r) => r.id))}><${LineIcon} name="check"/>全員</button></header>
      <div class="hall-list">${open.rows.map((r) => html`<button key=${r.id} class="hall-row" aria-pressed=${chosen.includes(r.id)} onClick=${() => toggle(r.id)}>
        <${EntryInfo} entry=${r}/><span class="hall-have">${have.has(r.id) ? html`<${LineIcon} name="check"/>` : null}</span></button>`)}</div>
      ${error ? html`<p class="inline-notice" role="alert">${error}</p>` : null}
      <div class="sx-next"><button onClick=${() => show(null)}>戻る</button>
        <button class="primary" disabled=${!chosen.length} onClick=${() => onAdd(open.rows.filter((r) => chosen.includes(r.id))).catch((e) => setError(e.message))}>登録 ${chosen.length}人</button></div></section>`;
  }
  return html`<section class="card hall-pick"><header><h2>高校から登録</h2></header>
    <${Sources} device=${device} deviceError=${deviceError} file=${file} fileError=${fileError} onFile=${pick} emptyText="この端末に高校モードのセーブがありません"/>
    <div class="sx-next"><button onClick=${onBack}>戻る</button></div></section>`;
}

export function SxPick({ onAdd, onBack }) {
  const [file, setFile] = useState(null), [fileError, setFileError] = useState(''), [error, setError] = useState('');
  const add = (entries) => onAdd(entries).catch((e) => setError(e.message));
  const [device, deviceError] = useDevice(
    async () => { const store = createSuccessStore(); const slots = await store.list(); return slots.map((s) => ({ ...s, label: SX_NAMES[s.id] ?? s.id, store })); },
    async (s) => sxItem(s.id, SX_NAMES[s.id] ?? s.id, await s.store.load(s.id), add));
  async function pick(input) {
    setFile(null); setFileError('');
    try { setFile([sxItem('file', 'ファイル', await readSuccessFile(input), add)]); }
    catch (e) { setFileError(`読み込めません：${readError(e)}`); }
  }
  return html`<section class="card hall-pick"><header><h2>サクセスから登録</h2></header>
    <${Sources} device=${device} deviceError=${deviceError} file=${file} fileError=${fileError} onFile=${pick} emptyText="この端末にサクセスのセーブがありません"/>
    ${error ? html`<p class="inline-notice" role="alert">${error}</p>` : null}
    <div class="sx-next"><button onClick=${onBack}>戻る</button></div></section>`;
}

// 高校モードの卒業生を選ぶ画面（B69 段階3）。高校のセーブは読むだけ（list・peek・ファイル）。
// 高校側のコードを読むので、successApp.js からは import() で必要なときだけ読み込む。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { createStore, slotLabel } from '../sim/store.js';
import { readSaveFile, statesOf } from '../sim/save.js';
import { listAlumni, newSuccessFromAlumnus } from '../sim/success/alumni.js';
import { Portrait } from './portrait.js';
import { POSITION_NAMES, FROM_NAMES, ability } from './successText.js';

const START_NAMES = { grad: '卒業時', pro: '入団時', current: '現在' };
const schoolOf = (state) => state.schools[state.ownSchool]?.name ?? '';
// 枠1つ分: 卒業生の一覧を作る。いない・読めないときは押せない理由を持つ
function entryOf(key, label, state) {
  const rows = listAlumni(state);
  return { key, label: `${label} ・ ${schoolOf(state)}`, state, rows, reason: rows.length ? null : 'プロ入りした卒業生がいません' };
}

function Slots({ entries, onOpen }) {
  return entries.map((e) => html`<div class="sx-slot" key=${e.key}><strong>${e.label}</strong>
    <span>${e.reason ?? (e.rows ? `プロ入りした卒業生 ${e.rows.length}人` : '読み込み中…')}</span>
    <button disabled=${!e.rows?.length} onClick=${() => onOpen(e)}>卒業生を見る</button></div>`);
}

export function AlumniPick({ hasSave, onStart, onBack }) {
  const [device, setDevice] = useState(null), [file, setFile] = useState(null), [open, setOpen] = useState(null);
  const [chosen, setChosen] = useState(null), [deviceError, setDeviceError] = useState(''), [fileError, setFileError] = useState('');
  const picker = useRef(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const store = createStore();
      const slots = await store.list();
      const entries = slots.map((s) => ({ key: s.id, label: `${slotLabel(s.id)}${s.school ? ` ・ ${s.school}` : ''}`,
        reason: s.unusable ? (s.newer ? '新しい版のセーブです。アプリを更新してください' : `古い版（版${s.schema}）のセーブは使えません`) : null }));
      if (alive) setDevice([...entries]);
      // 1枠ずつ読む（まとめて読むと端末が重くなる）
      for (let i = 0; i < slots.length && alive; i++) {
        if (entries[i].reason) continue;
        try { entries[i] = entryOf(slots[i].id, slotLabel(slots[i].id), (await store.peek(slots[i].id)).state); }
        catch (e) { entries[i] = { ...entries[i], reason: `読めません：${e.message}` }; }
        if (alive) setDevice([...entries]);
      }
    })().catch((e) => { if (alive) { setDevice([]); setDeviceError(`この端末のセーブを読めません：${e.message}`); } });
    return () => { alive = false; };
  }, []);
  const show = (entry) => { setOpen(entry); setChosen(null); };
  async function pick(e) {
    const input = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (!input) return;
    setFile(null); setFileError('');
    try {
      const entries = statesOf(await readSaveFile(input)).map(({ id, state }, i) => entryOf(`file${i}`, id ? slotLabel(id) : 'ファイル', state));
      if (!entries.length) throw new Error('セーブが入っていません');
      setFile(entries);
    } catch (error) {
      // 中身が JSON や UTF-8 でないときの英語の例外は、日本語に置き換える
      setFileError(`読み込めません：${error instanceof SyntaxError || error instanceof TypeError ? 'ファイルが壊れているか、セーブではありません' : error.message}`);
    }
  }
  function start() {
    try { onStart(newSuccessFromAlumnus(crypto.getRandomValues(new Uint32Array(1))[0], open.state, chosen)); }
    catch (e) { setFileError(e.message); }
  }

  if (!open) return html`<div class="sx-body"><section class="card sx-alumni">
    <h2>高校モードの卒業生から選ぶ</h2>
    <p class="muted">高校モードのセーブは読むだけで、書き換えません。</p>
    <h3>この端末のセーブ</h3>
    ${device === null ? html`<p>読み込み中…</p>` : deviceError ? html`<p class="inline-notice" role="alert">${deviceError}</p>` :
      device.length ? html`<${Slots} entries=${device} onOpen=${show}/>` : html`<p class="inline-notice">この端末に高校モードのセーブがありません。別の端末のセーブは「ファイルから」読めます。</p>`}
    <h3>ファイルから</h3>
    <p class="muted">高校モードの「ファイルへ書き出す」「全スロット」で作ったファイル（.json.gz）を読みます。</p>
    <button onClick=${() => picker.current.click()}>ファイルを選ぶ…</button>
    <input ref=${picker} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${pick}/>
    ${fileError ? html`<p class="inline-notice" role="alert">${fileError}</p>` : null}
    ${file ? html`<${Slots} entries=${file} onOpen=${show}/>` : null}
    <div class="sx-next"><button onClick=${onBack}>戻る</button></div></section></div>`;

  return html`<div class="sx-body"><section class="card sx-alumni">
    <h2>${open.label}</h2>
    <div class="sx-alumni-list">${open.rows.map((r) => html`<button key=${r.id} class="sx-alumnus" disabled=${!!r.reason} aria-pressed=${chosen === r.id} onClick=${() => setChosen(r.id)}>
      <${Portrait} player=${{ name: r.name, face: r.face, play: { cond: { form: 0 } } }} size=${40}/>
      <span><b>${r.name.join(' ')}</b> ${POSITION_NAMES[r.position] ?? r.position} ・ ${r.year}年度卒 ・ 卒業時の総合 ${ability(r.score)}
        <small>${FROM_NAMES[r.from]} ・ ${r.club}${r.retired ? ' ・ 引退' : ''}</small>
        <small>${r.reason ?? `開始 ${r.age}歳（${START_NAMES[r.start]}の能力）`}</small></span></button>`)}</div>
    ${hasSave ? html`<p class="muted">新しく始めると自動保存は順に上書きされます。残したいキャリアは先に手動枠へ保存してください。</p>` : null}
    ${fileError ? html`<p class="inline-notice" role="alert">${fileError}</p>` : null}
    <div class="sx-next"><button onClick=${() => show(null)}>戻る</button><button class="primary" disabled=${!chosen} onClick=${start}>入団オファーを見る</button></div></section></div>`;
}

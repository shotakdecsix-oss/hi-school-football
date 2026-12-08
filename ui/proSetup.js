// はじめる: ① 高校のセーブを選ぶ（読むだけ） → ② 卒業生を選ぶ → ③ クラブ名。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { createStore, slotLabel } from '../sim/store.js';
import { readSaveFile, statesOf } from '../sim/save.js';
import { prefData } from '../sim/prefs.js';
import { listGraduates, schoolNameOf } from '../sim/pro/roster.js';
import { checkClubName } from '../sim/pro/state.js';
import { PRO_DIVISIONS } from '../data/proClubs.js';
import { ALUMNI_MAX, SQUAD_SIZE, CLUB_NAME_MAX } from '../sim/pro/consts.js';
import { Portrait } from './portrait.js';
import { Help, Gauge } from './proParts.js';
import { POSITION_NAMES } from './successText.js';

const entryOf = (key, label, state) => ({ key, label: `${label} ・ ${schoolNameOf(state)}`, state, rows: listGraduates(state) });
// 既定のクラブ名: 学校のある地域 + FC（実在のクラブ名と重なるときは別の語尾）
function defaultName(school) {
  if (!school) return '';
  const name = schoolNameOf(school);
  let area;
  try { area = prefData(school).areas.find((a) => name.startsWith(a)); } catch { area = null; }
  const base = area ?? name.replace(/(学園)?(高校|高等学校)$/, ''), taken = new Set(PRO_DIVISIONS.flat());
  return ['FC', 'SC', 'クラブ'].map((s) => `${base}${s}`.slice(0, CLUB_NAME_MAX)).find((n) => !taken.has(n)) ?? '';
}
function Slots({ entries, onOpen }) {
  return entries.map((e) => html`<div class="sx-slot" key=${e.key}><strong>${e.label}</strong>
    <span>${e.reason ?? (e.rows ? `🎓 ${e.rows.length}人` : '読み込み中…')}</span>
    <button class="primary" disabled=${!e.rows?.length} onClick=${() => onOpen(e)}>選ぶ</button></div>`);
}
function Source({ onOpen, onNone, onBack }) {
  const [device, setDevice] = useState(null), [file, setFile] = useState(null), [error, setError] = useState('');
  const picker = useRef(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const store = createStore();
      const slots = await store.list();
      const entries = slots.map((s) => ({ key: s.id, label: `${slotLabel(s.id)}${s.school ? ` ・ ${s.school}` : ''}`,
        reason: s.unusable ? (s.newer ? '新しい版のセーブです。アプリを更新してください' : `古い版（版${s.schema}）のセーブは使えません`) : null }));
      if (alive) setDevice([...entries]);
      // 1枠ずつ読む（まとめて読むと端末が重くなる）。peek は何も書かない
      for (let i = 0; i < slots.length && alive; i++) {
        if (entries[i].reason) continue;
        try { entries[i] = entryOf(slots[i].id, slotLabel(slots[i].id), (await store.peek(slots[i].id)).state); }
        catch (e) { entries[i] = { ...entries[i], reason: `読めません：${e.message}` }; }
        if (alive) setDevice([...entries]);
      }
    })().catch((e) => { if (alive) { setDevice([]); setError(`この端末のセーブを読めません：${e.message}`); } });
    return () => { alive = false; };
  }, []);
  async function pick(e) {
    const input = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (!input) return;
    setFile(null); setError('');
    try { setFile(statesOf(await readSaveFile(input)).map(({ id, state }, i) => entryOf(`file${i}`, id ? slotLabel(id) : 'ファイル', state))); }
    catch (x) { setError(`読み込めません：${x instanceof SyntaxError || x instanceof TypeError ? 'ファイルが壊れているか、セーブではありません' : x.message}`); }
  }
  return html`<div class="sx-body"><section class="card sx-alumni">
    <h2>① 高校のセーブ <${Help}>卒業生を読み込むだけです。高校のデータは変わりません。<//></h2>
    ${device === null ? html`<p>読み込み中…</p>` : device.length ? html`<${Slots} entries=${device} onOpen=${onOpen}/>` : html`<p class="inline-notice">高校のセーブがありません</p>`}
    ${file ? html`<${Slots} entries=${file} onOpen=${onOpen}/>` : null}
    ${error ? html`<p class="inline-notice" role="alert">${error}</p>` : null}
    <input ref=${picker} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${pick}/>
    <div class="sx-next"><button onClick=${onBack}>戻る</button><button onClick=${() => picker.current.click()}>ファイルから読む</button>
      <button onClick=${onNone}>卒業生なし</button></div></section></div>`;
}
function Graduates({ entry, chosen, onChange, onNext, onBack }) {
  const toggle = (id) => onChange(chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length < ALUMNI_MAX ? [...chosen, id] : chosen);
  return html`<div class="sx-body"><section class="card sx-alumni">
    <h2>② 卒業生 ${chosen.length}/${ALUMNI_MAX} <${Help}>最大25人。残りは架空の選手で28人にします。ゲージ＝総合力、💤＝ブランク（卒業時の能力のまま）。<//></h2>
    <div class="sx-alumni-list">${entry.rows.map((r) => html`<button key=${r.id} class="sx-alumnus" aria-pressed=${chosen.includes(r.id)} onClick=${() => toggle(r.id)}>
      <${Portrait} player=${{ name: r.name, face: r.face, play: { cond: { form: 0 } } }} size=${40}/>
      <span title=${`${POSITION_NAMES[r.position] ?? r.position}・${r.age}歳・${r.year}年度卒`}><b>${r.name.join(' ')}</b> <small>${r.position}${r.blank ? ' 💤' : ''}</small><${Gauge} ovr=${r.ovr}/></span></button>`)}</div>
    <div class="sx-next"><button onClick=${onBack}>戻る</button>
      <button onClick=${() => onChange(entry.rows.slice(0, ALUMNI_MAX).map((r) => r.id))}>★ 強い順</button><button onClick=${() => onChange([])}>解除</button>
      <button class="primary" onClick=${onNext}>次へ ▶</button></div></section></div>`;
}
function ClubName({ initial, count, onStart, onBack }) {
  const [name, setName] = useState(initial), [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    try { onStart(checkClubName(name)); } catch (x) { setError(x.message); }
  }
  return html`<div class="sx-body"><form class="card sx-form" onSubmit=${submit}>
    <h2>③ クラブ名 <${Help}>J3 に参加します（J3 の実在の1クラブと入れ替わります）。自動保存は順に上書きされるので、残すセーブは先に手動枠へ。<//></h2>
    <label>クラブ名<input value=${name} maxlength=${CLUB_NAME_MAX} onInput=${(e) => { setName(e.currentTarget.value); setError(''); }}/></label>
    <p>🎓 ${count} ＋ 👤 ${SQUAD_SIZE - count} → <b>J3</b></p>
    ${error ? html`<p class="inline-notice" role="alert">${error}</p>` : null}
    <div class="sx-row"><button type="button" onClick=${onBack}>戻る</button><button class="primary" disabled=${!name.trim()}>▶ 始める</button></div></form></div>`;
}
export function Setup({ onStart, onBack }) {
  const [step, setStep] = useState('source'), [entry, setEntry] = useState(null), [chosen, setChosen] = useState([]);
  if (step === 'source') return html`<${Source} onBack=${onBack} onNone=${() => { setEntry(null); setChosen([]); setStep('name'); }}
    onOpen=${(e) => { setEntry(e); setChosen([]); setStep('grads'); }}/>`;
  if (step === 'grads') return html`<${Graduates} entry=${entry} chosen=${chosen} onChange=${setChosen} onNext=${() => setStep('name')} onBack=${() => setStep('source')}/>`;
  return html`<${ClubName} initial=${defaultName(entry?.state)} count=${chosen.length} onBack=${() => setStep(entry ? 'grads' : 'source')}
    onStart=${(clubName) => onStart({ school: entry?.state ?? null, ids: chosen, clubName })}/>`;
}

// サクセスモードの画面の土台: 状態・別セーブ・画面の切り替え。高校モードの保存には触らない。
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { newSuccess, joinClub, advanceWeek, setTraining, prepareMatch } from '../sim/success/state.js';
import { createSuccessStore, SUCCESS_SLOTS } from '../sim/success/store.js';
import { exportSuccess, exportName, readSuccessFile, summarize } from '../sim/success/file.js';
import { standings } from '../sim/success/league.js';
import { Title, Create, Offers } from './successTitle.js';
import { Week } from './successWeek.js';
import { PreMatch, MatchView } from './successMatch.js';
import { Report, Summary } from './successReport.js';

const store = createSuccessStore();
const SLOT_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };

function Saves({ state, onLoad, onClose }) {
  const [list, setList] = useState(null), [notice, setNotice] = useState(''), [confirm, setConfirm] = useState(''), [incoming, setIncoming] = useState(null);
  const picker = useRef(null);
  const refresh = () => store.list().then(setList).catch((e) => { setList([]); setNotice(e.message); });
  useEffect(() => { refresh(); }, []);
  const rows = [...SUCCESS_SLOTS, 'auto0', 'auto1'].map((id) => [id, list?.find((s) => s.id === id)]);
  async function save(id, entry) {
    if (entry && confirm !== `save:${id}`) { setConfirm(`save:${id}`); return; }
    try { await store.save(state, id, entry?.revision ?? null); setNotice(`${SLOT_NAMES[id]}に保存しました`); setConfirm(''); refresh(); }
    catch (e) { setNotice(e.message); }
  }
  async function load(id) {
    if (state && confirm !== `load:${id}`) { setConfirm(`load:${id}`); return; }
    try { await onLoad(await store.load(id)); } catch (e) { setNotice(e.message); }
  }
  // ファイルへの書き出し（高校モードの書き出しと同じ .json.gz）
  async function download() {
    try {
      const url = URL.createObjectURL(await exportSuccess(state)), link = document.createElement('a');
      link.href = url; link.download = exportName(state); link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setNotice('ファイルに書き出しました');
    } catch (e) { setNotice(e.message); }
  }
  // 読み込みは、中身を確かめて要約を見せてから（確認後に自動保存の続きになる）。壊れたファイルは理由を出して弾く
  async function pick(e) {
    const file = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (!file) return;
    try { setIncoming(await readSuccessFile(file)); setNotice(''); } catch (error) { setIncoming(null); setNotice(`読み込めません：${error.message}`); }
  }
  async function accept() {
    try { await onLoad(incoming); } catch (e) { setNotice(e.message); }
  }
  const info = incoming && summarize(incoming);
  return html`<div class="sx-overlay"><section class="card sx-saves"><header><h2>セーブと読み込み</h2><button onClick=${onClose}>閉じる</button></header>
    <p class="muted">サクセス専用の保存です。読み込むと、その内容が自動保存の続きになります。</p>
    <div class="sx-slot sx-file"><strong>ファイル</strong><span>端末の外にも残せます（高校モードと同じ .json.gz）</span>
      <button disabled=${!state} onClick=${download}>書き出す</button><button onClick=${() => picker.current.click()}>読み込む…</button>
      <input ref=${picker} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${pick}/></div>
    ${incoming ? html`<div class="sx-incoming"><p><strong>ファイルの内容</strong>：${info.name} ・ ${info.club ?? '入団前'} ・ ${info.season}季 ${info.round}節終了${info.phase === 'seasonEnd' ? '（シーズン終了）' : ''}</p>
      <p class="muted">${state ? 'いまの自動保存はこの内容で置き換わります（手動枠は残ります）。' : '読み込むと、この内容が自動保存の続きになります。'}</p>
      <button onClick=${accept}>この内容で続ける</button><button onClick=${() => setIncoming(null)}>やめる</button></div>` : null}
    <p role="status" class="inline-notice">${notice}</p>
    ${list === null ? html`<p>読み込み中…</p>` : rows.map(([id, s]) => html`<div class="sx-slot" key=${id}><strong>${SLOT_NAMES[id]}</strong>
      <span>${s ? `${s.name} ・ ${s.club ?? '入団前'} ・ ${s.round}節終了 ・ ${new Date(s.savedAt).toLocaleString('ja-JP')}` : '空き'}</span>
      ${state && SUCCESS_SLOTS.includes(id) ? html`<button onClick=${() => save(id, s)}>${confirm === `save:${id}` ? '上書きする' : '保存'}</button>` : null}
      <button disabled=${!s} onClick=${() => load(id)}>${confirm === `load:${id}` ? '本当に読み込む' : '読み込む'}</button></div>`)}
</section></div>`;
}

function App() {
  const [state, setState] = useState(null), [screen, setScreen] = useState('title'), [latest, setLatest] = useState(undefined);
  const [saves, setSaves] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [prepared, setPrepared] = useState(null), [mode, setMode] = useState('watch'), [report, setReport] = useState(null);
  const current = useRef(null);
  useEffect(() => { store.latest().then(setLatest).catch((e) => { setLatest(null); if (!e.message.includes('ありません')) setError(e.message); }); }, []);
  // 状態を差し替えて自動保存する。保存に失敗しても続けられる（画面に出す）
  async function commit(next) {
    current.current = next; setState(next); setError('');
    try { await store.save(next); setNotice('自動保存しました'); } catch (e) { setNotice(''); setError(`自動保存に失敗しました：${e.message}`); }
  }
  const home = (s) => (s.phase === 'offer' ? 'offers' : s.phase === 'seasonEnd' ? 'summary' : 'week');
  const guard = (fn) => (...args) => { try { return fn(...args); } catch (e) { setError(e.message); } };
  const resume = (s) => { current.current = s; setState(s); setPrepared(null); setReport(null); setScreen(home(s)); };
  const start = guard((options) => {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const s = newSuccess(seed, options);
    setScreen('offers'); commit(s);
  });
  const join = guard((id) => { const s = joinClub(state, id); setScreen('week'); commit(s); });
  const toPre = guard((plan) => {
    const s = setTraining(state, plan);
    setPrepared(prepareMatch(s)); setScreen('pre'); commit(s);
  });
  const instr = guard((value) => setPrepared(prepareMatch(current.current, { instr: value })));
  const play = (m) => { setMode(m); setScreen('match'); };
  // 試合結果を反映して週を進める
  const finish = guard((result) => {
    const before = current.current, out = advanceWeek(before, result);
    setReport({ ...out.report, round: before.round, own: out.own, hero: result.hero, opponent: prepared.opponent });
    setScreen('report'); setPrepared(null); commit(out.state);
  });
  const lastReport = guard(() => {
    const m = state.matches.at(-1), own = state.league.clubs.findIndex((c) => c.name === state.club.name);
    setReport({ ...m.report, round: m.round, own: { home: m.home, away: m.away, isHome: m.home === own, score: m.score }, hero: m.hero,
      opponent: state.league.clubs[m.home === own ? m.away : m.home].name });
    setScreen('report');
  });
  const rank = state?.league ? standings(state.league, state.seed).find((t) => t.name === state.club.name).rank : null;

  return html`<main class=${`sx screen-${screen}`}>
    ${screen !== 'match' && screen !== 'title' && state ? html`<header class="sx-bar"><strong>${state.hero.name.join(' ')}</strong>
      <span>${state.club ? `${state.club.name} ・ ${state.round}/38節終了 ・ ${state.round ? `${rank}位` : '開幕前'}` : '入団先を選ぶ'}</span>
      <small role="status">${notice}</small><button onClick=${() => setSaves(true)}>セーブ</button><button onClick=${() => { setScreen('title'); setPrepared(null); store.latest().then(setLatest).catch(() => setLatest(null)); }}>タイトル</button></header>` : null}
    ${error ? html`<p class="sx-error" role="alert">${error} <button onClick=${() => setError('')}>閉じる</button></p>` : null}
    ${screen === 'title' ? html`<${Title} latest=${latest} onContinue=${() => resume(latest.state)} onNew=${() => setScreen('create')} onSaves=${() => setSaves(true)}/>` :
      screen === 'create' ? html`<${Create} hasSave=${!!latest} onStart=${start} onBack=${() => setScreen('title')}/>` :
      screen === 'offers' ? html`<${Offers} state=${state} onJoin=${join}/>` :
      screen === 'week' ? html`<${Week} state=${state} onNext=${toPre} onReport=${state.matches.at(-1)?.report ? lastReport : null}/>` :
      screen === 'pre' ? html`<${PreMatch} state=${state} prepared=${prepared} onInstr=${instr} onPlay=${play} onBack=${() => setScreen('week')}/>` :
      screen === 'match' ? html`<${MatchView} prepared=${prepared} mode=${mode} onFinish=${finish} onBack=${() => setScreen('pre')}/>` :
      screen === 'report' ? html`<${Report} state=${state} report=${report} onNext=${() => setScreen(home(state))}/>` :
      html`<${Summary} state=${state} onTitle=${() => setScreen('title')}/>`}
    ${saves ? html`<${Saves} state=${screen === 'title' ? null : state} onClose=${() => setSaves(false)} onLoad=${async (s) => { setSaves(false); resume(s); await commit(s); }}/>` : null}
  </main>`;
}
render(html`<${App}/>`, (() => { const root = document.getElementById('app'); root.replaceChildren(); return root; })());

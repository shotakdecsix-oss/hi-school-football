// Jリーグモードの画面の土台: 状態・別セーブ（hsf-pro）・画面の切り替え。高校のセーブは読むだけ。
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { newPro, setSetup, advanceWeek, ownRank } from '../sim/pro/state.js';
import { prepareMatch } from '../sim/pro/match.js';
import { createProStore, PRO_SLOTS } from '../sim/pro/store.js';
import { exportPro, exportName, readProFile } from '../sim/pro/save.js';
import { ROUNDS, divisionName } from '../sim/pro/consts.js';
import { Setup } from './proSetup.js';
import { Home, Roster, Tactics, Standings } from './proScreens.js';
import { MatchView } from './proMatch.js';
import { Offseason } from './proOff.js';

const store = createProStore();
const SLOT_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };
const TABS = [['home', '🏠', 'ホーム'], ['tactics', '⚽', '先発'], ['roster', '👥', '名簿'], ['table', '📊', '順位']];

function Saves({ state, onLoad, onClose, onChanged }) {
  const [list, setList] = useState(null), [notice, setNotice] = useState(''), [confirm, setConfirm] = useState('');
  const picker = useRef(null);
  const refresh = () => store.list().then(setList).catch((e) => { setList([]); setNotice(e.message); });
  useEffect(() => { refresh(); }, []);
  const run = async (key, needsConfirm, work) => {
    if (needsConfirm && confirm !== key) { setConfirm(key); return; }
    setConfirm('');
    try { await work(); } catch (e) { setNotice(e.message); }
  };
  const download = () => run('', false, async () => {
    const url = URL.createObjectURL(await exportPro(state)), link = document.createElement('a');
    link.href = url; link.download = exportName(state); link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  const pick = (e) => {
    const file = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (file) run('', false, async () => onLoad(await readProFile(file)));
  };
  return html`<div class="pro-overlay"><section class="card sx-saves"><header><h2>セーブ</h2><button onClick=${onClose}>閉じる</button></header>
    ${[...PRO_SLOTS, 'auto0', 'auto1'].map((id) => { const e = list?.find((s) => s.id === id); return html`<div class="sx-slot" key=${id}><strong>${SLOT_NAMES[id]}</strong>
      <span>${!e ? '空き' : e.unusable ? (e.newer ? '新しい版のセーブ（使えません）' : `使えない版（版${e.schema}）`) : `${e.name} ・ ${e.season}季 ${e.round}/${ROUNDS}節`}</span>
      ${state && PRO_SLOTS.includes(id) && !e?.unusable ? html`<button onClick=${() => run(`save:${id}`, !!e, async () => { await store.save(state, id, e?.revision ?? null); setNotice(`${SLOT_NAMES[id]}に保存しました`); refresh(); })}>${confirm === `save:${id}` ? '上書きする' : '保存'}</button>` : null}
      ${e && !e.unusable ? html`<button onClick=${() => run(`load:${id}`, !!state, async () => onLoad(await store.load(id)))}>${confirm === `load:${id}` ? '本当に読む' : '読み込む'}</button>` : null}
      ${e ? html`<button onClick=${() => run(`del:${id}`, true, async () => { await store.remove(id); refresh(); onChanged(); })}>${confirm === `del:${id}` ? '本当に削除' : '削除'}</button>` : null}</div>`; })}
    <input ref=${picker} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${pick}/>
    <div class="sx-row">${state ? html`<button onClick=${download}>ファイルへ書き出す</button>` : null}<button onClick=${() => picker.current.click()}>ファイルから読む</button></div>
    <p role="status">${notice}</p></section></div>`;
}

function App() {
  const [screen, setScreen] = useState('title'), [state, setState] = useState(null), [latest, setLatest] = useState(undefined);
  const [prepared, setPrepared] = useState(null), [mode, setMode] = useState('watch');
  const [saves, setSaves] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState('');
  const current = useRef(null);
  const refreshLatest = () => store.latest().then(setLatest).catch((e) => { setLatest(null); if (e.name === 'ProVersionError') setError(e.message); });
  useEffect(() => { refreshLatest(); }, []);
  async function commit(next) {
    current.current = next; setState(next);
    try { await store.save(next); setNotice('✓保存'); }
    catch (e) { setNotice(''); setError(`自動保存できませんでした：${e.message}`); }
  }
  const guard = (fn) => (...args) => { try { setError(''); return fn(...args); } catch (e) { setError(e.message); } };
  const resume = (s) => { current.current = s; setState(s); setPrepared(null); setScreen('home'); };
  const start = guard((seed, options) => { const s = newPro(seed, options); resume(s); commit(s); });
  const play = guard((m) => { setPrepared(prepareMatch(current.current)); setMode(m); setScreen('match'); });
  const finish = guard((result) => { const s = advanceWeek(current.current, result); setPrepared(null); setScreen('home'); commit(s); });
  const setup = guard((value) => commit(setSetup(current.current, value)));
  const nextSeason = guard((make) => { const s = make(); resume(s); commit(s); });
  const title = () => { setScreen('title'); setPrepared(null); refreshLatest(); };
  const inClub = state && !['title', 'setup', 'match', 'off'].includes(screen);

  return html`<main class=${`sx pro screen-${screen}`}>
    ${inClub ? html`<header class="sx-bar"><strong>${state.club.name}</strong>
      <nav class="pro-nav">${TABS.map(([id, icon, label]) => html`<button aria-pressed=${screen === id} onClick=${() => setScreen(id)}><span aria-hidden="true">${icon}</span> ${label}</button>`)}</nav>
      <span class="pro-season">${divisionName(state.club.level)}${state.round ? ` ${ownRank(state)}位` : ''} <progress max=${ROUNDS} value=${state.round} aria-label=${`${state.round}/${ROUNDS}節`}/></span>
      <small role="status">${notice}</small><button aria-label="セーブ" title="セーブ" onClick=${() => setSaves(true)}>💾</button><button aria-label="タイトル" title="タイトル" onClick=${title}>⏏</button></header>` : null}
    ${error ? html`<p class="sx-error" role="alert">${error} <button onClick=${() => setError('')}>閉じる</button></p>` : null}
    ${screen === 'title' ? html`<section class="title-screen"><div><span class="eyebrow">J.LEAGUE MODE</span><h1>Jリーグモード</h1><p>卒業生と挑む。</p></div>
        <div class="title-actions">${latest ? html`<button class="primary" onClick=${() => resume(latest.state)}>続きから（${latest.state.club.name}・${latest.state.season}季${latest.state.round}節）</button>` : null}
          ${latest?.recovered ? html`<p class="inline-notice">最新の自動保存が読めないため、1つ前の自動保存です。</p>` : null}
          <button class=${latest === null ? 'primary' : ''} onClick=${() => setScreen('setup')}>はじめから</button><button onClick=${() => setSaves(true)}>セーブを読み込む</button>
          <a href="game.html">高校モードへ</a></div></section>` :
      screen === 'setup' ? html`<${Setup} onStart=${start} onBack=${title}/>` :
      screen === 'match' ? html`<${MatchView} prepared=${prepared} clubName=${state.club.name} mode=${mode} onFinish=${finish} onBack=${() => setScreen('home')}/>` :
      screen === 'tactics' ? html`<${Tactics} state=${state} onSetup=${setup}/>` :
      screen === 'roster' ? html`<${Roster} state=${state}/>` :
      screen === 'table' ? html`<${Standings} state=${state}/>` :
      screen === 'off' ? html`<${Offseason} state=${state} onStart=${nextSeason}/>` :
      html`<${Home} state=${state} onPlay=${play} onTactics=${() => setScreen('tactics')} onSeasonEnd=${() => setScreen('off')}/>`}
    ${saves ? html`<${Saves} state=${screen === 'title' ? null : state} onClose=${() => setSaves(false)} onChanged=${refreshLatest}
      onLoad=${async (s) => { setSaves(false); resume(s); await commit(s); }}/>` : null}
  </main>`;
}
render(html`<${App}/>`, (() => { const root = document.getElementById('app'); root.replaceChildren(); return root; })());

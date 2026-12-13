// 日本代表監督モードの画面の土台: 状態・別セーブ（hsf-national）・画面の切り替え。ほかのモードのセーブには触らない。
// 入口は ?go=new|continue|load。タイトルのカードは D-5（大会を戦う流れ）が済むまで「準備中」のまま（直接 national.html?go=new で開く）。
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { newNational, setSquad, squadPool, setCaptain } from '../sim/national/save.js';
import { autoCall } from '../sim/national/squad.js';
import { beginCycle, startNextCycle, applyGame, simGame, simStep, simCycle, confirmCall, callKind, callKey, callMade, rosterIds } from '../sim/national/cycle.js';
import { CycleScreen } from './nationalCycle.js';
import { NationalSchedule } from './nationalSchedule.js';
import { prepareCycleMatch, gameOfResult } from './nationalPlay.js';
import { BaseTactics, MatchTactics } from './nationalTactics.js';
import { nextGame } from '../sim/national/cycle.js';
import { assertNational } from '../sim/national/save.js';
import { MatchView } from './proMatch.js';
import { createNationalStore, NATIONAL_SLOTS } from '../sim/national/store.js';
import { StartScreen, CallScreen } from './nationalScreens.js';
import { PlayersView } from './nationalPlayers.js';
import { DiagInfo } from './diag.js';
import { LineIcon } from './lineIcon.js';
import { TOP_URL, entryOf, dropEntry, autoSave, ConfirmReplace, askNew, askLoad } from './topEntry.js';

const store = createNationalStore();
const GO = entryOf(globalThis.location?.search ?? '');
const SLOT_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };
// サクセスの選手（殿堂。D-6 で渡す）。それまでは空
const successPlayers = () => [];
const seedOf = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
const label = (s) => `${s.manager.name} ・ ${s.pool.mode === 'success' ? 'サクセス' : s.pool.mode === 'history' ? '歴代' : '両方'}`;

function Saves({ state, onLoad, onClose }) {
  const [list, setList] = useState(null), [notice, setNotice] = useState(''), [confirm, setConfirm] = useState('');
  const refresh = () => store.list().then(setList).catch((e) => { setList([]); setNotice(e.message); });
  useEffect(() => { refresh(); }, []);
  const run = async (key, needsConfirm, work) => {
    if (needsConfirm && confirm !== key) { setConfirm(key); return; }
    setConfirm('');
    try { await work(); } catch (e) { setNotice(e.message); }
  };
  return html`<div class="pro-overlay"><section class="card sx-saves"><header><h2>セーブ</h2><button onClick=${onClose}>閉じる</button></header>
    ${[...NATIONAL_SLOTS, 'auto0', 'auto1'].map((id) => { const e = list?.find((s) => s.id === id); return html`<div class="sx-slot" key=${id}><strong>${SLOT_NAMES[id]}</strong>
      <span>${!e ? '空き' : e.unusable ? (e.newer ? '新しい版（使えません）' : `使えない版（版${e.schema}）`) : `${e.name} ・ 第${e.cycle}周期`}</span>
      ${state && NATIONAL_SLOTS.includes(id) && !e?.unusable ? html`<button aria-label="保存" onClick=${() => run(`save:${id}`, !!e, async () => { await store.save(state, id, e?.revision ?? null); setNotice('✓保存'); refresh(); })}><${LineIcon} name="save"/>${confirm === `save:${id}` ? '上書き' : ''}</button>` : null}
      ${e && !e.unusable ? html`<button aria-label="読み込む" onClick=${() => run('', false, async () => onLoad(await store.load(id)))}><${LineIcon} name="load"/></button>` : null}
      ${e ? html`<button aria-label="削除" onClick=${() => run(`del:${id}`, true, async () => { await store.remove(id); refresh(); })}><${LineIcon} name="trash"/>${confirm === `del:${id}` ? '本当に' : ''}</button>` : null}</div>`; })}
    <p role="status">${notice}</p><${DiagInfo}/></section></div>`;
}

function App() {
  const [screen, setScreen] = useState(GO === 'new' ? 'start' : 'boot'), [state, setState] = useState(null);
  const [saves, setSaves] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState(''), [asking, setAsking] = useState(null), [hasAuto, setHasAuto] = useState(false);
  const saving = useRef(Promise.resolve());
  useEffect(() => {
    dropEntry();
    autoSave(store).then((a) => setHasAuto(!!a && !a.unknown));
    if (!GO) location.replace(TOP_URL);
    else if (GO === 'load') setSaves(true);
    else if (GO === 'continue') store.latest().then(({ state: s, recovered }) => { resume(s); if (recovered) setNotice('1つ前の自動保存から再開'); }).catch((e) => setError(e.message));
  }, []);
  const resume = (s) => { setState(s); setScreen(s.phase === 'start' ? 'call' : 'cycle'); };
  async function commit(next) {
    setState(next);
    try { saving.current = store.save(next); await saving.current; setNotice('✓保存'); setHasAuto(true); }
    catch (e) { setNotice(''); setError(`自動保存できませんでした：${e.message}`); throw e; }
  }
  const guard = (fn) => (...args) => { try { setError(''); return fn(...args); } catch (e) { setError(e.message); } };
  const start = guard(({ mode, managerName }) => {
    const s = newNational(seedOf(), { mode, successPlayers: successPlayers(), managerName }), go = () => { resume(s); commit(s).catch(() => {}); };
    autoSave(store).then((has) => { if (has) setAsking(askNew(go)); else go(); });
  });
  const load = async (s) => {
    const go = async () => { setSaves(false); resume(s); await commit(s).catch(() => {}); }, now = await autoSave(store);
    if (now) setAsking(askLoad(now.unknown ? '確認できません' : now.name, label(s), go)); else await go();
  };
  const [prepared, setPrepared] = useState(null), [busy, setBusy] = useState(false), [callThen, setCallThen] = useState(null);
  // 招集（最初の1回は周期を始める。以後は窓・大会ごと。then = 'play' なら確定のあとそのまま試合へ）
  const confirmSquad = async (ids) => {
    const next = state.phase === 'start' ? beginCycle(setSquad(state, ids, 'friendly')) : confirmCall(state, ids);
    await commit(next);
    if (callThen === 'play') { setCallThen(null); setScreen('prep'); } else setScreen('cycle');
  };
  const goCall = (then) => { setCallThen(then); setScreen('call'); };
  // 周期の操作。結果は検査（applyGame）を通ってから保存する。失敗しても状態は変わらない
  const act = (fn) => guard(() => {
    const next = fn();
    setBusy(true);
    return commit(next).catch(() => {}).finally(() => setBusy(false));
  });
  const play = guard(() => { if (!callMade(state)) goCall('play'); else setScreen('prep'); });
  const kickoff = guard((setup) => { setPrepared(prepareCycleMatch(state, undefined, setup)); setScreen('match'); });
  const saveBase = (tactics) => commit(assertNational({ ...state, tactics }));
  const finishMatch = guard(async (result) => { await commit(applyGame(state, gameOfResult(result))); setPrepared(null); setScreen('cycle'); });
  const title = () => { saving.current.catch(() => {}).then(() => { location.href = TOP_URL; }); };
  const onPlayers = () => setScreen('players'), onTactics = () => setScreen('tactics');
  return html`<main class=${`sx pro nat screen-${screen}`}>
    ${state && screen !== 'cycle' && screen !== 'schedule' ? html`<header class="sx-bar"><strong>${label(state)}</strong><span/><small role="status">${notice}</small>
      <button aria-label="セーブ" title="セーブ" onClick=${() => setSaves(true)}><${LineIcon} name="save"/> セーブ</button><button aria-label="タイトル" title="タイトル" onClick=${title}><${LineIcon} name="flag"/> タイトル</button></header>` : null}
    ${error ? html`<p class="sx-error" role="alert">${error} <button onClick=${() => setError('')}>閉じる</button></p>` : null}
    ${screen === 'boot' ? html`<div class="sx-body">${error ? html`<button onClick=${title}>タイトル</button>` : html`<p class="loading">読み込み中…</p>`}</div>` :
      screen === 'start' ? html`<${StartScreen} successPlayers=${successPlayers()} canContinue=${hasAuto} onStart=${start} onBack=${title}
        onContinue=${() => store.latest().then(({ state: s }) => resume(s)).catch((e) => setError(e.message))} onLoad=${() => setSaves(true)}/>` :
      screen === 'match' ? html`<${MatchView} prepared=${prepared} clubName="日本" mode="watch" intervene onFinish=${finishMatch} onBack=${() => { setPrepared(null); setScreen('cycle'); }}/>` :
      screen === 'cycle' ? html`<${CycleScreen} state=${state} profile=${label(state)} notice=${notice} busy=${busy} onPlay=${play} onCall=${() => goCall(null)} onTactics=${onTactics} onPlayers=${onPlayers} onSchedule=${() => setScreen('schedule')} onGame=${act(() => applyGame(state, simGame(state)))} onStep=${act(() => simStep(state))} onCycle=${act(() => simCycle(state))} onNext=${act(() => startNextCycle(state))} onSaves=${() => setSaves(true)} onTitle=${title}/>` :
      screen === 'schedule' ? html`<${NationalSchedule} state=${state} busy=${busy} onHome=${() => setScreen('cycle')} onPlay=${play} onTactics=${onTactics} onPlayers=${onPlayers}/>` :
      screen === 'players' ? html`<${PlayersView} players=${squadPool(state)} roster=${rosterIds(state)} captain=${state.captain ?? null} onCaptain=${guard((id) => commit(setCaptain(state, id)).catch(() => {}))} onBack=${() => setScreen('cycle')}/>` :
      screen === 'tactics' ? html`<${BaseTactics} state=${state} busy=${busy} onSave=${saveBase} onBack=${() => setScreen('cycle')}/>` :
      screen === 'prep' ? html`<${MatchTactics} state=${state} opponent=${nextGame(state).name} busy=${busy} onStart=${kickoff} onBack=${() => setScreen('cycle')}/>` :
      html`<${CallScreen} state=${state} players=${squadPool(state)} kind=${state.phase === 'start' ? 'friendly' : callKind(state)}
        lotKey=${state.phase === 'start' ? 'start' : callKey(state)}
        initial=${state.phase === 'start' ? state.squad ?? autoCall(state.pool, 'friendly') : state.calls?.[callKey(state)] ?? rosterIds(state)}
        savedIds=${state.phase === 'start' ? state.squad ?? null : state.calls?.[callKey(state)] ?? null} onConfirm=${confirmSquad}
        onBack=${state.phase === 'start' ? null : () => { setCallThen(null); setScreen('cycle'); }}/>`}
    ${saves ? html`<${Saves} state=${['call', 'cycle', 'players', 'tactics', 'prep'].includes(screen) ? state : null} onClose=${() => { setSaves(false); if (screen === 'boot') title(); }} onLoad=${load}/>` : null}
    ${asking ? html`<${ConfirmReplace} asking=${asking} onNo=${() => setAsking(null)} onYes=${() => { setAsking(null); asking.go(); }}/>` : null}
  </main>`;
}
render(html`<${App}/>`, (() => { const root = document.getElementById('app'); root.replaceChildren(); return root; })());

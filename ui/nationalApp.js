import {useMusicScene} from './sound.js';
import {screenScene} from './bgmScenes.js';
import {nationalCrowd} from './matchLevel.js';
// 日本代表監督モードの画面の土台: 状態・別セーブ（hsf-national）・画面の切り替え。ほかのモードのセーブには触らない。
// 入口は ?go=new|continue|load。タイトルのカードは D-5（大会を戦う流れ）が済むまで「準備中」のまま（直接 national.html?go=new で開く）。
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { newNational, setSquad, squadPool, setCaptain, assertNational } from '../sim/national/save.js';
import { autoCall } from '../sim/national/squad.js';
import { beginCycle, startNextCycle, applyGame, confirmCall, callKind, callKey, callMade, rosterIds, nextGame, currentStep, repairState } from '../sim/national/cycle.js';
import { CycleScreen, NationalNav, stepName } from './nationalCycle.js';
import { NationalSchedule } from './nationalSchedule.js';
import { prepareCycleMatch, gameOfResult } from './nationalPlay.js';
import { BaseTactics, MatchTactics } from './nationalTactics.js';
import { MatchView, Client } from './proMatch.js';
import { quickPlay } from './nationalQuick.js';
import { createNationalStore, NATIONAL_SLOTS } from '../sim/national/store.js';
import { StartScreen, CallScreen } from './nationalScreens.js';
import { PlayersView } from './nationalPlayers.js';
import { HallScreen } from './nationalHall.js';
import { createHallStore } from '../sim/hall/store.js';
import { DiagInfo } from './diag.js';
import { LineIcon } from './lineIcon.js';
import { NationalVersus, NationalCrest, WorldTrophy, worldTitleEarned } from './nationalArt.js';
import { ResultOverlay } from './resultOverlay.js';
import { TOP_URL, entryOf, dropEntry, autoSave, ConfirmReplace, askNew, askLoad } from './topEntry.js';
import {usePreference} from './preferences.js';
import {applyAppearance,readAppearance,validMode,validCustom,DEFAULT_CUSTOM} from './themeCore.js';
import { HeadRow, GearMenu } from './bars.js';
import {fatigueShown} from './fatigueShown.js';
fatigueShown.on=false; // B183: 代表は蓄積疲労が無いので表示しない

const store = createNationalStore();
const GO = entryOf(globalThis.location?.search ?? '');
const SLOT_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };
const hallStore = createHallStore(); // 殿堂（H-4）。プールには始める時点の中身を写す
const seedOf = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
const label = (s) => `${s.manager.name} ・ ${s.pool.mode === 'success' ? '殿堂' : s.pool.mode === 'history' ? '歴代' : '両方'}`;
const recentGame = (before, game, method) => {
  const fixture = nextGame(before);
  return { ...game, opponent: fixture.name, competition: stepName(currentStep(before)), method };
};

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

// 試合終了の音: 親善は公式戦にしない。W杯の決勝は世界優勝の演出（歓声）のあとにジングル。
const matchEnd = (game) => { const final = !!game?.ko && game.stage === '決勝'; return { official: game?.label !== 'friendly', champion: final, cheerLater: final && game.label === 'wc' }; };

function App() {
  const [screen, setScreen] = useState(GO === 'new' ? 'start' : 'boot'), [state, setState] = useState(null);
  const [themeMode]=usePreference('theme','pop',{valid:validMode}),[themeCustom]=usePreference('themeCustom',DEFAULT_CUSTOM,{valid:validCustom});
  useEffect(()=>{applyAppearance(document.documentElement,themeMode,themeCustom);},[themeMode,themeCustom]);
  const [saves, setSaves] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState(''), [asking, setAsking] = useState(null), [hasAuto, setHasAuto] = useState(false);
  const [recent, setRecent] = useState(null), [playOrigin, setPlayOrigin] = useState('cycle'), [hall, setHall] = useState([]);
  const [worldTitle, setWorldTitle] = useState(null);
  useEffect(() => { if (screen === 'start') hallStore.list().then(setHall).catch(() => setHall([])); }, [screen]);
  const pendingResult = useRef(null), writingResult = useRef(false), savingCall = useRef(false);
  const saving = useRef(Promise.resolve());
  useEffect(() => {
    dropEntry();
    autoSave(store).then((a) => setHasAuto(!!a && !a.unknown));
    if (!GO) location.replace(TOP_URL);
    else if (GO === 'load') setSaves(true);
    else if (GO === 'continue') store.latest().then(({ state: s, recovered }) => { resume(s); if (recovered) setNotice('1つ前の自動保存から再開'); }).catch((e) => setError(e.message));
  }, []);
  const resume = (saved) => { const s = repairState(saved); setRecent(null); setState(s); setScreen(s.phase === 'start' ? 'call' : 'cycle'); };
  async function commit(next, afterSave = false) {
    if (!afterSave) setState(next);
    try {
      saving.current = store.save(next);
      await saving.current;
      if (afterSave) setState(next);
      setNotice('✓保存'); setHasAuto(true);
    }
    catch (e) { setNotice(''); setError(`自動保存できませんでした：${e.message}`); throw e; }
  }
  const guard = (fn) => (...args) => { try { setError(''); return fn(...args); } catch (e) { setError(e.message); } };
  const start = async ({ mode, managerName }) => {
    try {
      setError('');
      const s = newNational(seedOf(), { mode, successPlayers: await hallStore.list(), managerName }), go = () => { resume(s); commit(s).catch(() => {}); };
      autoSave(store).then((has) => { if (has) setAsking(askNew(go)); else go(); });
    } catch (e) { setError(e.message); }
  };
  const load = async (s) => {
    const go = async () => { const fixed = repairState(s); setSaves(false); resume(fixed); await commit(fixed).catch(() => {}); }, now = await autoSave(store);
    if (now) setAsking(askLoad(now.unknown ? '確認できません' : now.name, label(s), go)); else await go();
  };
  const [prepared, setPrepared] = useState(null), [busy, setBusy] = useState(false), [callThen, setCallThen] = useState(null);
  // 招集（最初の1回は周期を始める。以後は窓・大会ごと。then = 'play' なら確定のあとそのまま試合へ）
  const confirmSquad = async (ids) => {
    if (savingCall.current) return;
    const next = state.phase === 'start' ? beginCycle(setSquad(state, ids, 'friendly')) : confirmCall(state, ids);
    savingCall.current = true;
    try {
      await commit(next, true);
      if (callThen === 'play') { setCallThen(null); setScreen('prep'); } else setScreen('cycle');
    } finally { savingCall.current = false; }
  };
  const goCall = (then) => { setCallThen(then); setScreen('call'); };
  const backFromCall = () => {
    if (savingCall.current) return;
    setScreen(callThen === 'play' ? playOrigin : 'cycle');
    setCallThen(null);
  };
  const act = (fn) => guard(() => {
    const next = fn();
    setBusy(true);
    return commit(next).catch(() => {}).finally(() => setBusy(false));
  });
  const play = guard(() => {
    if (busy || !nextGame(state)) return;
    setPlayOrigin(screen);
    if (!callMade(state)) goCall('play'); else setScreen('prep');
  });
  const kickoff = guard((setup) => { setPrepared(prepareCycleMatch(state, undefined, setup)); setScreen('versus'); });
  const saveBase = (tactics) => commit(assertNational({ ...state, tactics }));
  // 保存に失敗しても同じ状態を書き直す。結果の反映・試合の計算は再実行しない。
  async function saveResult() {
    const pending = pendingResult.current;
    if (!pending || writingResult.current) return;
    writingResult.current = true;
    setError(''); setBusy(true);
    try {
      await commit(pending.next, true);
      setRecent(pending.recent);
      if (pending.worldTitle) setWorldTitle({
        type:'win', special:true, crowd:true, world:true, color:'#1d4ed8', title:'世界優勝',
        competition:'ワールドカップ', score:pending.recent ? '日本 ' + pending.recent.score.join(' – ') + ' ' + pending.recent.opponent +
          (pending.recent.pk ? '（PK ' + pending.recent.pk.join(' – ') + '）' : '') : '',
      });
      setPrepared(null);
      pendingResult.current = null;
      setScreen('cycle');
    } catch {
      // 保存エラーは commit が表示する。再試行用に pending を残す。
    } finally {
      writingResult.current = false;
      setBusy(false);
    }
  }
  function queueResult(next, latest) {
    const worldTitle = worldTitleEarned(state,next);
    pendingResult.current = { next, recent: latest, worldTitle };
    setScreen('result-save');
    return saveResult();
  }
  const finishMatch = guard((result) => {
    if (pendingResult.current) return;
    const game = gameOfResult(result);
    return queueResult(applyGame(state, game), recentGame(state, game, '試合'));
  });
  // 簡易進行も観戦と同じエンジンで1試合ずつ計算する（ui/nationalQuick.js）
  const [progress, setProgress] = useState(null), stopQuick = useRef(false);
  const quick = (range) => guard(async () => {
    if (pendingResult.current || busy) return;
    let latest, client;
    stopQuick.current = false;
    setError(''); setBusy(true); setProgress({ count: 0, last: null }); setScreen('quick-run');
    try {
      client = new Client();
      const { next, count, error: failed } = await quickPlay(state, range, {
        run: (prepared) => client.send('skip', { prepared }), stopped: () => stopQuick.current,
        onGame: (before, game, n) => { latest = recentGame(before, game, '簡易進行'); setProgress({ count: n, last: latest }); },
      });
      if (failed) setError(`${count}試合まで進めて止まりました。${failed.message}`);
      if (count) await queueResult(next, latest);
      else { setScreen('cycle'); setBusy(false); }
    } catch (e) { setError(e.message); setScreen('cycle'); setBusy(false); }
    finally { client?.close(); setProgress(null); }
  });
  const title = () => { saving.current.catch(() => {}).then(() => { location.href = TOP_URL; }); };
  // 親善の対戦紹介は公式戦ではないので、曲を変えない
  useMusicScene(screen==='versus'&&nextGame(state)?.label==='friendly'?'national':screenScene('national',screen));
  const onPlayers = () => setScreen('players'), onTactics = () => setScreen('tactics');
  const tacticDraft = useRef(null); // いま編集中の枠と下書き（戦術画面を出ると消す）
  const navigate = (action) => {
    if (screen === 'tactics' && tacticDraft.current?.setup && !globalThis.confirm('保存していない戦術を破棄しますか？')) return;
    tacticDraft.current = null; action();
  };
  return html`<main class=${`sx pro nat screen-${screen}`+(screen==='cycle'&&themeMode!=='pop'?' ds-dark':'')}>
    ${state && !['cycle', 'schedule', 'players', 'tactics', 'prep', 'result-save', 'versus', 'quick-run'].includes(screen) ? html`<${HeadRow} right=${html`<small class="bar-state" role="status">${notice}</small><${GearMenu}><button type="button" onClick=${() => setSaves(true)}><${LineIcon} name="save"/> セーブ</button><button type="button" onClick=${title}><${LineIcon} name="flag"/> タイトル</button></${GearMenu}>`}><strong>${label(state)}</strong></${HeadRow}>` : null}
    ${error && screen !== 'result-save' ? html`<p class="sx-error" role="alert">${error} <button onClick=${() => setError('')}>閉じる</button></p>` : null}
    ${screen === 'boot' ? html`<div class="sx-body">${error ? html`<button onClick=${title}>タイトル</button>` : html`<p class="loading">読み込み中…</p>`}</div>` :
      screen === 'start' ? html`<${StartScreen} successPlayers=${hall} canContinue=${hasAuto} onStart=${start} onBack=${title}
        onContinue=${() => store.latest().then(({ state: s }) => resume(s)).catch((e) => setError(e.message))} onLoad=${() => setSaves(true)} onHall=${() => setScreen('hall')}/>` :
      screen === 'hall' ? html`<${HallScreen} onBack=${() => setScreen('start')}/>` :
      screen === 'quick-run' ? html`<section class="sx-body sx-wait" aria-label="簡易進行">
        <p role="status">試合を計算中…（${(progress?.count ?? 0) + 1}試合目）</p>
        ${progress?.last ? html`<p>直前: 日本 ${progress.last.score.join(' – ')} ${progress.last.opponent}</p>` : null}
        <button onClick=${() => { stopQuick.current = true; }}>この試合で止める</button></section>` :
      screen === 'versus' ? html`<${NationalVersus} prepared=${prepared} opponentId=${nextGame(state)?.opp} onContinue=${() => setScreen('match')}/>` :
      screen === 'match' ? html`<${MatchView} prepared=${prepared} clubName="日本" crowd=${nationalCrowd(nextGame(state))} nationalOpponent=${nextGame(state)?.opp} end=${matchEnd(nextGame(state))} mode="watch" intervene onFinish=${finishMatch} onBack=${() => { setPrepared(null); setScreen('prep'); }}/>` :
      screen === 'result-save' ? html`<section class="sx-body sx-wait" aria-label="試合結果の保存">
        ${busy ? html`<p role="status">試合結果を保存中…</p>` : html`<p class="sx-error" role="alert">${error}</p><button class="primary" onClick=${saveResult}>保存を再試行</button>`}</section>` :
      screen === 'cycle' ? html`<${CycleScreen} state=${state} recent=${recent} profile=${label(state)} notice=${notice} busy=${busy} onPlay=${play} onCall=${() => goCall(null)} onTactics=${onTactics} onPlayers=${onPlayers} onSchedule=${() => setScreen('schedule')} onGame=${quick('game')} onStep=${quick('step')} onCycle=${quick('cycle')} onNext=${act(() => startNextCycle(state))} onSaves=${() => setSaves(true)} onTitle=${title}/>` :
      screen === 'schedule' ? html`<${NationalSchedule} state=${state} busy=${busy} onHome=${() => setScreen('cycle')} notice=${notice} onSaves=${() => setSaves(true)} onTitle=${title} onPlay=${play} onTactics=${onTactics} onPlayers=${onPlayers}/>` :
      ['players', 'tactics'].includes(screen) ? html`<div class="nat-home nat-edit">
        <${NationalNav} page=${screen} busy=${busy} matchReady=${!!nextGame(state)} onHome=${() => navigate(() => setScreen('cycle'))} onPlayers=${() => { if (screen !== 'players') navigate(onPlayers); }} onTactics=${() => { if (screen !== 'tactics') navigate(onTactics); }} onPlay=${() => navigate(play)} onSchedule=${() => navigate(() => setScreen('schedule'))}/>
        ${screen === 'players' ? html`<${PlayersView} mode=${state.pool.mode} players=${squadPool(state)} roster=${rosterIds(state)} captain=${state.captain ?? null} onCaptain=${guard((id) => commit(setCaptain(state, id)).catch(() => {}))}/>` : html`<${BaseTactics} state=${state} busy=${busy} onSave=${saveBase} draft=${tacticDraft.current} onDraft=${(d) => { tacticDraft.current = d; }}/>`}
      </div>` :
      screen === 'prep' ? html`<${MatchTactics} state=${state} opponent=${nextGame(state).name} opponentId=${nextGame(state).opp} competition=${stepName(currentStep(state))} busy=${busy} onStart=${kickoff} onBack=${() => setScreen(playOrigin)}/>` :
      html`<${CallScreen} state=${state} players=${squadPool(state)} kind=${state.phase === 'start' ? 'friendly' : callKind(state)}
        lotKey=${state.phase === 'start' ? 'start' : callKey(state)}
        initial=${state.phase === 'start' ? state.squad ?? autoCall(state.pool, 'friendly', { seed: state.seed, key: callKey(state) }) : state.calls?.[callKey(state)] ?? rosterIds(state)}
        savedIds=${state.phase === 'start' ? state.squad ?? null : state.calls?.[callKey(state)] ?? null} onConfirm=${confirmSquad}
        onBack=${state.phase === 'start' ? null : backFromCall}/>`}
    ${saves ? html`<${Saves} state=${['call', 'cycle', 'players', 'tactics', 'prep'].includes(screen) ? state : null} onClose=${() => { setSaves(false); if (screen === 'boot') title(); }} onLoad=${load}/>` : null}
    ${asking ? html`<${ConfirmReplace} asking=${asking} onNo=${() => setAsking(null)} onYes=${() => { setAsking(null); asking.go(); }}/>` : null}
    ${worldTitle && screen === 'cycle' ? html`<${ResultOverlay} cue=${worldTitle} className="result-world" onDone=${() => setWorldTitle(null)}>
      <div class="result-world-art"><${NationalCrest} size=${44}/><${WorldTrophy}/></div><//>` : null}
  </main>`;
}
{const a=readAppearance();applyAppearance(document.documentElement,a.mode,a.custom);}
render(html`<${App}/>`, (() => { const root = document.getElementById('app'); root.replaceChildren(); return root; })());

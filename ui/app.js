import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { newGame } from '../sim/state.js';
import { advanceDay, needsResponse, nextEventDay } from '../sim/advance.js';
import { calendar, dateLabel } from '../sim/clock.js';
import { checkState } from '../sim/check.js';
import { createStore } from '../sim/store.js?v=2';
import { exportSave, readSaveFile, serialize } from '../sim/save.js';
import { PlayersScreen } from './players.js';
import { MatchesHub, MatchScreen } from './matches.js';
import { saveBaseSetup, completeFriendly, replayInput } from '../sim/friendly.js';
import { createSeason, nextOwnMatch, dueMatch, opponentId, completeOfficial, seasonCompetitions } from '../sim/competitions.js';
import { TEST_PROFILE } from '../sim/seasonProfile.js';
import { TrainingScreen } from './training.js';
import { menuForDay, menuLabel, growthReports } from '../sim/training.js';
import {pendingReports,acknowledgeReport,seasonEnded} from '../sim/seasonReview.js';
import {ReportScreen,SeasonReviewScreen,playTimeLabel} from './seasonReview.js';
import {PwaStatus} from './pwa.js';
import {startNextSeason} from '../sim/seasonTransition.js';
import {ClubScreen} from './club.js';
import {RecruitingScreen} from './recruiting.js';
import {actionUsed} from '../sim/recruiting.js';
import {makeDemo,finishDemoYear} from '../sim/demo.js';

const trialValue=new URLSearchParams(location.search).get('trial');
const TRIAL=['recruiting','year-end'].includes(trialValue)?trialValue:null;
const store = TRIAL?createStore({open:(_name,version)=>indexedDB.open(`hsf-trial-${TRIAL}`,version)}):createStore();
const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
const NAV = ['ホーム', '選手', '試合', '練習', '部'];
const ICONS = ['M3 10 12 3l9 7 M5 9v12h14V9 M10 21v-6h4v6', 'M5 21c0-8 14-8 14 0 M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M3 5h18v14H3z M12 5v14 M9 12h6', 'M12 3 5 20h14z M8 13h8', 'M12 3 4 6v6c0 4 4 8 8 9 4-1 8-5 8-9V6z'];

function App() {
  const [game, setGame] = useState(null), current = useRef(null);
  const [match, setMatch] = useState(null);
  const [page, setPage] = useState('ホーム'), [message, setMessage] = useState(''), [error, setError] = useState('');
  const [busy, setBusy] = useState(false), lock = useRef(false);
  const [slots, setSlots] = useState([]), [saveMs, setSaveMs] = useState(null);
  const [canContinue, setCanContinue] = useState(false), [ready, setReady] = useState(false);
  const fileInput = useRef(), dialog = useRef();
  const confirmDialog = useRef(), [question, setQuestion] = useState(null);
  const held = useRef(false), timer = useRef(null);
  const [reviewOpen,setReviewOpen]=useState(false);
  const measuredAt=useRef(performance.now());
  const visible=useRef(!document.hidden);
  function measure() {
    const now=performance.now(), elapsed=(now-measuredAt.current)/1000;
    measuredAt.current=now;
    if(current.current && visible.current) current.current.meta.playSec+=elapsed;
  }

  function stop() { held.current = false; clearTimeout(timer.current); }
  function ask(text) {
    stop();
    return new Promise(resolve => setQuestion({ text, resolve }));
  }
  function answer(value) {
    question?.resolve(value); setQuestion(null); confirmDialog.current.close();
  }
  useEffect(() => { if (question) confirmDialog.current.showModal(); }, [question]);
  function display(state) { current.current = state; measuredAt.current=performance.now(); setGame(state); }
  async function refresh() {
    const entries = await store.list();
    setSlots(entries); setCanContinue(entries.some(s => s.id.startsWith('auto')));
  }
  async function perform(action) {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setError('');
    try { measure(); await action(); return true; }
    catch (e) { stop(); setError(e.message || '操作に失敗しました'); return false; }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(state, id = 'auto') {
    const start = performance.now();
    await store.save(state, id);
    setSaveMs(performance.now() - start);
    await refresh();
  }
  useEffect(() => {
    refresh().catch(e => setError(`保存領域を開けません：${e.message}`)).finally(() => setReady(true));
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    const visibility = () => { measure(); visible.current=!document.hidden; if (document.hidden) {stop(); flushTime();} };
    async function flushTime() {
      if(current.current&&!lock.current) await perform(async()=>{await save(current.current);});
    }
    const playTimer=setInterval(flushTime,15000);
    window.addEventListener('blur', stop); document.addEventListener('visibilitychange', visibility);
    return () => { stop(); clearInterval(playTimer); window.removeEventListener('blur', stop); document.removeEventListener('visibilitychange', visibility); };
  }, []);

  async function startNew() {
    stop();
    if (canContinue && !await ask('自動セーブを新しいゲームで更新します。残したいゲームは先に手動保存か書き出しをしてください。始めますか？')) return;
    await perform(async () => {
      if(TRIAL)setMessage('動作確認用のデータを準備中…');
      const seed=crypto.getRandomValues(new Uint32Array(1))[0];
      const state = TRIAL?await makeDemo(TRIAL,seed,()=>new Promise(resolve=>setTimeout(resolve,0))):createSeason(newGame(seed));
      state.meta.createdAt = Date.now();
      await save(state); display(state); setPage('ホーム'); setMessage('新しいシーズンを始めました');
    });
  }
  async function resume(id) {
    stop();
    await perform(async () => {
      const result = id ? { state: await store.load(id), recovered: false } : await store.latest();
      // 手動枠を開いたあとも「続きから」はこの状態を指す。
      if (id) await save(result.state);
      display(result.state); setPage('ホーム'); dialog.current?.close();
      setMessage(result.recovered ? '最新の自動セーブを読めなかったため、もう一方から復旧しました' : '保存した日から再開しました');
    });
  }
  async function advance(force = false) {
    let continueHolding = false;
    const ok = await perform(async () => {
      const result = advanceDay(current.current, { force });
      if (!result.advanced) { setMessage(result.reason); stop(); return; }
      // 保存が成功してから日付を確定。失敗した日を飛ばさない。
      await save(result.state); display(result.state);
      if(seasonEnded(result.state))setReviewOpen(true);
      continueHolding = !result.stop;
      setMessage(result.stop ? '今日の予定があります。連続進行を停止しました' : '自動保存済み');
      if (result.stop) stop();
    });
    return ok && continueHolding;
  }
  async function repeat() {
    if (!held.current) return;
    const again = await advance();
    if (held.current && again) timer.current = setTimeout(repeat, 45);
  }
  const repeated = useRef(false);
  function beginHold(e) {
    if (e.button !== 0 || lock.current) return;
    repeated.current = false;
    held.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    timer.current = setTimeout(() => { repeated.current = true; repeat(); }, 350);
  }
  function endHold() {
    const tap = held.current && !repeated.current;
    stop();
    if (tap) advance();
  }
  async function download() {
    stop();
    await perform(async () => {
      const blob = await exportSave(current.current);
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = `${TRIAL?'動作確認_':''}高校サッカー監督_day${current.current.clock.day}.json.gz`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage('セーブを書き出しました');
    });
  }
  async function importFile(e) {
    stop();
    const file = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (!file) return;
    if (current.current && !await ask('読み込んだゲームに切り替えます。続けますか？')) return;
    await perform(async () => {
      const data = await readSaveFile(file);
      const state = await store.importData(data);
      display(state); await refresh(); setPage('ホーム'); dialog.current?.close(); setMessage('ファイルから再開しました');
    });
  }
  async function title() { stop(); await perform(async()=>{await save(current.current);display(null);setMessage('');setError('');}); }
  function saves() { stop(); refresh().catch(e => setError(e.message)); dialog.current.showModal(); }
  async function saveSetup(setup) {
    return perform(async () => { const state = saveBaseSetup(current.current, setup); await save(state); display(state); });
  }
  async function changeTraining(action) {
    stop(); return perform(async()=>{const state=action(current.current);await save(state);display(state);});
  }
  async function nextSeason() {
    stop();
    if(!await ask('今季の記録を残し、3年生の卒業・在校生の進級・新入生12人の入部を行って翌年度へ進みます。進めますか？'))return;
    await perform(async()=>{
      const next=startNextSeason(current.current);
      await save(next);display(next);setReviewOpen(false);setPage('ホーム');setMessage('卒業・入部を保存して翌年度を始めました');
    });
  }
  async function trialYearEnd(){
    if(TRIAL!=='recruiting')return;
    stop();
    if(!await ask('この確認用データの視察・声かけを残して年度末へ進めます。以降の試合結果は仮の計算です。通常のゲームは変わりません。進めますか？'))return;
    await perform(async()=>{
      setMessage('確認用データを年度末まで進めています…');
      const next=await finishDemoYear(current.current,()=>new Promise(resolve=>setTimeout(resolve,0)));
      await save(next);display(next);setReviewOpen(true);setPage('ホーム');setMessage('声かけを残して確認用データを年度末へ進めました');
    });
  }
  async function startMatch(session, setup) {
    stop();
    if (await saveSetup(setup)) setMatch({ session, record: null });
  }
  function replayMatch(record) {
    stop(); setMatch({ record, session: { id: record.id, input: replayInput(record), home: record.home,
      day: record.day, title: game.comps[record.comp].name, homeName: game.schools[game.ownSchool].name, awayName: game.schools[opponentId(game,record)].name } });
  }
  async function finishMatch(result) {
    if(lock.current)throw new Error('保存中です。少し待って再試行してください');
    lock.current=true;setBusy(true);
    try {
      measure();
      const state = match.session.official ? completeOfficial(current.current, match.session, result) : completeFriendly(current.current, match.session, result);
      await save(state); display(state); setMessage(match.session.official ? '公式戦の結果を保存し、大会へ反映しました' : '練習試合の結果を保存しました');
    }finally{lock.current=false;setBusy(false);}
  }
  async function closeMatch(saved) {
    if (!saved && !await ask('試合を中止します。途中の経過は保存されません。戻りますか？')) return;
    setMatch(null); setPage('試合');
  }
  const day = game?.clock.day;
  const season = game ? calendar(day).season : null;
  const next = game ? nextEventDay(game) : null;
  const upcoming = game ? nextOwnMatch(game) : null, today = game ? dueMatch(game) : null;
  const scaleLabel = game ? seasonCompetitions(game).length ? seasonCompetitions(game)[0].plan.profileLabel || '大会の動作確認版' : '練習試合版' : TEST_PROFILE.label;
  const reports=game ? growthReports(game) : [], unread=reports.filter(r=>!r.done).length;
  const pending=game?pendingReports(game)[0]:null, ended=game?seasonEnded(game):false;
  return html`
    <${PwaStatus} busy=${busy} playing=${!!match} onSave=${()=>perform(async()=>{if(current.current)await save(current.current);})}/>
    <input ref=${fileInput} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${importFile} />
    ${match ? html`<${MatchScreen} session=${match.session} record=${match.record} onFinish=${finishMatch} onClose=${closeMatch} />` : !game ? html`
      <main class="title-screen">
        <section><div class="eyebrow">HIGH SCHOOL FOOTBALL</div><h1>高校サッカー監督</h1><p>${TRIAL?'動作確認専用・通常のセーブとは別保存です。':'春から始まる、監督の一年。'}</p><p class="muted">神奈川 · 公立 · 弱小<br />${TRIAL?TRIAL==='recruiting'?'10月1日から視察・勧誘を試します。':'3月31日から年度更新を試します。':'2026年4月1日から'}</p><p class="muted">${TRIAL?'過去の試合結果は仮の試験データです。':`開発中：${TEST_PROFILE.label}です。最終的には実際の規模・構成へ近づけます。`}</p><div class="trial-links">${TRIAL?html`<a href="./game.html">通常のゲームへ戻る</a>`:html`<a href="./game.html?trial=recruiting">10月の勧誘をすぐ試す</a><a href="./game.html?trial=year-end">年度末をすぐ試す</a>`}</div></section>
        <section class="title-actions" aria-label="ゲーム開始">
          <button class="primary" disabled=${busy || !ready} onClick=${startNew}>${TRIAL?'試験データで始める':'新しく始める'}</button>
          <button disabled=${busy || !canContinue} onClick=${() => resume()}>続きから</button>
          <button disabled=${busy} onClick=${saves}>手動セーブから</button>
          <button disabled=${busy} onClick=${() => fileInput.current.click()}>ファイルを読み込む</button>
          <p role="status" class=${error ? 'error' : 'notice'}>${error || message || (!ready ? '保存データを確認中…' : '')}</p>
        </section>
      </main>` : html`
      <div class="shell">
        <header class="bar"><strong>${TRIAL?'確認用 · ':''}${season}年度 · ${dateLabel(day)}</strong><span>${upcoming ? `次戦：${dateLabel(upcoming.day).slice(5)}` : '次の試合：未定'}</span>${TRIAL?null:html`<span>資金：準備中</span>`}</header>
        <nav class="nav" aria-label="画面切り替え">${NAV.map((n, i) => html`<button class=${page === n ? 'active' : ''} aria-current=${page === n ? 'page' : null} onClick=${() => { stop(); setPage(n); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[i]} /></svg>${n}</button>`)}</nav>
        ${pending?html`<${ReportScreen} state=${game} report=${pending} busy=${busy} onAcknowledge=${id=>changeTraining(s=>acknowledgeReport(s,id))}/>`:ended&&reviewOpen?html`<${SeasonReviewScreen} state=${game} onClose=${()=>setReviewOpen(false)} onExport=${download} onNext=${nextSeason} busy=${busy}/>`:page==='勧誘'?html`<${RecruitingScreen} state=${game} busy=${busy} onChange=${changeTraining} onTrialEnd=${TRIAL==='recruiting'?trialYearEnd:null}/>`:page === '部'?html`<${ClubScreen} state=${game} onExport=${download} busy=${busy} onRecruit=${()=>setPage('勧誘')}/>`:page === '選手' ? html`<${PlayersScreen} state=${game} />` : page === '試合' ? html`<${MatchesHub} state=${game} busy=${busy} onBaseSave=${saveSetup} onStart=${startMatch} onReplay=${replayMatch} />` : page === '練習' ? html`<${TrainingScreen} state=${game} busy=${busy} onChange=${changeTraining} />` : html`<main class="main">
          ${page === 'ホーム' ? html`
            <section class="card inbox" aria-label="受信箱"><div class="inbox-head"><h2>受信箱</h2><span>すべて ${game.inbox.length}</span></div>
              <div class="empty"><strong>${today ? '今日の公式戦があります' : needsResponse(game) ? '要対応の通知があります' : unread ? `成長報告が${unread}件届いています` : '新しいお知らせはありません'}</strong><p>神奈川 · 公立 · 弱小</p><p>通算 ${day} 日</p><p>今日の練習：${menuLabel(menuForDay(game,day))}</p><button onClick=${() => setPage('試合')}>${today ? '今日の試合へ' : '日程・試合を見る'}</button><button onClick=${()=>setPage('練習')}>練習・成長報告を見る</button><button onClick=${()=>setPage('勧誘')}>視察・勧誘へ</button><p>${scaleLabel}。</p></div>
            </section>
          ` : html`<h2>${page}</h2><section class="card"><h3>準備中</h3><p>この画面は、これから追加します。</p></section>`}
        </main>
        ${pending||ended&&reviewOpen?null:html`<aside class="details"><section class="card"><h3>${today ? '今日の試合' : '次の試合'}</h3><p>${upcoming ? dateLabel(upcoming.day) : next === null ? 'まだ予定はありません' : dateLabel(next)}</p>${upcoming ? html`<p>${game.comps[upcoming.comp].name}</p><p>${game.schools[opponentId(game,upcoming)].name}</p><p class="muted">試験用日程・仮規定</p><button onClick=${() => setPage('試合')}>対戦・日程へ</button>` : html`<p class="muted">${ended?'今季は終了しました。':'年間日程の動作確認は新しく始めたゲームで。'}</p>`}</section>
          <p>プレイ時間：${playTimeLabel(game.meta.playSec)}</p>${ended?html`<button onClick=${()=>setReviewOpen(true)}>年度末の振り返り</button>`:null}
          <section class="card"><h3>今日の行動</h3><p>${actionUsed(game)?'使用済み':'未使用'} · 1日1枠</p><button onClick=${()=>setPage('勧誘')}>視察・声かけ</button></section>
          <p class="muted">「進行」で翌日へ。長押しで連続進行。<br />毎日、自動で保存します。</p>
          <div class="actions"><button disabled=${busy} onClick=${saves}>保存・読込</button><button disabled=${busy} onClick=${title}>タイトル</button></div>
          ${DEBUG ? html`<section class="debug"><h3>開発用</h3><p>状態：${new TextEncoder().encode(serialize(game)).length} bytes</p><p>直近の保存：${saveMs === null ? '未計測' : `${saveMs.toFixed(1)} ms`}</p>
            <button disabled=${busy} onClick=${() => setMessage(checkState(game).join('、') || '整合性チェック：問題なし')}>整合性チェック</button>
            <button disabled=${busy} onClick=${() => advance(true)}>強制進行</button>
            <button disabled=${busy} onClick=${download}>書き出し</button><button disabled=${busy} onClick=${() => fileInput.current.click()}>読み込み</button>
          </section>` : null}
        </aside>`}`}
        <footer class="footer"><div role="status" class=${`status ${error ? 'error' : ''}`}>${error || (busy ? '保存中…' : message)}</div>
          <button class="primary" disabled=${needsResponse(game)||ended} aria-label="1日進行（長押しで連続）"
            onPointerDown=${beginHold} onPointerUp=${endHold} onPointerCancel=${stop} onLostPointerCapture=${stop}
            onContextMenu=${e => e.preventDefault()} onClick=${e => { if (e.detail === 0) advance(); }}>進行 →</button>
        </footer>
      </div>`}
    <dialog ref=${dialog} onClose=${stop}>
      <div class="dialog-heading"><h2>保存・読み込み</h2><button onClick=${() => dialog.current.close()}>閉じる</button></div>
      ${game ? html`<p class="muted">保存量 ${new TextEncoder().encode(serialize(game)).length.toLocaleString()} bytes ／ 直近の保存 ${saveMs === null ? '未計測' : `${saveMs.toFixed(1)} ms`}</p>` : null}
      ${[1, 2, 3].map(n => {
        const id = `manual${n}`, slot = slots.find(s => s.id === id);
        return html`<section class="slot"><strong>手動 ${n}</strong><p>${slot ? dateLabel(slot.day) : '空の保存枠'}</p><div class="actions">
          <button disabled=${busy || !game} onClick=${async () => { if (!slot || await ask(`手動${n}を上書きしますか？`)) perform(async () => { await save(current.current, id); setMessage(`手動${n}に保存しました`); }); }}>保存</button>
          <button disabled=${busy || !slot} onClick=${async () => { if (!game || await ask('この手動セーブから再開しますか？')) resume(id); }}>読み込む</button>
        </div></section>`;
      })}
      <div class="actions"><button disabled=${busy || !game} onClick=${download}>ファイルへ書き出す</button><button disabled=${busy} onClick=${() => fileInput.current.click()}>ファイルを読み込む</button></div>
      <p role="status" class=${error ? 'error' : 'notice'}>${error || message}</p>
    </dialog>
    <dialog ref=${confirmDialog} aria-label="操作の確認" onCancel=${e => { e.preventDefault(); answer(false); }}>
      <h2>操作の確認</h2><p>${question?.text}</p><div class="actions"><button onClick=${() => answer(false)}>キャンセル</button><button class="primary" onClick=${() => answer(true)}>続ける</button></div>
    </dialog>`;
}
const root = document.getElementById('app');
root.replaceChildren();
render(html`<${App} />`, root);

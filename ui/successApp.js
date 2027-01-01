import {useMusicScene} from './sound.js';
import {screenScene} from './bgmScenes.js';
import {successCrowd} from './matchLevel.js';
// サクセスモードの画面の土台: 状態・別セーブ・画面の切り替え。高校モードの保存には触らない。
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { ntWeek } from '../sim/success/nt.js';
import { NT } from '../sim/success/consts.js';
import { newSuccess, joinClub, advanceWeek, setTraining, cupFixture, prepareMatch, prepareSubMatch, runMatch, advanceYear, beginOffers, startCamp, talkOffer, answerTalk, arcOffer, answerArc, acceptTransfer, declineTransfers, setCampFocus, startStyleWeek, prepareCampMatch, advanceCamp } from '../sim/success/state.js';
import { createSuccessStore, SUCCESS_SLOTS, DB_NAME, DEBUG_DB_NAME } from '../sim/success/store.js';
import { isDebugNt, debugSetAbility, debugToWindow, debugToOffseason, debugForceWindow, debugForceCup } from '../sim/success/debugNt.js';
import { DebugNt } from './successDebug.js';
import { DiagInfo } from './diag.js';
import { UpdateBanner } from './pwa.js';
import { exportSuccess, exportName, readSuccessFile, summarize } from '../sim/success/file.js';
import { standings } from '../sim/success/league.js';
import { matchChances } from '../sim/matchReview.js';
import { Title, Create, Offers } from './successTitle.js';
import { Week } from './successWeek.js';
import { Talk } from './successTalk.js';
import { SuccessArc, sxArcView, sxArcResultView, sxArcCut } from './successArc.js';
import { PreMatch, MatchView } from './successMatch.js';
import { successVs } from './vsClub.js';
import { Report, Summary } from './successReport.js';
import { Offseason, Career } from './successYear.js';
import { NtCupPre } from './successNtCup.js';
import { prepareNtCupMatch, ntCupPlay, ntCupSkip } from '../sim/success/ntCup.js';
import { Camp, CampReport } from './successCamp.js';
import { weekFeel } from './successFeel.js';
import { where } from './successText.js';

// 更新の案内を出す画面。試合の画面と、試合の途中の結果をまだ保存していない画面（カップ戦のあと・サブ組・代表の2戦目以降）では出さない
const UPDATE_SCREENS = ['boot', 'title', 'create', 'offers', 'week', 'camp', 'offseason', 'summary', 'career', 'report'];

// テスト用（?debug=nt）は別の保存枠。通常のセーブは読むだけ（複製のとき）
import { TOP_URL, entryOf, dropEntry, autoSave, ConfirmReplace, askNew, askLoad } from './topEntry.js';
import { HeadRow, GearMenu } from './bars.js';

const DEBUG = isDebugNt(globalThis.location?.search ?? '');
const store = createSuccessStore(globalThis.indexedDB, DEBUG ? DEBUG_DB_NAME : DB_NAME);
// 高校の報告などからの入口（success.html?alumni=1）。卒業生を選ぶ画面から始める
const ALUMNI = new URLSearchParams(globalThis.location?.search ?? '').get('alumni') === '1';
// トップ画面からの入口（?go=new|continue|load）
const GO = entryOf(globalThis.location?.search ?? '');
// 指定が無いときはトップ画面へ。テスト用（?debug=nt）だけ、この画面のタイトルを使う
const FIRST = ALUMNI ? 'alumni' : DEBUG ? 'title' : GO === 'new' ? 'create' : 'boot';
const SLOT_NAMES = { auto0: '自動A', auto1: '自動B', manual1: '手動1', manual2: '手動2', manual3: '手動3' };

function Saves({ state, onLoad, onClose, onChanged }) {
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
  // 使えない旧版のセーブの削除。本人が2回押したときだけ消す（確認つき）
  async function remove(id) {
    if (confirm !== `del:${id}`) { setConfirm(`del:${id}`); return; }
    try { await store.remove(id); setNotice(`${SLOT_NAMES[id]}を削除しました`); setConfirm(''); refresh(); onChanged?.(); }
    catch (e) { setNotice(e.message); }
  }
  async function load(id) {
    setConfirm('');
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
    ${incoming ? html`<div class="sx-incoming"><p><strong>ファイルの内容</strong>：${info.name} ・ ${info.club ?? '入団前'} ・ ${where(info)}</p>
      <button onClick=${accept}>この内容で続ける</button><button onClick=${() => setIncoming(null)}>やめる</button></div>` : null}
    <p role="status" class="inline-notice">${notice}</p>
    ${list === null ? html`<p>読み込み中…</p>` : rows.map(([id, s]) => html`<div class="sx-slot" key=${id}><strong>${SLOT_NAMES[id]}</strong>
      <span>${s?.unusable ? html`<b class="sx-warn">使えません（${s.newer ? '新しい版・アプリを更新してください' : `版${s.schema}`}）</b> ・ ${s.name} ・ ${new Date(s.savedAt).toLocaleString('ja-JP')}` :
        s ? `${s.name} ・ ${s.club ?? '入団前'} ・ ${where(s)} ・ ${new Date(s.savedAt).toLocaleString('ja-JP')}` : '空き'}</span>
      ${state && SUCCESS_SLOTS.includes(id) ? html`<button disabled=${s?.unusable} onClick=${() => save(id, s)}>${confirm === `save:${id}` ? '上書きする' : '保存'}</button>` : null}
      ${s?.unusable && !s.newer ? html`<button onClick=${() => remove(id)}>${confirm === `del:${id}` ? '削除する（元に戻せません）' : '削除'}</button>` : null}
      <button disabled=${!s || s.unusable} onClick=${() => load(id)}>読み込む</button></div>`)}
    <${DiagInfo}/>
</section></div>`;
}

function App() {
  const [state, setState] = useState(null), [screen, setScreen] = useState(FIRST), [latest, setLatest] = useState(undefined);
  const [saves, setSaves] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [legacy, setLegacy] = useState([]), [blocked, setBlocked] = useState(false);
  const [arcOut, setArcOut] = useState(null); // 続きものに応じた直後の結果（sxArcResultView）。閉じるまで表示する
  const [arcNote, setArcNote] = useState(''); // 応じずに途切れた続きもの（1行）
  const [talkOut, setTalkOut] = useState(null); // 面談に答えた直後の結果（{ offer, result }）。閉じるまで表示する
  const [campOut, setCampOut] = useState(null), [prepared, setPrepared] = useState(null), [mode, setMode] = useState('watch'), [report, setReport] = useState(null), [main, setMain] = useState(null), [cup, setCup] = useState(null), [weekInstr, setWeekInstr] = useState(undefined), [ntRes, setNtRes] = useState([]); // ntRes: 代表の窓の週に済ませた代表の試合の結果（順に）。 // main: サブ組の試合の前に済ませた本戦。cup: 本戦の前に済ませたカップ戦（週の3日目）戦（週の更新はサブ組の試合のあと）
  const [asking, setAsking] = useState(null); // 自動保存を上書きする前の確認
  const current = useRef(null), saving = useRef(Promise.resolve());
  const seasonLevels = useRef([]); // 総括に出す、今回のプレイ中のレベルアップ。保存しない
  const [AlumniPick, setAlumniPick] = useState(null); // 高校側のコードは、この画面を開くときだけ読み込む
  useEffect(() => {
    if (screen !== 'alumni' || AlumniPick) return;
    import('./successAlumni.js').then((m) => setAlumniPick(() => m.AlumniPick)).catch((e) => { setScreen(DEBUG ? 'title' : 'boot'); setError(`読み込みに失敗しました：${e.message}`); });
  }, [screen]);
  const refreshLegacy = () => store.list().then((l) => setLegacy(l.filter((e) => e.unusable))).catch(() => setLegacy([]));
  useEffect(() => { refreshLegacy(); store.latest().then(setLatest).catch((e) => { setLatest(null); if (!e.message.includes('ありません') && e.schema === undefined) setError(e.message); }); }, []);
  // 状態を差し替えて自動保存する。保存に失敗しても続けられる（画面に出す）
  async function commit(next) {
    setArcNote(sxArcCut(current.current, next) ?? ''); // 続きものが途切れたら1行で知らせる（B79-A5b）
    current.current = next; setState(next); setError('');
    try { saving.current = store.save(next); await saving.current; setNotice('自動保存しました'); setBlocked(false); }
    catch (e) { setNotice(''); setBlocked(e.code === 'blocked'); setError(`自動保存に失敗しました：${e.message}`); }
  }
  // 旧版のセーブを消したあと: 保存枠のふさがりがとけたら、いまの状態をそのまま自動保存する
  async function changed() {
    refreshLegacy();
    if (blocked && current.current) await commit(current.current);
  }
  const home = (s) => (s.phase === 'offer' ? 'offers' : s.phase === 'seasonEnd' ? 'summary' : s.phase === 'offseason' ? 'offseason' : s.phase === 'camp' ? 'camp' : s.phase === 'retired' ? 'career' : 'week');
  const guard = (fn) => (...args) => { try { return fn(...args); } catch (e) { setError(e.message); } };
  const resume = (s) => { current.current = s; seasonLevels.current = []; setNtRes([]); setTalkOut(null); setArcOut(null); setArcNote(''); setState(s); setPrepared(null); setMain(null); setReport(null); setScreen(home(s)); };
  // タイトルへ = トップ画面へ（保存の書き込みが終わってから移る）
  const leave = () => {
    if (!DEBUG) { saving.current.catch(() => {}).then(() => { location.href = TOP_URL; }); return; }
    setScreen('title'); setPrepared(null); store.latest().then(setLatest).catch(() => setLatest(null));
  };
  useEffect(() => {
    dropEntry();
    if (DEBUG || ALUMNI) return;
    if (!GO) location.replace(TOP_URL);
    else if (GO === 'load') setSaves(true);
    else if (GO === 'continue') store.latest().then(({ state: s, recovered }) => { resume(s); if (recovered) setNotice('1つ前の自動保存から再開しました'); }).catch((e) => setError(e.message));
  }, []);
  // 新しいキャリアは自動保存を上書きするので、先に確かめる
  const confirmNew = async (go) => { if (await autoSave(store)) setAsking(askNew(go)); else go(); };
  // 読み込みも同じ。やめると読み込みの一覧に戻る
  const label = (s) => (s.unknown ? '確認できません' : `${s.name} ・ ${s.club ?? '入団前'} ・ ${where(s)}`);
  const load = async (s) => {
    const go = async () => { setSaves(false); resume(s); await commit(s); }, now = await autoSave(store);
    if (now) setAsking(askLoad(label(now), label(summarize(s)), go)); else await go();
  };
  const start = guard((options) => {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const s = newSuccess(seed, options);
    confirmNew(() => { seasonLevels.current = []; setScreen('offers'); commit(s); });
  });
  const startAlumnus = guard((s) => confirmNew(() => { seasonLevels.current = []; setNtRes([]); setTalkOut(null); setScreen(home(s)); commit(s); }));
  const join = guard((id) => { const s = joinClub(state, id); setScreen('camp'); commit(s); });
  // 年度更新（シーズン総括のあと）→ オフ（または引退）。オフを読み終えたら開幕、解雇なら入団オファー
  const year = guard(() => { const s = advanceYear(current.current); seasonLevels.current = []; setScreen(home(s)); commit(s); });
  const ntCupGo = guard((base = state) => { setPrepared(prepareNtCupMatch(base)); setScreen('ntcPre'); });
  const ntCupRest = guard(() => commit(ntCupSkip(state)));
  const next = guard(() => { const s = state.report.dismissed ? beginOffers(state) : startCamp(state); setScreen(home(s)); commit(s); });
  // 面談（節の合間）。選んだ結果を見せてから、つづける。見送り（later）は結果を出さずにそのまま進む
  const talk = guard((choice) => {
    const offer = talkOffer(current.current), { state: s, result } = answerTalk(current.current, choice);
    if (choice !== 'later') setTalkOut({ offer, result });
    commit(s);
  });
  // 続きもの（B79-A5b。面談のあと）。結果を見せてから、つづける。「あとで」は終わったときだけ結果を出す
  const arc = guard((choice) => {
    const offer = arcOffer(current.current), { state: s, result } = answerArc(current.current, choice);
    if (choice !== 'later' || result.ended) setArcOut(sxArcResultView(current.current, offer, choice, result));
    commit(s); setArcNote(''); // 結果の画面で知らせるので、1行の知らせは出さない
  });
  // 移籍オファーへの答え（null = 残留）
  const answer = guard((id) => commit(id ? acceptTransfer(state, id) : declineTransfers(state)));
  // キャンプ: 重点を決める → 1週ずつ練習（場面と強度）→ 最後の週のあと、飛躍の抽選と開幕
  const focus = guard((f) => commit(setCampFocus(state, f)));
  // 週を終える。最終週は練習試合（組めるとき）を見てから。style を渡すと、今週はスタイル調整（練習なし）
  const campDone = (before, result) => {
    const out = advanceCamp(before, result);
    const number = before.camp.week + 1;
    seasonLevels.current.push(...out.week.leveled.map((entry) => ({ ...entry, when: `キャンプ第${number}週` })));
    setCampOut({ ...out, number, feel: weekFeel(before.hero, out.state.hero, out.week.gains, out.state.clock.day, before.seed, before.plan?.scene) }); setScreen('campReport'); setPrepared(null); commit(out.state);
  };
  const campWeek = guard((plan, style) => {
    const s = style ? startStyleWeek(state, style) : setTraining(state, plan), p = prepareCampMatch(s);
    if (p) { setPrepared(p); setScreen('campPre'); commit(s); return; }
    campDone(s);
  });
  const toPre = guard((plan, instrChoice, base = state) => {
    const s = setTraining(base, plan), options = instrChoice === undefined ? {} : { instr: instrChoice };
    setMain(null); setCup(null); setNtRes([]); setWeekInstr(instrChoice);
    // 代表の窓の週（招集済み）は、週の3日目と5日目の代表の親善試合 → クラブの試合は簡易の結果（怪我で辞退の週は通常の流れ）
    if (ntWeek(s)) { try { setPrepared(prepareMatch(s, { ...options, nt: true, game: 0 })); setScreen('ntPre'); commit(s); return; } catch { /* 辞退の週 */ } }
    // カップ戦の週は、週の3日目のカップ戦 → 5日目の本戦の順
    if (cupFixture(s)) { setPrepared(prepareMatch(s, { ...options, cup: true })); setScreen('cupPre'); commit(s); return; }
    setPrepared(prepareMatch(s, options)); setScreen('pre'); commit(s);
  });
  const instr = guard((value) => setPrepared(prepared.ntCup ? prepareNtCupMatch(current.current, { instr: value }) : prepared.ntGame !== undefined ? prepareMatch(current.current, { instr: value, nt: true, game: prepared.ntGame }) : prepared.camp ? prepareCampMatch(current.current, { instr: value }) : prepared.cup ? prepareMatch(current.current, { instr: value, cup: true }) : prepared.sub ? prepareSubMatch(current.current, main.prepared, main.result, { instr: value, cupMin: cup?.result.hero.min ?? 0 }) : prepareMatch(current.current, { instr: value })));
  // メンバー外・欠場の週は簡易モデル（エンジンを回さない）なので、その場で結果を出す
  const play = guard((m) => {
    if (prepared.simple) { finish(runMatch(prepared)); return; }
    setMode(m); setScreen('match');
  });
  // 週を終える: 本戦（とサブ組の試合）の結果を反映して週を進める
  const complete = (mainResult, mainPrepared, subResult, ntResults) => {
    const before = current.current, out = advanceWeek(before, mainResult, subResult, cup?.result, ntResults);
    // 決定機は試合の記録から数える（保存はしない。簡易モデルの週は記録なし）
    const chances = mainResult.simple ? null : matchChances(mainResult.replay?.events, mainResult.replay?.engine)?.line ?? null;
    seasonLevels.current.push(...(out.report.leveled ?? []).map((entry) => ({ ...entry, when: `第${before.round + 1}節` })));
    setReport({ ...out.report, feel: weekFeel(before.hero, out.state.hero, out.report.gains, out.state.clock.day, before.seed, before.plan?.scene), round: before.round, own: out.own, hero: mainResult.hero, opponent: mainPrepared.opponent, simple: !!mainResult.simple, sub: out.sub, chances, cup: out.cup && { ...out.cup, opponent: cup.prepared.opponent } });
    setScreen('report'); setPrepared(null); setMain(null); setCup(null); commit(out.state);
  };
  // 試合が終わったとき。本戦のあと、出場30分未満ならサブ組の試合へ（週の更新はそのあと）
  const finish = guard((result) => {
    if (prepared.camp) { campDone(current.current, result); return; }
    if (prepared.ntCup) { const next = ntCupPlay(current.current, result); commit(next); setPrepared(null); setScreen('offseason'); return; } // 代表の大会の試合のあと、オフの画面へ（次の試合はそこから）
    if (prepared.ntGame !== undefined) { // 代表の試合のあと、次の試合へ。全部済んだら、クラブの簡易の結果と合わせて週を進める
      const done = [...ntRes, result];
      if (done.length < NT.games) { setNtRes(done); setPrepared(prepareMatch(current.current, { nt: true, game: done.length, ...(weekInstr === undefined ? {} : { instr: weekInstr }) })); setScreen('ntPre'); return; }
      const club = prepareMatch(current.current); setNtRes([]); complete(runMatch(club), club, undefined, done); return;
    }
    if (prepared.cup) { // カップ戦のあと、同じ週の本戦へ
      setCup({ prepared, result }); setPrepared(prepareMatch(current.current, weekInstr === undefined ? {} : { instr: weekInstr })); setScreen('pre'); return;
    }
    if (prepared.sub) { complete(main.result, main.prepared, result); return; }
    const sub = prepareSubMatch(current.current, prepared, result, { cupMin: cup?.result.hero.min ?? 0 });
    if (sub) { setMain({ prepared, result }); setPrepared(sub); setScreen('subPre'); return; }
    complete(result, prepared);
  });
  // 代表の試合は観戦せず、簡易の結果（N-1 の結果）で進める
  const ntSimple = guard(() => { const club = prepareMatch(current.current); setNtRes([]); complete(runMatch(club), club); });
  const lastReport = guard(() => {
    const m = state.matches.at(-1), own = state.league.clubs.findIndex((c) => c.name === state.club.name);
    // 保存されているのは直近の1試合の記録（lastMatch）だけ。それ以前の週は決定機を出さない
    const last = state.lastMatch, chances = !m.simple && last?.season === m.season && last.round === m.round ? matchChances(last.events, last.engine)?.line ?? null : null;
    setReport({ ...m.report, round: m.round, own: { home: m.home, away: m.away, isHome: m.home === own, score: m.score }, hero: m.hero, chances,
      opponent: state.league.clubs[m.home === own ? m.away : m.home].name, simple: !!m.simple, sub: state.subMatches.find((x) => x.round === m.round) ?? null });
    setScreen('report');
  });
  // テスト用パネルの操作（?debug=nt のときだけ）
  const debugGo = (fn) => guard(() => { const s = fn(current.current); resume(s); commit(s); })();
  const debug = DEBUG ? {
    onCopy: () => createSuccessStore().latest().then(({ state: s }) => { resume(s); return commit(s); }).catch((e) => setError(`複製できません：${e.message}`)),
    onAbility: (team) => guard(() => commit(debugSetAbility(current.current, team)))(),
    onWindow: () => debugGo(debugToWindow),
    onOffseason: () => debugGo(debugToOffseason),
    onForceWindow: guard((team) => { const out = debugForceWindow(current.current, team); resume(out.state); toPre(out.plan, undefined, out.state); }),
    onForceCup: guard((id) => { const s = debugForceCup(current.current, id); resume(s); commit(s); ntCupGo(s); }),
  } : null;
  useMusicScene(screenScene('success',screen));
  const rank = state?.league ? standings(state.league, state.seed).find((t) => t.name === state.club.name).rank : null;

  return html`<main class=${`sx screen-${screen}`}>
    ${!['match', 'title', 'alumni', 'boot'].includes(screen) && state ? html`<${HeadRow} slot=${true} right=${html`<small class="bar-state" role="status">${notice}</small><${GearMenu}><button type="button" onClick=${() => setSaves(true)}>セーブ</button><button type="button" onClick=${leave}>タイトル</button></${GearMenu}>`}><strong>${state.hero.name.join(' ')}</strong>
      <span>${!state.club ? '入団先を選ぶ' : ['season', 'seasonEnd'].includes(state.phase) ? `${state.club.name} ・ ${state.season}季 ${state.round}/38節終了 ・ ${state.round ? `${rank}位` : '開幕前'}` : `${state.club.name} ・ ${where(state)}`}</span></${HeadRow}>` : null}
    ${error ? html`<p class="sx-error" role="alert">${error} ${blocked ? html`<button onClick=${() => setSaves(true)}>旧版のセーブを削除する</button>` : null}<button onClick=${() => setError('')}>閉じる</button></p>` : null}
    ${screen === 'boot' ? html`<div class="sx-body">${error ? html`<button onClick=${leave}>タイトル</button>` : html`<p class="loading">読み込み中…</p>`}</div>` :
      screen === 'title' ? html`<${Title} latest=${latest} legacy=${legacy} onContinue=${() => resume(latest.state)} onNew=${() => setScreen('create')} onSaves=${() => setSaves(true)}/>` :
      screen === 'create' ? html`<${Create} hasSave=${!!latest} onStart=${start} onBack=${leave} onAlumni=${() => setScreen('alumni')}/>` :
      screen === 'alumni' ? (AlumniPick ? html`<${AlumniPick} hasSave=${!!latest} onStart=${startAlumnus} onBack=${() => setScreen('create')}/>` : html`<p class="loading">読み込み中…</p>`) :
      screen === 'offers' ? html`<${Offers} state=${state} onJoin=${join}/>` :
      screen === 'week' && talkOut ? html`<${Talk} out=${talkOut} onClose=${() => setTalkOut(null)}/>` :
      screen === 'week' && talkOffer(state) ? html`<${Talk} offer=${talkOffer(state)} onChoose=${talk}/>` :
      screen === 'week' && arcOut ? html`<${SuccessArc} out=${arcOut} onClose=${() => setArcOut(null)}/>` :
      screen === 'week' && sxArcView(state, arcOffer(state)) ? html`<${SuccessArc} view=${sxArcView(state, arcOffer(state))} onChoose=${arc}/>` :
      screen === 'week' ? html`${arcNote ? html`<p class="sx-arc-note" role="status">${arcNote}</p>` : null}<${Week} state=${state} onNext=${toPre} onReport=${state.matches.at(-1)?.report ? lastReport : null}/>` :
      screen === 'pre' ? html`<${PreMatch} state=${state} prepared=${prepared} cup=${cup} onInstr=${instr} onPlay=${play} onBack=${cup ? null : () => setScreen('week')}/>` :
      screen === 'ntPre' ? html`<${PreMatch} state=${state} prepared=${prepared} onInstr=${instr} onPlay=${play} onBack=${ntRes.length ? null : () => setScreen('week')} onSimple=${ntSimple}/>` :
      screen === 'cupPre' ? html`<${PreMatch} state=${state} prepared=${prepared} onInstr=${instr} onPlay=${play} onBack=${() => setScreen('week')}/>` :
      screen === 'subPre' ? html`<${PreMatch} state=${state} prepared=${prepared} main=${main} onInstr=${instr} onPlay=${play}/>` :
      screen === 'match' ? html`<${MatchView} prepared=${prepared} crowd=${successCrowd(state, prepared)} mode=${mode} intro=${mode === 'skip' ? null : successVs(state, prepared)} onFinish=${finish} onBack=${() => setScreen(prepared.ntCup ? 'ntcPre' : prepared.camp ? 'campPre' : prepared.ntGame !== undefined ? 'ntPre' : prepared.cup ? 'cupPre' : prepared.sub ? 'subPre' : 'pre')}/>` :
      screen === 'report' ? html`<${Report} state=${state} report=${report} onNext=${() => setScreen(home(state))}/>` :
      screen === 'camp' ? html`<${Camp} state=${state} onFocus=${focus} onWeek=${campWeek}/>` :
      screen === 'ntcPre' ? html`<${NtCupPre} prepared=${prepared} onInstr=${instr} onPlay=${play} onBack=${() => setScreen('offseason')}/>` :
      screen === 'campPre' ? html`<${PreMatch} state=${state} prepared=${prepared} onInstr=${instr} onPlay=${play} onBack=${() => setScreen('camp')}/>` :
      screen === 'campReport' ? html`<${CampReport} state=${state} out=${campOut} onNext=${() => setScreen(home(state))}/>` :
      screen === 'offseason' ? html`<${Offseason} state=${state} onNext=${next} onAnswer=${answer} onNtCup=${() => ntCupGo()} onNtSkip=${ntCupRest}/>` :
      screen === 'career' ? html`<${Career} state=${state} onTitle=${leave}/>` :
      html`<${Summary} state=${state} leveled=${seasonLevels.current} onYear=${year}/>`}
    ${UPDATE_SCREENS.includes(screen) ? html`<${UpdateBanner} onSave=${() => saving.current.then(() => true)} reload=${() => { if (current.current && !DEBUG) location.href = './success.html?go=continue'; else location.reload(); }}/>` : null}
    ${debug && ['title', 'week', 'camp', 'offseason', 'summary'].includes(screen) ? html`<${DebugNt} state=${screen === 'title' ? null : state} ...${debug}/>` : null}
    ${saves ? html`<${Saves} state=${['title', 'boot'].includes(screen) ? null : state} onChanged=${changed} onClose=${() => { setSaves(false); if (screen === 'boot') leave(); }} onLoad=${load}/>` : null}
    ${asking ? html`<${ConfirmReplace} asking=${asking} onNo=${() => setAsking(null)} onYes=${() => { setAsking(null); asking.go(); }}/>` : null}
  </main>`;
}
render(html`<${App}/>`, (() => { const root = document.getElementById('app'); root.replaceChildren(); return root; })());

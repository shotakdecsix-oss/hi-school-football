import {useMusicScene} from './sound.js';
import {hsScene} from './bgmScenes.js';
import {hsCrowd} from './matchLevel.js';
import { TitleModes, ModeActions } from './titleModes.js';
import { ModeNav, HeadRow } from './bars.js';
import {continuable,latestSchoolSlot} from './topEntry.js';
import {SchedulePanel} from './schedule.js';
import {emblemOf} from '../data/emblem.js';
import {Emblem,EmblemContext} from './emblem.js';
import {LineIcon} from './lineIcon.js';
import {competitionTitle} from './competitionTitle.js';
import {nextOfficial,shortComp,schoolDisplayName} from '../sim/coach.js';
import {DEPLOY_TIME} from './deployInfo.js';
import {todayBreakthrough,acknowledgeBreakthrough} from '../sim/growthTracking.js';
import {BreakthroughPopup} from './breakthroughPopup.js';
import {CampOpenPopup} from './campPopup.js';
import {CompEndPopup} from './compEndPopup.js';
import {ProNewsPopup} from './alumni.js';
import {proNews} from '../sim/careers.js';
import {TalkPopup} from './talk.js';
import {BigEventDialog} from './bigEvent.js';
import {AlumniVisitDialog} from './alumniVisit.js';
import {respondToVisit,visitView} from '../sim/alumniVisit.js';
import {respondToBigEvent,bigEventOpen} from '../sim/bigEvent.js';
import {respondToTalk,joinPeek} from '../sim/clubTalk.js';
import {resultView,introLine,talkNoticeOpen} from '../sim/talkView.js';
import {isPopupNotice} from '../sim/interrupts.js';
import {ArcPopup} from './arc.js';
import {respondToArc} from '../sim/arcClub.js';
import {arcScene,arcResultView} from '../sim/arcView.js';
import {ARC} from '../sim/arc.js';
import {SuccessionPopup} from './succession.js';
import {successionPending,inheritAceNumber} from '../sim/succession.js';
import {setCaptain} from '../sim/captain.js';
import {Intro} from './intro.js';
import {beginGuide,guideVisit,GuideSetting} from './guide.js';
import {chooseGoal} from '../sim/coach.js';
import {Dashboard} from './dashboard.js';
import {HomeBarInfo} from './homeBarInfo.js';
import {TacticsScreen,UnsavedMark,lineupChanged} from './tactics.js';
import {TrainingAnimation} from './trainingPicture.js';
import { html, render, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { needsResponse } from '../sim/advance.js';
import { createSession, addPlayTime, newSeasonState, prepareStart, prepareOpen, openState, changeState, finishMatchState, nextSeasonState, setupState, stepDay, dayAnimation } from '../sim/session.js';
import { calendar, dateLabel, dayFromDate } from '../sim/clock.js';
import { checkState } from '../sim/check.js';
import { createStore, GAME_SLOTS, slotLabel } from '../sim/store.js';
import {GameSlots,PLAYABLE_PREFS} from './startGame.js';
import { exportSave, exportBundle, readSaveFile, statesOf } from '../sim/save.js';
import {playerTypeReference,squadRatings} from '../sim/playerPresentation.js';
import {ownPlayers} from '../sim/players.js';
import {tacticKey} from '../sim/cohesion.js';
import { PlayersScreen } from './players.js';
import { matchGrades } from '../sim/schoolGrade.js';
import { MatchesHub, MatchScreen, MatchSummary } from './matches.js';
import {prepareWorldMatch} from '../sim/worldMatch.js';
import {WORLD_MATCHES} from '../data/worldmatches.js';
import { resultInfo } from './resultOverlay.js';
import {tacticSlotId, replayInput, officialPlayerStats, deleteTacticPreset, selectionSize, saveTacticSlot } from '../sim/friendly.js';
import { dueMatch, opponentId } from '../sim/competitions.js';
import { TrainingScreen } from './training.js';
import {pendingReports,acknowledgeReport,seasonEnded} from '../sim/seasonReview.js';
import {ReportScreen,SeasonReviewScreen,playTimeLabel} from './seasonReview.js';
import {GraduationCeremony} from './ceremonies.js';
import {PwaStatus,UpdateBanner} from './pwa.js';
import {PlayerTypeContext} from './playerLabel.js';
import {schoolKit,matchKits} from '../data/kits.js';
import {applyTheme} from './theme.js';
import {AppearanceSettings} from './appearance.js';
import {applyAppearance,readAppearance,validMode,validCustom,DEFAULT_CUSTOM,normalizeCustom} from './themeCore.js';
import {usePreference} from './preferences.js';
import {SoundSettings,AudioDiag} from './matchControls.js';
import {RESULT_ANIM_KEY} from './resultOverlay.js';
import {LATE_SUGGEST_KEY} from './lateGame.js';
import {ClubScreen} from './club.js';
import {ActionsScreen} from './actions.js';
import {DiagInfo} from './diag.js';
import {bootCommon} from './bootCommon.js';
bootCommon();
import {RecruitingScreen} from './recruiting.js';
import {devSeek as runDevSeek} from './devAuto.js';
import {MatchClient} from './matchClient.js';
import {AUTO_SUB_DEFAULT,AUTO_SUB_LIMITS} from '../sim/fatigueSuggest.js';
import {makeDemo,finishDemoYear} from '../sim/demo.js';

const trialValue=new URLSearchParams(location.search).get('trial');
const TRIAL=['recruiting','year-end','finance'].includes(trialValue)?trialValue:null;
const store = TRIAL?createStore({open:(_name,version)=>indexedDB.open(`hsf-trial-${TRIAL}`,version)}):createStore();
const flow = createSession(store);
const DEBUG = new URLSearchParams(location.search).get('debug') === '1';
const DEV_CALENDAR = new URLSearchParams(location.search).get('dev') === '1';
const dateInputValue = day => {const {year,month,date}=calendar(day);return `${year}-${String(month).padStart(2,'0')}-${String(date).padStart(2,'0')}`;};
// B79-A4: 続きものの確認用（?debug=1&arc=1 のときだけスイッチを入れる。本番の既定は off のまま）
if (DEBUG && new URLSearchParams(location.search).get('arc') === '1') ARC.enabled = true;
const NAV = ['ホーム', '選手', '戦術', '試合', '大会', '練習', '行動', '部'];
const ICONS = ['M3 10 12 3l9 7 M5 9v12h14V9 M10 21v-6h4v6', 'M5 21c0-8 14-8 14 0 M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M4 4h16v16H4z M4 12h16 M12 4v16', 'M3 5h18v14H3z M12 5v14 M9 12h6', 'M5 3h14v8l-7 5-7-5z M12 16v5 M8 21h8','M12 3 5 20h14z M8 13h8','M4 4h16v16H4z M8 12l3 3 5-6', 'M12 3 4 6v6c0 4 4 8 8 9 4-1 8-5 8-9V6z'];

function App() {
  const [actionPlayer,setActionPlayer]=useState(null);
  const [landscape,setLandscape]=useState(()=>!!globalThis.matchMedia?.('(orientation: landscape) and (min-width: 760px)').matches);
  useEffect(()=>{const q=globalThis.matchMedia?.('(orientation: landscape) and (min-width: 760px)');if(!q)return;const on=()=>setLandscape(q.matches);q.addEventListener?.('change',on);return()=>q.removeEventListener?.('change',on);},[]);
  const [game, setGame] = useState(null), current = useRef(null);
  const [match, setMatch] = useState(null),[matchEntry,setMatchEntry]=useState(0);
  const [summaryId,setSummaryId]=useState(null),[nextTacticTab,setNextTacticTab]=useState('スタメン');
  const [page, setPage] = useState('ホーム'), [message, setMessage] = useState(''), [error, setError] = useState('');
  useEffect(()=>{if(page!=='戦術')setNextTacticTab('スタメン');},[page]);
  useEffect(()=>{if(current.current&&!TRIAL)guideVisit(current.current,page);},[page]); // 案内役の初回の3歩
  const [busy, setBusy] = useState(false), lock = useRef(false);
  const [slots, setSlots] = useState(null), [saveMs, setSaveMs] = useState(null);
  const [saveMode,setSaveMode]=useState('load'),[saveDialogVersion,setSaveDialogVersion]=useState(0);
  const [rawFile, setRawFile] = useState(null);
  const importedFile=useRef(null);
  const fileInput = useRef(), dialog = useRef(), worldPicker = useRef();
  const confirmDialog = useRef(), [question, setQuestion] = useState(null);
  const [tacticDraft,setTacticDraft]=useState(null),[draftEpoch,setDraftEpoch]=useState(0); // 戦術の下書き（画面の状態だけ。保存形式は変えない）
  const settings=useRef(),[animation,setAnimation]=useState(null);
  const devDialog=useRef(),devSeek=useRef(null),[devDate,setDevDate]=useState(''),[devProgress,setDevProgress]=useState(null),[devResult,setDevResult]=useState('');
  const [devNotices,setDevNotices]=useState(true),[devMatches,setDevMatches]=useState(true),[devCounts,setDevCounts]=useState(null);
  const [autoSub]=usePreference('match.autoSub',AUTO_SUB_DEFAULT,{valid:v=>AUTO_SUB_LIMITS.includes(v)}); // 自動の試合も試合画面と同じ自動交代の設定
  const [succOpen,setSuccOpen]=useState(false),[succClosed,setSuccClosed]=useState(null),[talkOpen,setTalkOpen]=useState(null),[talkResult,setTalkResult]=useState(null),[peekSeen,setPeekSeen]=useState([]);
  const [bigOpen,setBigOpen]=useState(null),[bigResult,setBigResult]=useState(null); // 一大イベント（兆し）
  const [visitOpen,setVisitOpen]=useState(null),[visitResult,setVisitResult]=useState(null),[laterVisit,setLaterVisit]=useState([]); // 卒業生の来訪
  const [laterBig,setLaterBig]=useState([]); // 「あとで」にした兆しは、自動では出し直さない（ホームから開ける）
  const [laterArc,setLaterArc]=useState([]),[arcOpen,setArcOpen]=useState(null),[arcResult,setArcResult]=useState(null); // B79-A4 続きもの
  const [holding,setHolding]=useState(false), advancePress=useRef(null), heldClick=useRef(false);
  const [reviewOpen,setReviewOpen]=useState(false),[newsId,setNewsId]=useState(null),[chosenFixture,setChosenFixture]=useState(null);
  const measuredAt=useRef(performance.now());
  const visible=useRef(!document.hidden);
  const watchingWorld=!!match?.spectator;
  function measure() {
    const now=performance.now(), elapsed=(now-measuredAt.current)/1000;
    measuredAt.current=now;
    if(current.current && visible.current) addPlayTime(current.current,elapsed);
  }

  function ask(text, graduation=null) {

    return new Promise(resolve => setQuestion({ text, graduation, resolve }));
  }
  function askChoice(text, choices) {
    return new Promise(resolve => setQuestion({ text, choices, resolve }));
  }
  // 未保存の戦術があるまま日付・試合へ進むときの確認。true なら進んでよい
  async function draftGate() {
    const draft=tacticDraft;if(!draft?.setup)return true;
    const g=current.current,complete=draft.setup.selection.length>=selectionSize(g)&&draft.setup.selection.every(Boolean),n=draft.edit.slot;
    const short=complete?'':html`<br/>スタメン11人・控え${selectionSize(g)-11}人がそろわないため保存できません。`;
    const kept=n?{edit:draft.edit}:null; // 直していた枠はそのまま
    const done=()=>{setTacticDraft(kept);setDraftEpoch(n=>n+1);return true;};
    if(!draft.lineup){
      const v=await askChoice(html`<${UnsavedMark}/> 戦術に未保存の変更があります。${short}`,
        [{value:false,label:'戻る'},{value:'discard',label:'破棄して進む'},{value:'save',label:n?`枠${n}に保存して進む`:'枠に保存',primary:true,disabled:!complete}]);
      if(v==='discard')return done();
      if(v!=='save')return false;
      // 新規は保存先を選ぶ画面を開く
      if(!n){setTacticDraft({...draft,saving:true});setDraftEpoch(n=>n+1);setPage('戦術');return false;}
      const payload={...draft.setup,preset:{id:tacticSlotId(n)}};
      if(tacticSlotId(n)===(g.club.lineup.tactic??'base'))return await saveSetup(payload)?done():false;
      // 試合用でない枠は形と指示だけを書く。並びを変えていれば、続けて「試合で使う」かを聞く
      if(!await changeTraining(s=>saveTacticSlot(s,payload)))return false;
      if(!lineupChanged(current.current,draft.setup))return done();
      setTacticDraft({...draft,touched:false,lineup:true});setDraftEpoch(n=>n+1);
    }
    const v=await askChoice(html`<${UnsavedMark}/> 枠${n}の並びはまだ試合に反映されていません。${short}`,
      [{value:false,label:'戻る'},{value:'discard',label:'捨てる'},{value:'use',label:'試合で使う',primary:true,disabled:!complete}]);
    if(v==='discard')return done();
    if(v!=='use')return false;
    return await saveSetup({...draft.setup,preset:{id:tacticSlotId(n)}})?done():false;
  }
  function answer(value) {
    question?.resolve(value); setQuestion(null); confirmDialog.current.close();
  }
  const [intro,setIntro]=useState(false); // B235
  const [themeMode,setThemeMode]=usePreference('theme','pop',{valid:validMode}),[themeCustom,setThemeCustom]=usePreference('themeCustom',DEFAULT_CUSTOM,{valid:validCustom}),[themeNotes,setThemeNotes]=useState([]); // 見た目の設定（端末の設定。'pop' 以外のとき ds-dark。無い・不正は 'pop'）
  const [kitTheme,setKitTheme]=usePreference('kitTheme',true,{valid:v=>typeof v==='boolean'});
  const [resultAnim,setResultAnim]=usePreference(RESULT_ANIM_KEY,true,{valid:v=>typeof v==='boolean'}),[lateSuggest,setLateSuggest]=usePreference(LATE_SUGGEST_KEY,true,{valid:v=>typeof v==='boolean'});
  const themeMain=game?.schools?.[game.ownSchool]?schoolKit(game.schools[game.ownSchool],game.ownSchool).main:null;
  useEffect(()=>{const root=document.documentElement;applyAppearance(root,'pop');applyTheme(root,themeMain,kitTheme&&!!themeMain);applyAppearance(root,themeMode,themeCustom);},[themeMain,kitTheme,themeMode,themeCustom]);
  useEffect(() => { if (question) confirmDialog.current.showModal(); }, [question]);
  function stopHolding() {
    if(!advancePress.current)return;
    clearTimeout(advancePress.current.timer);
    advancePress.current=null;
    setHolding(false);
  }
  useEffect(()=>{
    const release=event=>{if(advancePress.current?.id===event.pointerId)stopHolding();};
    document.addEventListener('pointerdown',stopHolding,true);
    document.addEventListener('pointerup',release,true);
    document.addEventListener('pointercancel',release,true);
    document.addEventListener('visibilitychange',stopHolding);
    window.addEventListener('blur',stopHolding);
    return ()=>{
      clearTimeout(advancePress.current?.timer);
      document.removeEventListener('pointerdown',stopHolding,true);
      document.removeEventListener('pointerup',release,true);
      document.removeEventListener('pointercancel',release,true);
      document.removeEventListener('visibilitychange',stopHolding);
      window.removeEventListener('blur',stopHolding);
    };
  },[]);
  const [canContinue,setCanContinue]=useState({hs:false,success:false,league:false,national:false});
  useEffect(()=>{
    if(game||TRIAL)return;
    let alive=true;
    const read=()=>continuable().then(v=>{if(alive)setCanContinue(v);});
    read();window.addEventListener('pageshow',read); // ブラウザの「戻る」で復元されたとき
    return ()=>{alive=false;window.removeEventListener('pageshow',read);};
  },[game,slots]);
  function display(state) { current.current = state; measuredAt.current=performance.now(); setGame(state); }
  async function refresh() {
    const entries = await store.list();
    setSlots(entries);
  }
  async function perform(action) {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setError('');
    try { measure(); await action(); return true; }
    catch (e) {  setError(e.message || '操作に失敗しました'); return false; }
    finally { lock.current = false; setBusy(false); }
  }
  async function save(state, target=flow.active) {
    await flow.save(state,target);
    setSaveMs(flow.saveMs);
    await refresh();
  }
  // サクセスの卒業生を選ぶ画面へ（B69）。保存できなかったときは移動しない
  function openSuccess() {
    return perform(async()=>{await save(current.current);location.href='./success.html?alumni=1';});
  }
  useEffect(() => {
    const visibility = () => { measure(); visible.current=!document.hidden; if (document.hidden) { flushTime();} };
    async function flushTime() {
      if(current.current&&!lock.current) await perform(async()=>{await save(current.current);});
    }
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);

  async function startNew(target, start) {
    await perform(async () => {
      if(TRIAL)setMessage('動作確認用のデータを準備中…');
      const seed=crypto.getRandomValues(new Uint32Array(1))[0];
      await prepareStart(start); // 県データ（B92）
      const state = TRIAL?await makeDemo(TRIAL,seed,()=>new Promise(resolve=>setTimeout(resolve,0))):newSeasonState(seed,start);
      state.meta.createdAt = Date.now();
      await openGame(state,target,'新しいシーズンを始めました');
      if(!TRIAL){beginGuide(state);setIntro(true);} // B235: 就任と主力紹介は新規開始の直後だけ（保存しない）
    });
  }
  async function openGame(state,target,notice,keepLive=false) {
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    await prepareOpen(state); // 県データ（B92）
    const synced=openState(state);
    await save(synced,target);
    if(!keepLive)await store.clearLive(target.id).catch(()=>{});
    display(synced);setTacticDraft(null);setPage('ホーム');setActionPlayer(null);setNewsId(null);setSummaryId(null);setChosenFixture(null);setReviewOpen(false);
    dialog.current.close();settings.current.close();setMessage(notice);
  }
  async function selectSlot(target,start) {
    if(saveMode!=='load'&&target.revision!==undefined&&!await ask(`${slotLabel(target.id)}の保存データを上書きしますか？`))return;
    if(saveMode==='new')return startNew(target,start);
    await perform(async()=>{
      if(saveMode==='import'){
        await openGame(statesOf(importedFile.current)[0].state,target,'ファイルから再開しました');
      }else{
        await loadSlot(target);
      }
    });
  }
  async function continueGame() {
    setMessage('');
    await perform(async()=>{
      const target=await latestSchoolSlot(store);
      if(!target)throw new Error('続きの保存がありません');
      await loadSlot(target);
    });
  }
  async function loadSlot(target) {
    const result=await store.load(target.id);
    await openGame(result.state,target,result.recovered?`保存を読めなかったため、前の日（${dateLabel(result.day)}）の保存から再開しました`:'保存した日から再開しました',true);
    await resumeLive(target);
  }
  function pressAdvance(event) {
    if(event.button!==0||!event.isPrimary)return;
    heldClick.current=false;
    if(lock.current||pending||today||ended||needsResponse(game)||tacticDraft?.setup)return;
    const press={id:event.pointerId,timer:setTimeout(async()=>{
      if(advancePress.current!==press||lock.current)return;
      heldClick.current=true;
      setHolding(true);
      try { await advance(false,press); }
      finally { if(advancePress.current===press)stopHolding(); }
    },420)};
    advancePress.current=press;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  async function clickAdvance(event) {
    if(heldClick.current&&event.detail!==0){heldClick.current=false;return;}
    if(lock.current)return;
    if(pending)return changeTraining(s=>acknowledgeReport(s,pending.id));
    if(today)return openOfficial();
    if(!await draftGate())return;
    if(ended)return reviewOpen?nextSeason():setReviewOpen(true);
    if(needsResponse(game))return setError('要対応の通知を確認してください');
    return advance();
  }
  async function advance(force = false, press = null) {
    setNewsId(null);
    return perform(async()=>{
      do {
        const result=stepDay(current.current,{force});
        if(!result.advanced){if(!press)setError(result.reason);break;}
        await save(result.state);
        if(!force&&!press){
          const shown=dayAnimation(result.before,result.state);
          await new Promise(resolve=>{
            const dismiss=()=>{clearTimeout(timer);resolve();};
            const timer=setTimeout(dismiss,3200);
            setAnimation({...shown,dismiss});
          });
        }
        display(result.state);setAnimation(null);
        if(seasonEnded(result.state))setReviewOpen(true);
        setMessage('');
        if(!press||result.stop||dueMatch(result.state)||advancePress.current!==press)break;
        await new Promise(resolve=>setTimeout(resolve,150));
      } while(advancePress.current===press);
    });
  }
  function openDevCalendar(){
    if(!current.current||lock.current)return;
    setDevDate(dateInputValue(current.current.clock.day+7));setDevResult('');setDevCounts(null);devDialog.current.showModal();
  }
  async function seekDevDate(event){
    event.preventDefault();
    if(!DEV_CALENDAR||!current.current||lock.current||devSeek.current)return;
    const parts=devDate.split('-').map(Number);
    let target;
    try{target=dayFromDate(...parts);}catch{setDevResult('日付を確認してください');return;}
    if(target<=current.current.clock.day||target>3652500){setDevResult('現在より後の日付を選んでください');return;}
    if(seasonEnded(current.current)||!devNotices&&(pendingReports(current.current).length||needsResponse(current.current))||!devMatches&&!devNotices&&dueMatch(current.current)){
      setDevResult('先に通常の要対応・試合・年度末を確認してください');return;
    }
    if(!await draftGate())return;
    const seek={target,cancelled:false,reason:''};devSeek.current=seek;
    setDevResult('');setDevCounts(null);setDevProgress(current.current.clock.day);
    try{
      let outcome=null;
      const ok=await perform(async()=>{
        setNewsId(null);setMessage('');
        outcome=await runDevSeek({state:current.current,target,notices:devNotices,matches:devMatches,autoSub,
          makeClient:()=>new MatchClient(),cancelled:()=>seek.cancelled,
          commit:async state=>{await save(state);display(state);if(seasonEnded(state))setReviewOpen(true);setDevProgress(state.clock.day);}});
      });
      setDevResult(ok&&outcome?outcome.reason:'進行または保存に失敗しました。画面のエラーを確認してください');
      if(outcome)setDevCounts(outcome);
    }finally{devSeek.current=null;setDevProgress(null);}
  }
  async function download() {

    await perform(async () => {
      const blob = await exportSave(current.current);
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = `${TRIAL?'動作確認_':''}蹴球人生_day${current.current.clock.day}.json.gz`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage('セーブを書き出しました');
    });
  }
  async function importFile(e) {
    const file = e.currentTarget.files[0]; e.currentTarget.value = '';
    if (!file) return;
    await perform(async () => {
      const data = await readSaveFile(file), states = statesOf(data);
      if (states.length === 1 && states[0].id === null) { importedFile.current = data; saves('import'); return; }
      const targets = states.map(x => x.id).filter(id => GAME_SLOTS.includes(id));
      if (targets.length !== states.length) throw new Error('一括セーブにスロット以外の枠が含まれています');
      const used = entries => targets.filter(id => entries.find(s => s.id === id));
      if (used(await store.list()).length && !await ask(`${used(await store.list()).map(slotLabel).join('・')}の保存データを上書きして、${targets.length}件を取り込みますか？`)) return;
      for (const { id, state } of states) await store.save(state, id);
      await refresh(); setMessage(`${targets.length}件のスロットを取り込みました`);
    });
  }
  async function removeSlot(entry) {
    if (!await ask(`${slotLabel(entry.id)}の保存データ（${entry.unusable ? `版 ${entry.schema || '不明'}` : '使えるセーブ'}）を削除します。元に戻せません。削除しますか？`)) return;
    await perform(async () => { await store.remove(entry.id); await refresh(); });
  }
  async function downloadAll() {
    await perform(async () => {
      const slots = await store.exportAll();
      if (!slots.length) throw new Error('書き出せるスロットがありません');
      const url = URL.createObjectURL(await exportBundle(slots)), link = document.createElement('a');
      link.href = url; link.download = `蹴球人生_全スロット.json.gz`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage(`${slots.length}件のスロットを書き出しました`);
    });
  }
  async function downloadRaw() {
    await perform(async () => {
      setMessage('診断ファイルを準備中…');
      const file = rawFile || new File([await store.exportRaw()], 'hsf-game-raw.json', { type: 'application/json' });
      if (!dialog.current.open) return;
      const shareData = { files: [file] };
      if (navigator.share && navigator.canShare?.(shareData)) {
        if (navigator.userActivation?.isActive !== false) {
          try {
            await navigator.share(shareData);
            setRawFile(null);
            setMessage('診断ファイルを共有しました');
            return;
          } catch (e) {
            if (e.name === 'AbortError') {
              setRawFile(file);
              setMessage('共有をキャンセルしました');
              return;
            }
            if (e.name !== 'NotAllowedError') throw new Error('診断ファイルを共有できませんでした');
          }
        }
        if (!rawFile) {
          setRawFile(file);
          setMessage('準備完了。「診断ファイルを共有」を押してください');
          return;
        }
      }
      const url = URL.createObjectURL(file), link = document.createElement('a');
      link.href = url; link.download = file.name; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setRawFile(null);
      setMessage('診断ファイルのダウンロードを開始しました');
    });
  }
  async function title() {  await perform(async()=>{await save(current.current);display(null);setIntro(false);flow.clearActive();settings.current?.close();setMessage('');setError('');}); }
  function saves(mode='load') {
    setSaveMode(mode);setSaveDialogVersion(n=>n+1);setError('');setMessage('');setSlots(null);
    refresh().catch(e=>setError(`保存領域を開けません：${e.message}`));
    if(!dialog.current.open)dialog.current.showModal();
  }
  async function saveSetup(setup) {
    const previous = tacticKey(current.current);
    if (previous !== setup.formation) {
      if (!await ask(html`${previous} から ${setup.formation} に変更しますか？`)) return false;
    }
    return perform(async () => { const state = setupState(current.current, setup); await save(state); display(state); });
  }
  async function changeTraining(action) {
     return perform(async()=>{const state=changeState(current.current,action);await save(state);display(state);});
  }
  async function nextSeason() {
    await perform(async()=>{
      const previous=current.current, year=calendar(previous.clock.day).season;
      const next=nextSeasonState(previous);
      if(!await ask('',next))return;
      measure();
      next.meta.playSec=next.archive.records[`season:${year}`].playSec=previous.meta.playSec;
      await save(next);display(next);setReviewOpen(false);setPage('ホーム');setMessage('卒業・入部を保存して翌年度を始めました');
    });
  }
  async function trialYearEnd(){
    if(TRIAL!=='recruiting')return;

    if(!await ask('この確認用データの視察・声かけを残して年度末へ進めます。以降の試合結果は簡易計算で決まります。通常のゲームは変わりません。進めますか？'))return;
    await perform(async()=>{
      setMessage('確認用データを年度末まで進めています…');
      const next=await finishDemoYear(current.current,()=>new Promise(resolve=>setTimeout(resolve,0)));
      await save(next);display(next);setReviewOpen(true);setPage('ホーム');setMessage('声かけを残して確認用データを年度末へ進めました');
    });
  }
  async function startMatch(session, setup) {

    if(await perform(async()=>{await save(current.current);}))setMatch({session,record:null,stats:officialPlayerStats(current.current,calendar(current.current.clock.day).season)});
  }
  function replayColors(g, r) { if (Array.isArray(r.own?.colors) && r.own.colors.length === 2) return r.own.colors; const opp = opponentId(g, r); return matchKits([schoolKit(g.schools[g.ownSchool]), schoolKit(g.schools[opp], opp)], r.home === g.ownSchool ? 0 : 1); }
  function startWorldMatch(card) {
    worldPicker.current.close();
    setMatch({session:prepareWorldMatch(card),spectator:true});
  }
  function closeWorldMatch() {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(()=>{});
    setMatch(null);
  }
  function replayMatch(record) {
     setMatch({ record, from:page, session: { id: record.id, input: replayInput(record), home: record.home,
      day: record.day, colors: replayColors(game, record), venue: record.own?.venue, title: competitionTitle(game.comps[record.comp].name), homeName: schoolDisplayName(game,game.ownSchool), awayName: schoolDisplayName(game,opponentId(game,record)) } });
  }
  // 公式戦の途中保存（練習試合は対象外）。保存できなくても試合は止めない。
  function saveLive(data) {
    if (!flow.active || !match?.session) return;
    store.saveLive(flow.active.id, { fixture: data.fixture, t: data.t, day: data.day, savedAt: Date.now(), session: { ...match.session, input: data.input, vs: null, resumeAt: 0, resultInfo: null } }).catch(e => console.warn('途中保存できません', e.message));
  }
  // 「続きから」: 公式戦の途中保存があれば、同じ試合の同じ時刻へ戻す（無効なら捨てる）。
  async function resumeLive(target) {
    const live = await store.loadLive(target.id).catch(() => null), state = current.current;
    if (!live) return;
    const fixture = live.session && state.matches[live.session.id];
    if (!fixture || fixture.res || state.clock.day !== live.session.day) { await store.clearLive(target.id).catch(() => {}); return; }
    const team = live.session.input.teams[0], selection = [...team.players, ...(team.bench || [])].map(p => p.id);
    setMatch({ session: { ...live.session, resumeAt: live.t, vs: null, resultInfo: live.session.practice ? null : resultInfo(state, fixture, selection) }, record: null, from: '試合', stats: officialPlayerStats(state, calendar(state.clock.day).season) });
    setMessage('公式戦の途中から再開します');
  }
  async function finishMatch(result) {
    if(lock.current)throw new Error('保存中です。少し待って再試行してください');
    lock.current=true;setBusy(true);
    try {
      measure();
      const state = finishMatchState(current.current, match.session, result);
      await save(state); if (match.session.official) await store.clearLive(flow.active.id).catch(() => {}); display(state); setMessage('保存しました');
    }finally{lock.current=false;setBusy(false);}
  }
  async function closeMatch(saved) {
    if (!saved && !await ask(match.session.official && !match.session.practice ? '試合を閉じます。公式戦は、タイトルの「続きから」か「読み込む」で途中から再開できます。戻りますか？' : '試合を中止します。途中の経過は保存されません。戻りますか？')) return;
    if (saved && !match.record) setSummaryId(match.session.id);
    setMatch(null); setPage(match.from || '試合');
  }
  function openPlayerAction(id){setNewsId(null);setActionPlayer(id);setPage('行動');}
  async function openOfficial(id=null){if(!await draftGate())return;setChosenFixture(typeof id==='string'?id:null);setMatchEntry(v=>v+1);setPage('試合');}
  const day = game?.clock.day;
  const season = game ? calendar(day).season : null;
  const today = game ? dueMatch(game) : null;
  const official = game ? nextOfficial(game) : null;
  const nextOfficialLabel = official ? `${official.day<=day?'今日':`${official.day-day}日後`} · ${shortComp(game.comps[official.comp])} · ${schoolDisplayName(game,opponentId(game,official))}` : '未定';
  const pending=game?pendingReports(game)[0]:null, ended=game?seasonEnded(game):false;
  // 合宿の報告を開いている間は、飛躍の通知を重ねない（閉じたあとに出る）。
  const breakthrough=!animation&&!match&&pending?.kind!=='camp'&&todayBreakthrough(game);
  // B115（SHO 決定 C）: 誕生日はポップアップにせず、ホームの「今日の一人」と「今日やること」に出す。
  const birthday=null;
  const campOpen=!breakthrough&&!birthday&&!pending&&!animation&&!match&&game?.inbox.find(e=>e.kind==='campOpen'&&e.day===day&&!e.done);
  const compEnd=!breakthrough&&!birthday&&!campOpen&&!pending&&!animation&&!match&&game?.inbox.find(e=>(e.kind==='compEnd'||e.kind==='cupSeed')&&e.day===day&&!e.done);
  // 卒業生のプロ入り（高卒・大学・社会人経由をまとめて1つ）
  const pros=!breakthrough&&!birthday&&!campOpen&&!compEnd&&!pending&&!animation&&!match&&game&&proNews(game);
  // B100 段3: 引き継ぎ（次期主将・先輩の特別な番号）。引退の日（引退の式のあと）と 2/15 の「次期主将・背番号の検討」に自動で出す。閉じたらホームの「今日やること」から開く。
  const succYear=pending?.kind==='yearEvent'&&pending.params?.event==='captain';
  const succAuto=game&&game.inbox.some(e=>e.kind==='retirement'&&e.day===day)&&succClosed!==day;
  const succession=game&&!animation&&!match&&!breakthrough&&!campOpen&&!compEnd&&!pros&&(succYear||!pending&&(succOpen||succAuto))&&successionPending(game);
  async function closeSuccession(){
    setError('');setSuccOpen(false);setSuccClosed(day);
    if(succYear)await changeTraining(s=>acknowledgeReport(s,pending.id));
  }
  const succAct=f=>{setError('');try{f(game);}catch(e){setError(e.message);return;}changeTraining(f);};
  // 会話は自動で出さない（SHO 2026-12-24）。ホームの「今日の一人」「今日やること」から開いたときだけ。
  const talkNotice=game&&!succession&&!animation&&!match&&!pending&&!breakthrough&&!birthday&&!campOpen&&!compEnd&&!pros?(talkResult?game.inbox.find(e=>e.id===talkResult.id)
    :game.inbox.find(e=>e.kind==='talk'&&talkNoticeOpen(game,e)&&e.id===talkOpen&&introLine(game,e))):null;
  async function answerTalk(choice){
    const notice=talkNotice;let effect={};
    if(!notice||talkResult)return;
    const before=game;
    const ok=await changeTraining(s=>{const r=respondToTalk(s,notice.id,choice);effect=r.effect;return r.state;});
    if(ok)setTalkResult(resultView(before,notice,choice,effect));
  }
  // B79-A4 続きもの: 開いている会話があればそのあと。届いた日はポップアップ、「あとで」はホームの「今日の一人」から開く。
  const arcNotice=game&&!talkNotice&&!succession&&!animation&&!match&&!pending&&!breakthrough&&!birthday&&!campOpen&&!compEnd&&!pros?(arcResult?game.inbox.find(e=>e.id===arcResult.id)
    :game.inbox.find(e=>e.kind==='arc'&&!e.done&&e.params.expires>day&&(e.id===arcOpen||e.day===day&&isPopupNotice(e)&&!laterArc.includes(e.id))&&arcScene(game,e))):null;
  async function answerArc(choice){
    const notice=arcNotice;let res=null;
    if(!notice||arcResult)return;
    const before=game;
    const ok=await changeTraining(s=>{const r=respondToArc(s,notice.id,choice);res=r.result;return r.state;});
    if(ok&&res)setArcResult(arcResultView(before,notice,choice,res));
  }
  function laterArcNow(){if(arcNotice)setLaterArc(v=>[...v,arcNotice.id]);setArcOpen(null);setError('');}
  function closeArcResult(){setArcResult(null);setArcOpen(null);setError('');}
  function laterTalkNow(){setTalkOpen(null);setError('');}
  function closeTalkResult(){setTalkResult(null);setTalkOpen(null);setError('');}
  // 兆しは気づけるように自動で出す（SHO 2026-12-25）。ほかの画面・通知が出ていないときだけ。
  const bigQuiet=!talkNotice&&!arcNotice&&!succession&&!breakthrough&&!birthday&&!campOpen&&!compEnd&&!pros;
  const bigNotice=game&&!animation&&!match&&!pending?game.inbox.find(e=>bigResult||bigOpen!=null?e.id===(bigResult?.id??bigOpen)&&(bigResult||bigEventOpen(game,e))
    :bigQuiet&&!laterBig.includes(e.id)&&bigEventOpen(game,e))??null:null;
  async function answerBig(choice){
    const notice=bigNotice;let res=null;
    if(!notice||bigResult)return;
    const ok=await changeTraining(s=>{const r=respondToBigEvent(s,notice.id,choice);res=r.result;return r.state;});
    if(ok&&res)setBigResult(res);
  }
  function closeBig(){if(bigNotice)setLaterBig(v=>[...v,bigNotice.id]);setBigResult(null);setBigOpen(null);setError('');}
  // 卒業生の来訪。兆しと同じ出し方（気づけるように自動で出し、「あとで」はホームから開ける）。
  const visitNotice=game&&!animation&&!match&&!pending&&!bigNotice?game.inbox.find(e=>visitResult||visitOpen!=null?e.id===(visitResult?.id??visitOpen)&&(visitResult||visitView(game,e))
    :bigQuiet&&!laterVisit.includes(e.id)&&visitView(game,e))??null:null;
  async function answerVisit(playerId){
    const notice=visitNotice;let res=null;
    if(!notice||visitResult)return;
    const ok=await changeTraining(s=>{const r=respondToVisit(s,notice.id,playerId);res=r.result;return r.state;});
    if(ok&&res)setVisitResult(res);
  }
  function closeVisit(){if(visitNotice)setLaterVisit(v=>[...v,visitNotice.id]);setVisitResult(null);setVisitOpen(null);setError('');}
  async function joinPeekNow(peek){
    if(await changeTraining(s=>joinPeek(s,peek.cand).state))setPeekSeen(v=>[...v,peek.key]);
  }
  const talkHome={busy,seen:peekSeen,onJoin:joinPeekNow,onSeen:key=>setPeekSeen(v=>[...v,key]),onOpen:id=>{setError('');setTalkOpen(id);},onBirthday:celebrate,onVisit:id=>{setError('');setVisitOpen(id);},succession:game&&successionPending(game),onSuccession:()=>{setError('');setSuccOpen(true);},onArc:id=>{setError('');setArcOpen(id);},onBig:id=>{setError('');setBigOpen(id);}};
  async function dismissCampOpen(plan){
    if(await changeTraining(s=>acknowledgeReport(s,campOpen.id))&&plan)setPage('行動');
  }
  async function celebrate(noticeId,id){
    if(await changeTraining(s=>acknowledgeReport(s,noticeId))&&id)openPlayerAction(id);
  }
  const status=error||message?html`<p role="status" class=${error?'error':'notice'}>${error||message}</p>`:null;
  const saveStatus=html`<p role="status" class=${error?'error':'notice'}>${error||message||(!slots?'保存データを確認中…':saveMode==='load'&&!slots.length?'保存データがありません。':'')}</p>`;
  const titleActions=game?null:!TRIAL?html`<${ModeActions} label="高校監督" busy=${busy} canContinue=${canContinue.hs} onNew=${()=>saves('new')} onContinue=${continueGame} onLoad=${()=>saves()} status=${status}/>`:html`<div class="title-actions" role="group" aria-label="ゲーム開始">
          <button class="primary" disabled=${busy} onClick=${()=>saves('new')}>確認用データで始める</button>
          <button disabled=${busy} onClick=${()=>saves()}>続きから</button>
          <button disabled=${busy} onClick=${() => fileInput.current.click()}>ファイルを読み込む</button>
          ${status}
    </div>`;
  const emblem=game?.schools?.[game.ownSchool]?emblemOf(game.schools[game.ownSchool],game.ownSchool):null;
  const homeVisible=page==='ホーム'&&!pending&&!newsId&&!(ended&&reviewOpen);
  useMusicScene(game?hsScene({match,intro,sad:!!question?.graduation||!!succession||ended&&reviewOpen,
    national:!!today&&['national','interhighNational'].includes(game.comps[today.comp]?.code)}):null);
  const playersVisible=page==='選手'&&!pending&&!newsId&&!(ended&&reviewOpen); // 第2段: ダーク基調の画面（ホーム・選手）。他の画面は従来の見た目
  // B197: 高校の戦術・試合前は上の帯を置かず、日付・設定・日送りをタブ列の右に入れて1段にする
  const topInline=!!game&&(page==='戦術'||page==='試合')&&!pending&&!newsId&&!(ended&&reviewOpen);
  const settingTools=game?html`${DEV_CALENDAR?html`<button class="settings-button" aria-label="開発メニュー" onClick=${openDevCalendar}>☰</button>`:null}<button class="settings-button" aria-label="設定" onClick=${()=>settings.current.showModal()}>⚙</button>`:null;
  const advanceButton=game?html`<button class="primary advance-button" disabled=${busy&&!holding} aria-disabled=${holding||null} onPointerDown=${pressAdvance} onLostPointerCapture=${event=>{if(advancePress.current?.id===event.pointerId)stopHolding();}} onContextMenu=${event=>event.preventDefault()} onClick=${clickAdvance}>${holding?'連続進行中…':busy?'処理中…':pending?'確認して続ける →':today?(game.comps[today.comp].code==='friendly'?'練習試合へ →':'公式戦へ →'):ended?reviewOpen?'翌年度へ →':'年度末を確認 →':needsResponse(game)?'要対応を確認 →':'1日進める →'}</button>`:null;
    // 横向き（幅760px以上）の高校ホームは上の2段（日付・校名・日送り／今日やること・ニュース）を1段にする
  const homeMerged=!!game&&homeVisible&&landscape;
  // 高校の試合前の見出し行は試合の画面が出す（大会名・始めるボタン）。当日は「公式戦へ」を出さず、始めるボタンを1つにする
  const matchTop=page==='試合'&&!!game&&!game.national&&topInline;
  // 案内役はホームだけ。ほかの演出・通知・確認が出ている間は出さない（自動の日送り中も）
  const guideOn=!!game&&!TRIAL&&!game.national&&!intro&&!animation&&!match&&!question&&devProgress===null&&!breakthrough&&!succession&&!campOpen&&!compEnd&&!pros&&!talkNotice&&!arcNotice&&!bigNotice&&!visitNotice;
  return html`<${PlayerTypeContext.Provider} value=${playerTypeReference(game)}>
    <${EmblemContext.Provider} value=${emblem}>

    <input ref=${fileInput} type="file" accept=".json,.gz,.json.gz,application/json,application/gzip" hidden onChange=${importFile} />
    ${watchingWorld ? html`<${MatchScreen} key=${match.session.id} session=${match.session} crowd=${hsCrowd(game,match.session,true)} spectator=${true} onClose=${closeWorldMatch}/>` : match ? html`<${MatchScreen} ratings=${squadRatings(ownPlayers(game))} session=${match.session} crowd=${hsCrowd(game,match.session)} record=${match.record} grades=${matchGrades(game,match.session)} persons=${game.persons} stats=${match.stats} onFinish=${finishMatch} onClose=${closeMatch} onLive=${saveLive} />` : !game ? html`
      <main class=${TRIAL?'title-screen':'title-screen title-modes'}><${UpdateBanner} busy=${busy}/><div class="title-tools">${TRIAL?null:html`<button class="world-match-open" disabled=${busy} aria-haspopup="dialog" onClick=${()=>worldPicker.current.showModal()}>世界最高峰の試合を観戦</button>`}<button class="title-settings" onClick=${()=>settings.current.showModal()}>設定</button></div>
        ${TRIAL?html`<section aria-label="高校監督"><div class="eyebrow">HIGH SCHOOL FOOTBALL</div><h1>蹴球人生</h1><p>動作確認専用・通常のセーブとは別保存です。</p><p class="muted">${PLAYABLE_PREFS.map(p=>p.name).join('・')}<br />${TRIAL==='recruiting'?'10月1日から視察・勧誘を試します。':'3月31日から年度更新を試します。'}</p><p class="muted">過去の試合結果は確認用です。</p><div class="trial-links"><a href="./game.html">通常のゲームへ戻る</a></div></section>${titleActions}`:html`<${TitleModes} busy=${busy} saves=${canContinue} schoolHelp=${['選手を育て、勧誘して3年間のチームを回します。','日を進め、練習と戦術を決めて大会を戦います。','2026年4月1日から。実在校名は検証用です。']} actions=${html`${DEBUG?html`<div class="trial-links"><a href="./game.html?debug=1&trial=recruiting">10月の勧誘をすぐ試す</a><a href="./game.html?debug=1&trial=year-end">年度末をすぐ試す</a></div>`:null}${titleActions}`}/>`}
        ${!TRIAL?html`
          <dialog ref=${worldPicker} aria-labelledby="world-match-title">
            <div class="dialog-heading"><h2 id="world-match-title">世界最高峰の試合を観戦</h2><button onClick=${()=>worldPicker.current.close()}>閉じる</button></div>
            <div class="world-match-cards">${WORLD_MATCHES.map(card=>html`
              <button key=${card.id} onClick=${()=>startWorldMatch(card)}>
                <small>${card.title}</small><strong>${card.teams.map(team=>team.name).join(' vs ')}</strong>
              </button>`)}</div>
          </dialog>`:null}
      </main>` : html`
      <div class=${(homeVisible?'shell mint-pitch':'shell')+(topInline?' one-bar':'')+(homeMerged?' home-merged':'')+(themeMode!=='pop'&&(homeVisible||playersVisible)?' ds-dark':'')+(themeMode!=='pop'&&(breakthrough||succession||campOpen||compEnd||pros||talkNotice||arcNotice)?' ds-dialogs-dark':'')} data-report=${!!pending} inert=${animation||intro?true:null}>
        ${matchTop||homeMerged?null:html`<${HeadRow} right=${settingTools} main=${advanceButton}>${homeVisible?html`<${HomeBarInfo} state=${game} trial=${!!TRIAL}/>`:html`<${Emblem} emblem=${emblem} size=${30}/><div class="bar-date"><small>${TRIAL?'動作確認用 · ':''}${season}年度</small><strong>${dateLabel(day).slice(5).replace('月','/').replace('日','')}</strong></div><span class="bar-next" aria-label=${`次の公式戦 ${nextOfficialLabel}`} title=${`次の公式戦 ${nextOfficialLabel}`}><${LineIcon} name="cups"/> ${nextOfficialLabel}</span>`}</${HeadRow}>`}
        <${ModeNav} current=${page} onSelect=${async n=>{if(n==='試合'&&!await draftGate())return;setNewsId(null);if(n==='戦術')setNextTacticTab('スタメン');setPage(n);}} items=${NAV.map((n,i)=>({id:n,label:n,icon:html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[i]}/></svg>`,mark:n==='戦術'&&tacticDraft?.setup?html`<${UnsavedMark}/>`:null}))}/>
        ${error?html`<div class="app-error" role="alert">${error}<button aria-label="エラーを閉じる" onClick=${()=>setError('')}>閉じる</button></div>`:null}
        ${pending&&!(succYear&&succession)?html`<${ReportScreen} key=${pending.id} state=${game} report=${pending} busy=${busy} onChange=${changeTraining} onAcknowledge=${id=>changeTraining(s=>acknowledgeReport(s,id))}/>`:newsId?html`<${ReportScreen} key=${newsId} state=${game} report=${game.inbox.find(n=>n.id===newsId)} readOnly=${true} onAct=${openPlayerAction} onPage=${p=>{setNewsId(null);setPage(p);}} onSuccess=${TRIAL?null:openSuccess} busy=${busy} onAcknowledge=${()=>setNewsId(null)}/>`:ended&&reviewOpen?html`<${SeasonReviewScreen} state=${game} onClose=${()=>setReviewOpen(false)} onExport=${download} onNext=${nextSeason} busy=${busy}/>`:(page==='行動'||page==='候補探し')?html`<${ActionsScreen} key=${page==='候補探し'?'search':actionPlayer||'default'} initialSearch=${page==='候補探し'} initialPlayerId=${actionPlayer} state=${game} busy=${busy} onChange=${changeTraining} onRecruit=${()=>setPage('勧誘')}/>`:page==='勧誘'?html`<${RecruitingScreen} state=${game} busy=${busy} onChange=${changeTraining} onTrialEnd=${TRIAL==='recruiting'?trialYearEnd:null}/>`:page==='部'?html`<${ClubScreen} onChange=${changeTraining} state=${game} onExport=${download} busy=${busy} onRecruit=${()=>setPage('勧誘')}/>`:page==='大会'?html`<${SchedulePanel} state=${game} busy=${busy} onPrepare=${m=>openOfficial(m.id)} onReplay=${replayMatch} onSummary=${m=>setSummaryId(m.id)} onChange=${changeTraining}/>`:page==='選手'?html`<${PlayersScreen} onConfirm=${ask} busy=${busy} onChange=${changeTraining} state=${game}/>`:page==='戦術'?html`<${TacticsScreen} compact=${topInline} initialTab=${nextTacticTab} key=${draftEpoch} draft=${tacticDraft} onDraft=${setTacticDraft} state=${game} busy=${busy} onSave=${saveSetup} onEdit=${changeTraining} onDelete=${id=>changeTraining(s=>deleteTacticPreset(s,id))}/>`:page==='試合'?html`<${MatchesHub} compact=${topInline} tools=${settingTools} advance=${today?null:advanceButton} key=${day+":"+matchEntry} state=${game} busy=${busy} fixtureId=${chosenFixture} onStart=${startMatch} onSchedule=${()=>setPage('大会')}/>`:page==='練習'?html`<${TrainingScreen} state=${game} busy=${busy} onChange=${changeTraining}/>`:html`<${Dashboard} state=${game} onNavigate=${setPage} onNews=${setNewsId} talk=${talkHome} guide=${guideOn} head=${homeMerged?{info:html`<${HomeBarInfo} state=${game} trial=${!!TRIAL}/>`,right:settingTools,main:advanceButton}:null}/>`}
      </div>`}
    ${breakthrough?html`<${BreakthroughPopup} key=${breakthrough.id} state=${game} report=${breakthrough} busy=${busy} error=${error} onClose=${()=>changeTraining(s=>acknowledgeBreakthrough(s,breakthrough.id))}/>`:null}
    ${succession?html`<${SuccessionPopup} key="succ" state=${game} busy=${busy} error=${error} onClose=${closeSuccession} onCaptain=${id=>succAct(s=>setCaptain(s,id))} onInherit=${(no,to)=>succAct(s=>inheritAceNumber(s,no,to))}/>`:null}
    ${campOpen?html`<${CampOpenPopup} key=${campOpen.id} report=${campOpen} busy=${busy} onClose=${()=>dismissCampOpen(false)} onPlan=${()=>dismissCampOpen(true)}/>`:null}
    ${compEnd?html`<${CompEndPopup} key=${compEnd.id} state=${game} report=${compEnd} busy=${busy} onClose=${()=>changeTraining(s=>acknowledgeReport(s,compEnd.id))}/>`:null}
    ${pros?html`<${ProNewsPopup} key=${pros.ids.join()} state=${game} news=${pros} busy=${busy} onClose=${()=>changeTraining(s=>pros.ids.reduce(acknowledgeReport,s))}/>`:null}
    ${talkNotice?html`<${TalkPopup} key=${talkNotice.id} state=${game} notice=${talkNotice} result=${talkResult} busy=${busy} error=${error} onChoose=${answerTalk} onLater=${laterTalkNow} onClose=${closeTalkResult}/>`:null}
    ${bigNotice?html`<${BigEventDialog} key=${bigNotice.id} state=${game} notice=${bigNotice} result=${bigResult} busy=${busy} error=${error} onChoose=${answerBig} onLater=${closeBig} onClose=${closeBig}/>`:null}
    ${visitNotice?html`<${AlumniVisitDialog} key=${visitNotice.id} state=${game} notice=${visitNotice} result=${visitResult} busy=${busy} error=${error} onChoose=${answerVisit} onLater=${closeVisit} onClose=${closeVisit}/>`:null}
    ${arcNotice?html`<${ArcPopup} key=${arcNotice.id} state=${game} notice=${arcNotice} result=${arcResult} busy=${busy} error=${error} onChoose=${answerArc} onLater=${laterArcNow} onClose=${closeArcResult}/>`:null}
    ${intro&&game?html`<${Intro} state=${game} busy=${busy} error=${error} dark=${themeMode!=='pop'} onGoal=${level=>changeTraining(s=>chooseGoal(s,level))} onClose=${()=>setIntro(false)}/>`:null}
    ${animation?html`<${TrainingAnimation} day=${animation.day} plan=${animation.plan} restCount=${animation.restCount} nextOfficial=${nextOfficialLabel} state=${game} feel=${animation.feel} onDismiss=${animation.dismiss}/>`:null}
    ${summaryId&&game?.matches[summaryId]?.res?html`<${MatchSummary} state=${game} record=${game.matches[summaryId]} colors=${game.matches[summaryId].own?replayColors(game,game.matches[summaryId]):null} onClose=${()=>setSummaryId(null)} nextBlocked=${!!pending} onNextIdea=${tab=>{setSummaryId(null);setNextTacticTab(tab);setDraftEpoch(n=>n+1);setPage('戦術');}}/>`:null}
    ${DEV_CALENDAR&&game?html`<dialog ref=${devDialog} class=${'coach-settings soft-ui'+(themeMode!=='pop'?' ds-dark':'')} aria-label="開発メニュー" onCancel=${e=>{if(devSeek.current){e.preventDefault();devSeek.current.cancelled=true;}}}>
      <div class="dialog-heading"><h2>開発メニュー</h2><button type="button" onClick=${()=>devSeek.current?devSeek.current.cancelled=true:devDialog.current.close()}>${devProgress!==null?'中止':'閉じる'}</button></div>
      <form onSubmit=${seekDevDate}>
        <label>進める日付 <input type="date" required min=${dateInputValue(day+1)} value=${devDate} disabled=${devProgress!==null} onInput=${e=>setDevDate(e.currentTarget.value)}/></label>
        <p role="alert">警告　進行したセーブを上書きし、壊すおそれがあります。先にファイルへ書き出してください。年度末では停止します。</p>
        <label><input type="checkbox" checked=${devNotices} disabled=${devProgress!==null} onChange=${e=>setDevNotices(e.currentTarget.checked)}/> 通知を自動で確認する</label>
        <label><input type="checkbox" checked=${devMatches} disabled=${devProgress!==null} onChange=${e=>setDevMatches(e.currentTarget.checked)}/> 試合を自動で結果まで進める</label>
        <button class="primary" type="submit" disabled=${devProgress!==null}>警告を確認して進める</button>
      </form>
      <p role="status">${devProgress!==null?`${dateLabel(devProgress)} まで進行中`:devResult}</p>
      ${devCounts?html`<p>自動で処理：通知 ${devCounts.notices}件・試合 ${devCounts.matches}試合</p>`:null}
    </dialog>`:null}
    <dialog ref=${settings} class=${'coach-settings soft-ui'+(themeMode!=='pop'?' ds-dark':'')} aria-label="設定"><div class="dialog-heading"><h2><${LineIcon} name="instr"/> 設定</h2><button onClick=${()=>settings.current.close()}>閉じる</button></div>
      ${game?html`<p>${slotLabel(flow.active.id)}に自動保存 · プレイ時間 ${playTimeLabel(game.meta.playSec)}</p><div class="actions"><button disabled=${busy} onClick=${()=>saves()}>セーブスロット</button><button disabled=${busy} onClick=${title}>タイトルへ戻る</button></div>`:null}
      <${PwaStatus} busy=${busy} playing=${!!match} onSave=${()=>perform(async()=>{if(current.current)await save(current.current);})}/>
      <label class="muted"><input type="checkbox" checked=${kitTheme} onChange=${e=>setKitTheme(e.target.checked)}/> 学校の色にする</label>
      <label class="muted"><input type="checkbox" checked=${resultAnim} onChange=${e=>setResultAnim(e.target.checked)}/> 試合結果の演出</label>
      <${SoundSettings} diagnostic=${false}/>
      <${GuideSetting}/>
      <${AppearanceSettings} mode=${themeMode} setMode=${setThemeMode} custom=${normalizeCustom(themeCustom).value} setCustom=${setThemeCustom} schoolAccent=${themeMain&&kitTheme?document.documentElement.style.getPropertyValue('--t0').trim():''} notes=${themeNotes} setNotes=${setThemeNotes}/>
      <label class="muted"><input type="checkbox" checked=${lateSuggest} onChange=${e=>setLateSuggest(e.target.checked)}/> 終盤の作戦の提案</label>
      <${DiagInfo}><${AudioDiag}/><//>
      <details class="muted"><summary>クレジット</summary><small>3D試合の走りの動きは CMU Graphics Lab Motion Capture Database（<a href="http://mocap.cs.cmu.edu/" target="_blank" rel="noopener">mocap.cs.cmu.edu</a>）のデータを変換して使っています。The database was created with funding from NSF EIA-0196217.</small></details>
      <small class="muted">配信版の更新：${DEPLOY_TIME}</small>
      ${DEBUG&&game?html`<section class="debug"><h3>開発用</h3><p>保存：${saveMs?.toFixed(1)||'未計測'} ms</p><button disabled=${busy} onClick=${()=>setMessage(checkState(game).join('、')||'整合性チェック：問題なし')}>整合性チェック</button><button disabled=${busy} onClick=${()=>advance(true)}>強制進行</button><p>${message}</p></section>`:null}
    </dialog>
    <dialog ref=${dialog} class=${'coach-saves soft-ui'+(themeMode!=='pop'&&(homeVisible||playersVisible||settings.current?.open)?' ds-dark':'')} aria-label="セーブスロット" onClose=${()=>setRawFile(null)}>
      <div class="dialog-heading"><h2><${LineIcon} name="report"/> ${{new:'新しく始める',load:'セーブスロット',import:'セーブファイルを取り込む'}[saveMode]}</h2><button onClick=${()=>dialog.current.close()}>閉じる</button></div>
      ${saveMode==='load'?html`<div class="raw-save-actions"><button class="raw-save-export" disabled=${busy} onClick=${downloadRaw}>${rawFile?'診断ファイルを共有':'緊急：検査せずに書き出す'}</button>${saveStatus}</div>`:null}
      ${slots?html`<${GameSlots} key=${saveDialogVersion} entries=${slots} mode=${saveMode} active=${flow.active?.id} busy=${busy} trial=${TRIAL} onChoose=${selectSlot} onRemove=${removeSlot}/>`:null}
      ${saveMode==='load'?html`<div class="actions"><button disabled=${busy||!game} onClick=${download}>ファイルへ書き出す</button><button disabled=${busy} onClick=${downloadAll}>全スロットを書き出す</button><button disabled=${busy} onClick=${()=>fileInput.current.click()}>ファイルを読み込む</button></div>`:null}
      ${saveMode!=='load'?saveStatus:null}
    </dialog>
    <dialog ref=${confirmDialog} class=${[question?.graduation?'graduation-ceremony':'',themeMode!=='pop'&&(homeVisible||playersVisible)?'ds-dark':''].filter(Boolean).join(' ')||undefined} aria-label=${question?.graduation?'卒業式':'操作の確認'} onCancel=${e => { e.preventDefault(); answer(false); }}>
      ${question?.graduation?html`<${GraduationCeremony} state=${question.graduation} onAnswer=${answer}/>`:question?.choices?html`<h2>操作の確認</h2><p>${question.text}</p><div class="actions">${question.choices.map(c=>html`<button class=${c.primary?'primary':undefined} disabled=${c.disabled} onClick=${() => answer(c.value)}>${c.label}</button>`)}</div>`:html`<h2>操作の確認</h2><p>${question?.text}</p><div class="actions"><button onClick=${() => answer(false)}>キャンセル</button><button class="primary" onClick=${() => answer(true)}>続ける</button></div>`}
    </dialog></${EmblemContext.Provider}></${PlayerTypeContext.Provider}>`;
}
{const a=readAppearance();applyAppearance(document.documentElement,a.mode,a.custom);} // 描画の前に適用（ちらつき防止）
const root = document.getElementById('app');
root.replaceChildren();
render(html`<${App} />`, root);

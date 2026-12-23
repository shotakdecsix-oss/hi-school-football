import {MatchPresetPicker} from './formationPreview.js';
import {MatchHud} from './matchHud.js';
import {ScreenHelp} from './coachHelp.js';
import {LineIcon} from './lineIcon.js';
import {TacticControls,LineupEditor,TenPlayerZones} from './tactics.js';
import {LATE_SUGGEST_KEY,lateGameTick,lateGameDue,applyLateChoice,lateNotice,lateRemainingMinutes,LatePopup} from './lateGame.js';
import {useContext,html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {COMBOS} from '../data/combos.js';
import {ENGINE_VERSION,PHASE} from '../engine/consts.js';
import {baseSetup,slotPositions,replayInput,hasStartingEleven} from '../sim/friendly.js';
import {styleFamFor} from './styleFamiliarity.js';
import {commentary,HZ,EVENT,manOfTheMatch} from '../sim/matchSession.js';
import {hashStr} from '../engine/core/rng.js';
import {Portrait} from './portrait.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {dateLabel} from '../sim/clock.js';
import {pitchSvg,VIEWBOX} from '../render/view2d.js';
import {attackSign,attackSvg} from '../render/attackdir.js';
import {dueMatch,nextOwnMatch,eligibleFor,prepareOfficial,opponentId,roundLabel} from '../sim/competitions.js';
import {schoolDisplayName} from '../sim/coach.js';
import {MatchStrength} from './matchStrength.js';
import {PersonalInstructions,traitName} from './personalInstr.js';
import {Pitch3D} from './match3d.js';
import {EmblemContext} from './emblem.js';
import {CUT_MAX_SPEED,faceOf,weaponCuts,extremeCut,incidentCuts} from './cutIn.js';
import {WeatherForecast} from './weatherForecast.js';
import {fixtureWeather} from '../sim/competitions.js';
import {OpponentInfo} from './opponentInfo.js';
import {CandidateFacts} from './substitutions.js';
import {SetPieces} from './matchPlans.js';
import {FitnessPlanning} from './fitnessPlanning.js';
import {FatigueWarning} from './fatigueWarning.js';
import {usePreference} from './preferences.js';
import {MatchFitness} from './matchFitness.js';
import {FatigueBubble} from './fatigueBubble.js';
import {MatchStatsDialog,LiveStats,MatchTacticReadout} from './matchStats.js';
import {fatigueSuggestion,chaseSuggestion,FATIGUE_LIMIT,AUTO_SUB_LIMITS,AUTO_SUB_DEFAULT,reserveTiredSubs} from '../sim/fatigueSuggest.js';
import {banOf,WHY_LABEL} from '../sim/suspensions.js';
import {diagNote,diagScoutTiming} from './diag.js';
import {MatchClient} from './matchClient.js';
import {matchTimeLabel,matchClockLabel,matchClockLong,matchTargetTick,sentOffSlots,periodBreaks} from '../sim/matchClock.js';
import {competitionTitle} from './competitionTitle.js';
import {calculateToMinute} from './matchCalculation.js';
import {PkBoard} from './pkBoard.js';
import {LiveLineup,liveTactics,appliedTactics,benchName,subNotice} from './liveLineup.js';
import {substitutionReadout} from '../sim/matchReadout.js';
import {matchXg,matchInjuries,INJURY_LABEL,matchDiscipline,disciplineKey} from '../sim/matchEvents.js';
import {MatchControls,MatchStoryBand,useMatchStory} from './matchControls.js';
import {goalNotices} from './goalOverlay.js';
import {MatchFx,useFxQueue} from './matchFx.js';
import {fxScenes,chanceScene} from './matchFxScenes.js';
const BAR_SPEEDS=[1,2,5,10,0]; // 帯の速度ボタンの順送り（B114）。0 = ハイライト（見せ場だけ。sim/matchHighlights.js）
const speedLabel=n=>n===0?'ハイライト':`×${n}`;
import {NamedScore,useMatchMax,useGoalQueue,GoalOverlay,useCutQueue,CutIn,AttackBadge,PitchButtons,pitch2d,Commentary,StatsMenuButton} from './matchView.js';
import {importantMatchCue} from './importantMatch.js';
import {StakeChip} from './autumn.js';
import {ResultOverlay,resultInfo,resultCue,RESULT_ANIM_KEY,fixtureScore,ResultMark} from './resultOverlay.js';
import {matchPlayerStats} from '../sim/training.js';
import {recordedOutlook,outlookResult} from '../sim/matchOutlook.js';
import {matchReview} from '../sim/matchReview.js';
import { TabRow, HeadRow } from './bars.js';

const extremeKinds = { T: 'チームエクストリーム', C: 'スキルの組', TC: 'チームエクストリーム＋スキルの組' };
const EXTREME_WATCH_MAX_SPEED = 10;

function ExtremeRecap({ scenes, names, input, events }) {
  const rosters = input.teams.map(team => new Map([...team.players, ...team.bench].map(p => [p.id, p])));
  return html`<ul class="extreme-recap">${scenes.map(scene => {
    const combos = scene.combos.map(id => COMBOS.find(c => c.id === id)).filter(Boolean);
    return html`<li key=${`${scene.k}:${scene.n}`}>
      <strong>${matchTimeLabel(input.rules, events, scene.start)} · ${names[scene.k]} ${scene.n}回目</strong>
      <div>${extremeKinds[scene.kind]}${scene.tier ? `（段階${scene.tier}）` : ''}${scene.goal ? ' · 得点' : ''}</div>
      ${combos.length ? html`<div>${combos.map(c => `${traitName(c.a)} × ${traitName(c.b)}`).join(' ／ ')}</div>` : null}
      <div>${scene.players.map(({id}) => rosters[scene.k].get(id)?.name || id).join(' → ')}</div>
    </li>`;
  })}</ul>`;
}

function ExtremeDialog({ onClose, ...recap }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return html`<dialog ref=${dialog} aria-label="エクストリーム発動" onCancel=${onClose}>
    <div class="dialog-heading"><h2>エクストリーム発動</h2><button onClick=${onClose}>閉じる</button></div>
    <${ExtremeRecap} ...${recap}/>
  </dialog>`;
}

export function MatchSummary({state,record,colors,onClose}) {
  const ownEmblem=useContext(EmblemContext);
  const dialog=useRef(null),[statsOpen,setStatsOpen]=useState(false);
  useEffect(()=>{dialog.current.showModal();},[]);
  const input=replayInput(record),sum=record.own?.sum;
  const discipline=sum?matchDiscipline(sum.ev,record.own.stats,record.own.engine):null;
  const events=input&&sum?commentary(input,sum.ev).filter(e=>[EVENT.GOAL,EVENT.ET,EVENT.PKK].includes(e.type)||discipline.important.has(disciplineKey(e))):[];
  const mom=input&&sum?manOfTheMatch(input,sum.ev):null;
  const face=mom&&(state.persons[mom.player.id]||{name:[mom.player.name],face:{seed:hashStr(mom.player.id)},play:{cond:{form:0}}});
  const {score,penalties,outcome}=fixtureScore(record,state.ownSchool);
  const review=matchReview(sum,record.own?.engine,record.own?.stats,score,penalties);
  const outlook=state.comps[record.comp].code==='friendly'?null:recordedOutlook(input);
  const shots=sum?.st?.shots;
  const xg=sum?matchXg(sum.ev,record.own.engine):[null,null];
  const played=input&&sum?matchPlayerStats(input,sum.ev):null;
  const appearances=played?[...input.teams[0].players,...input.teams[0].bench].filter(p=>played.get(p.id)?.apps):[];
  const names = [schoolDisplayName(state, record.home), schoolDisplayName(state, record.away)];
  const engineNames = record.away===state.ownSchool ? [names[1], names[0]] : names;
  return html`<dialog ref=${dialog} class="match-summary soft-ui" aria-label="試合サマリ" onCancel=${onClose}>
    <div class="dialog-heading"><h2><${LineIcon} name="report"/> 試合サマリ</h2><button onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <p>${dateLabel(record.day)} · ${competitionTitle(state.comps[record.comp].name)}</p>
    <h3 class="fixture-score soft-card"><${ResultMark} outcome=${outcome}/> <${NamedScore} names=${engineNames} score=${score} colors=${colors} emblem=${ownEmblem}/></h3>
    ${penalties?html`<p>PK ${penalties.join(' – ')}</p>`:null}
    ${outlook?html`<p class="match-outlook"><b>${outlookResult(outlook,score,outcome)}</b> · 当日の下馬評 ${outlook.score.join('–')}前後</p>`:null}
    ${review.length?html`<section class="match-review soft-card"><h4>試合の振り返り</h4><ul>${review.map(line=>html`<li>${line}</li>`)}</ul></section>`:null}
    ${shots?html`<p>シュート ${shots.join(' – ')}</p>`:null}
    <p>xG ${xg.map(n=>n===null?'未計測':n.toFixed(2)).join(' – ')} <small>各シュートの得点見込みの合計</small></p>
    ${discipline?.rows.length?html`<section class="match-tactic-readout" aria-label="反則とカード">
      <h3>反則とカード <small>（自校 – 相手）</small></h3>
      <div>${discipline.rows.map(({label,values})=>`${label} ${values.map(n=>n??'―').join(' – ')}`).join(' ／ ')}</div>
    </section>`:null}
    ${input&&sum?html`<${MatchTacticReadout} input=${input} events=${sum.ev} ownStats=${record.own.stats?.teams?.[0]?.s}/>`:null}
    ${record.own?.stats&&input?html`<p><button onClick=${()=>setStatsOpen(true)}>詳しいデータ（走行距離・ヒートマップなど）</button></p>`:null}
    ${statsOpen?html`<${MatchStatsDialog} stats=${record.own.stats} input=${input} names=${engineNames} persons=${state.persons} onClose=${()=>setStatsOpen(false)}/>`:null}
    ${mom?html`<div class="match-award"><${Portrait} player=${face}/><div><b>MOM · <${PlayerLabel} player=${state.persons[mom.player.id]||mom.player} name=${`${mom.player.no} ${mom.player.name}`} grade=${true}/></b><p>${mom.team===0?'自校':'相手'} · ${slotPositions(input.teams[mom.team].formation,input.teams[mom.team].shape)[mom.slot]} · ${mom.goals}得点 ${mom.assists}アシスト ${mom.saves}セーブ ${mom.shots}シュート</p></div></div>`:sum?html`<p>MOM：記録なし</p>`:null}
    ${events.length?html`<ul>${events.map(e=>html`<li>${matchTimeLabel(input.rules,sum.ev,e.t)} ${e.text}${discipline.beforeGoal.has(disciplineKey(e))?'（得点直前）':''}</li>`)}</ul>`:!sum?html`<p>この試合の詳しい記録はありません。</p>`:null}
    ${input && record.own?.extreme?.length ? html`<details><summary>エクストリーム発動（${record.own.extreme.length}件）</summary><${ExtremeRecap} scenes=${record.own.extreme} names=${engineNames} input=${input} events=${sum.ev}/></details>` : null}
    ${appearances.length?html`<details><summary>自校の出場記録（${appearances.length}人）</summary><ul>${appearances.map(p=>html`<li>${p.no} ${p.name} · ${played.get(p.id).min}分</li>`)}</ul></details>`:null}
  </dialog>`;
}
const MATCH_TAB_ICONS={相手:'team',スタメン:'player',体調:'pulse',当日指示:'instr',セットプレー:'tech',個人指示:'target'};
export function MatchesHub({state,busy,onStart,onSchedule,fixtureId:chosen,compact=false,tools=null,advance=null}) {
  const fixture=state.matches[chosen]&&!state.matches[chosen].res?state.matches[chosen]:dueMatch(state)||nextOwnMatch(state);
  const eligible=eligibleFor(state,fixture),[setup,setSetup]=useState(()=>baseSetup(state,eligible)),[tab,setTab]=useState(fixture?.day<=state.clock.day?'スタメン':'相手'),[notice,setNotice]=useState('');
  const practice=fixture&&state.comps[fixture.comp].code==='friendly',ready=fixture&&fixture.day<=state.clock.day;
  const complete=hasStartingEleven(setup.selection);
  const [barOpen,setBarOpen]=useState(true);
  const suspended=fixture?Object.keys(state.archive.discipline?.ban||{}).filter(id=>state.persons[id]&&banOf(state,id,fixture.comp)).map(id=>({name:state.persons[id].name.join(' '),why:WHY_LABEL[banOf(state,id,fixture.comp).why]})):[];
  const hs=!state.national;
  const susNote=!hs&&tab==='スタメン'&&suspended.length?html`<p class="suspension-notice" role="status">出場停止: ${suspended.map(x=>`${x.name}（${x.why}）`).join('、')}</p>`:null;
  // 高校の見出し: 大会名・回戦・相手・日付と、始めるボタン1つ。当日の試合がない日は日送りを置く
  const comp=fixture&&state.comps[fixture.comp];
  const title=!fixture?'次の試合は未定です':[practice?'練習試合':competitionTitle(comp.name),practice?null:comp.kind==='league'?`第${fixture.round}節`:roundLabel(comp,fixture.round),`vs ${schoolDisplayName(state,opponentId(state,fixture))}`,dateLabel(fixture.day)].filter(Boolean).join('・');
  const [choosing,setChoosing]=useState(false);
  function start(viewMode){try{const confirmed={...setup,selection:setup.selection.filter(Boolean)};const session=prepareOfficial(state,confirmed,fixture.id);session.practice=!!practice;session.viewMode=viewMode;session.preMatchCue=importantMatchCue(state,fixture);session.resultInfo=practice?null:resultInfo(state,fixture,confirmed.selection);onStart(session,confirmed);}catch(e){setNotice(e.message);}}
  // 高校は、始める前に観戦・ハイライト・結果だけを選ぶ（B236）
  const startButton=html`<button class="primary start-match" disabled=${busy||!ready||!complete} onClick=${()=>hs?setChoosing(true):start()}>${hs?'試合を始める':practice?'練習試合を始める':'公式戦を始める'}</button>`;
  const tabItems=['相手','スタメン','体調','当日指示','セットプレー','個人指示'].map(t=>({id:t,label:html`<${LineIcon} name=${MATCH_TAB_ICONS[t]}/> ${t}`}));
  // 高校のスタメンは、見出しとタブを出した状態で始める（SHO 2026-12-23）。閉じるとピッチが広くなり、開始ボタンは右の列に出る
  const folding=hs&&tab==='スタメン',closed=folding&&!barOpen;
  const fold=folding?{closed,onToggle:()=>setBarOpen(!barOpen),primary:ready||dueMatch(state)?startButton:null}:null;
  return html`<main class=${`coach-screen match-preparation soft-ui${compact?' with-top':''}${hs?' hs-prematch':''}`}>${closed?null:hs?html`<${HeadRow} class="hs-head" right=${html`<${ScreenHelp} topic="試合"/>${tools}`} main=${html`${ready||dueMatch(state)?startButton:null}${advance}`}><h1 title=${title}>${title}</h1><${StakeChip} state=${state} fixture=${fixture}/></${HeadRow}><${TabRow} current=${tab} onSelect=${setTab} items=${tabItems}/>`:html`<${TabRow} current=${tab} onSelect=${setTab} items=${tabItems}><${ScreenHelp} topic="試合"/>${startButton}</${TabRow}>`}<div class="screen-body">
    ${susNote}
    ${tab==='スタメン'?html`<${LineupEditor} lead=${html`<${MatchPresetPicker} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`} state=${state} setup=${setup} onChange=${setSetup} busy=${busy} eligible=${eligible} matchDay=${true} compactPitch=${true} badge=${html`<${FatigueWarning} state=${state} setup=${setup} eligible=${eligible} busy=${busy} onChange=${setSetup}/>`} suspended=${hs?suspended:null} fold=${fold}/>`:tab==='体調'?html`<${FitnessPlanning} state=${state} setup=${setup}/>`:tab==='10人配置'?html`<${TenPlayerZones} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='セットプレー'?html`<${SetPieces} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='個人指示'?html`<${PersonalInstructions} state=${state} setup=${setup} disabled=${busy} onChange=${setSetup}/>`:tab==='当日指示'?html`<${TacticControls} value=${setup.tactics} disabled=${busy} onChange=${tactics=>setSetup({...setup,tactics})} fam=${styleFamFor(state,setup)}/>`:fixture?html`<section class="opponent-preview soft-card"><div><span class="eyebrow"><${LineIcon} name="cups"/> ${practice?'PRACTICE MATCH':'OFFICIAL MATCH'}</span><h2>${schoolDisplayName(state,opponentId(state,fixture))}</h2><p>${dateLabel(fixture.day)} · ${competitionTitle(state.comps[fixture.comp].name)}</p><strong>${ready?'今日の試合':`あと${fixture.day-state.clock.day}日`}</strong><p>${fixture.rules.half}分ハーフ ${fixture.rules.ko?'延長・PKは大会規定による':'引き分けあり'}</p><${WeatherForecast} weather=${fixtureWeather(state,fixture)}/><small>当日の変更はこの試合だけ。ベース設定は「戦術」で保存します。</small></div><${MatchStrength} state=${state} fixture=${fixture} setup=${setup}/><${OpponentInfo} state=${state} fixture=${fixture} setup=${setup}/></section>`:html`<section class="empty-state"><h2>次の試合は未定です</h2><p>大会・日程で予定と練習試合の頻度を確認できます。</p><button onClick=${onSchedule}>大会・日程へ</button></section>`}
    <p class="inline-notice" role="status">${complete?notice:'試合を始めるにはスタメン11人を選んでください'}</p></div>${choosing?html`<${ViewModeDialog} important=${!!importantMatchCue(state,fixture)} busy=${busy} onChoose=${mode=>{setChoosing(false);start(mode);}} onClose=${()=>setChoosing(false)}/>`:null}</main>`;
}

// 試合の見方（B236）。おすすめ（主ボタンの色）は、大事な試合なら観戦、ほかはハイライト。試合の結果はどれを選んでも同じ
const VIEW_MODES=[['watch','speed','観戦','約10分'],['highlight','highlight','ハイライト','約3分'],['result','finish','結果だけ','すぐ']];
const VIEW_MODE_KEY='match.viewMode',SKIP_DULL_KEY='match.skipDull';
const viewModeOptions={valid:v=>VIEW_MODES.some(m=>m[0]===v)};
function ViewModeDialog({important,busy,onChoose,onClose}) {
  const dialog=useRef(null),recommended=important?'watch':'highlight';
  const [,setMode]=usePreference(VIEW_MODE_KEY,'watch',viewModeOptions),[skip,setSkip]=usePreference(SKIP_DULL_KEY,true,{valid:v=>typeof v==='boolean'});
  useEffect(()=>{dialog.current.showModal();},[]);
  return html`<dialog ref=${dialog} class="view-mode-dialog soft-ui" aria-label="試合の見方" onCancel=${onClose}>
    <div class="dialog-heading"><h2>試合の見方</h2><button onClick=${onClose}>閉じる</button></div>
    <div class="view-mode-choices">${VIEW_MODES.map(([id,icon,label,time])=>html`<button key=${id} class=${id===recommended?'primary':''} disabled=${busy} onClick=${()=>{setMode(id);onChoose(id);}}><${LineIcon} name=${icon}/> ${label}<small>${id==='watch'&&!skip?'約20分':time}</small></button>`)}</div>
    <label class="stop-row"><input type="checkbox" checked=${!skip} onChange=${e=>setSkip(!e.currentTarget.checked)}/>観戦で全部見る（止まった時間と中盤も）</label>
  </dialog>`;
}

const LIVE_MS = 180000; // 公式戦の途中保存: 開始時・交代や指示のたび・あとは約3分おき（実時間）
// 計算中の自動交代の設定（終了まで・指定分の確認ダイアログ内）。説明は「？」へ
export const AutoSubSelect=({value,onChange})=>html`<div class="auto-sub"><label><${LineIcon} name="transfer"/>体力で自動交代 <select value=${String(value)} onChange=${e=>onChange(Number(e.currentTarget.value))}>${AUTO_SUB_LIMITS.map(v=>html`<option value=${String(v)}>${v?`${Math.round(v*100)}%未満`:'オフ'}</option>`)}</select></label><details class="auto-sub-help"><summary aria-label="自動交代の説明">？</summary><p>計算の間だけ、体力がこの値を切った自校の選手を、次の中断で替えます。控えは、その位置の適性が10以上の選手を適性の高い順（同じなら能力の高い順）に選びます。当てはまる控えがいなければ替えません。交代で入った選手は替えません。後半から。交代の人数・機会の規定は守ります。観戦中は今までどおり提案だけです。退場・負傷の交代は設定に関係なく自動です。</p></details></div>`;
export function MatchScreen({ session, record, persons, ratings, onFinish, onClose, onLive, spectator = false, grades }) {
  const ownEmblem=useContext(EmblemContext),emblem=spectator?null:ownEmblem;
  const replay = !!record, readOnly = replay || spectator;
  const names=[session.homeName||'自校',session.awayName==='練習相手（仮）'?'練習相手':session.awayName||'相手'];
  const matchDay = record?.day ?? session.fixtureDay ?? session.day; // 公式戦の日付は、保存した日程と揃える。
  const rules = session.input.rules, maxMinute = 2 * (rules.half + rules.et);
  const [view, setView] = useState(null), [running, setRunning] = useState(false), [busy, setBusy] = useState(true);
  const runningRef = useRef(false), rpWas = useRef(false); runningRef.current = running;
  const onReplay = on => { if (on) { rpWas.current = runningRef.current; setRunning(false); } else if (rpWas.current) { rpWas.current = false; setRunning(true); } }; // 3Dのリプレイ中は試合を止める
  const [attempt, setAttempt] = useState(0), [error, setError] = useState(''), [status, setStatus] = useState(replay ? '記録を照合中…' : 'キックオフの準備中…');
  const [savedViewMode]=usePreference(VIEW_MODE_KEY,'watch',viewModeOptions),viewMode=session.viewMode??savedViewMode;
  const [skipDull,setSkipDull]=usePreference(SKIP_DULL_KEY,true,{valid:v=>typeof v==='boolean'}),lastStep=useRef(0),resultRun=useRef(false);
  const [speed, setSpeed] = useState(()=>readOnly?2:viewMode==='highlight'?0:5), [stops, setStops] = useState(() => spectator ? {} : { [EVENT.HALF]: true });
  const [autoZone,setAutoZone]=useState(false),[lineup,setLineup]=useState(null),seenReds=useRef(new Set());
  const [extremeOpen, setExtremeOpen] = useState(false);
  const [statsOpen,setStatsOpen]=useState(false),[dismissed,setDismissed]=useState({}),[calc,setCalc]=useState(false); // 体力交代の提案を「あとで」にした選手（id→tick）・「終了まで計算」中
  const [banner,setBanner]=useState(''),seenBreaks=useRef(new Set());
  const [goalQueue,setGoalQueue]=useGoalQueue(),seenEvents=useRef(0),skipping=useRef(false);
  const [cutQueue,setCutQueue]=useCutQueue(),cutExtreme=useRef({}); // 見せ場の帯（B77）
  // 試合演出（派手版）: キックオフ・決定機・得点・失点・警告・退場・交代・ハーフタイム・終了。表示だけで試合は止めない
  const fx=useFxQueue(),fxSeen=useRef(new Set()),fxDone=useRef(false);
  const fxOnce=key=>{if(fxSeen.current.has(key))return false;fxSeen.current.add(key);return true;};
  const incidentShowing=speed<=CUT_MAX_SPEED&&(cutQueue.some(c=>c.mark)||fx.queue.some(s=>s.kind==='red'&&s.team===0||s.kind==='sub'&&s.team===0)); // 退場・負傷・自校の交代の演出の間は、配置・負傷交代の画面を出さない（重ならないように。0.8秒ずつ）
  const [redReplay,setRedReplay]=useState(-1); // 退場の場面の3Dスロー再生（B96。退場の時刻。-1=なし。見たら -1）
  const {story,storyEnabled,setStoryEnabled}=useMatchStory(view);
  const [resultAnim]=usePreference(RESULT_ANIM_KEY,true,{valid:v=>typeof v==='boolean'}),[resultShown,setResultShown]=useState(null),resultSeen=useRef(false);
  const [preMatchCue,setPreMatchCue]=useState(()=>replay?null:session.preMatchCue);
  const [injurySlot,setInjurySlot]=useState(null),[injuryOptions,setInjuryOptions]=useState([]),seenInjuries=useRef(new Set());
  const [atk,setAtk]=usePreference('match.attack','on',{valid:v=>v==='on'||v==='off'}),atkArrow=useRef(null); // 自校の攻める向きの表示
  const [autoWatch,setAutoWatch]=useState(true),[chanceSpeed,setChanceSpeed]=useState(2),[preferred3d,setMode3d]=usePreference('match.3d',true,{persist:!spectator,legacy:'fb3d:on',parse:v=>v==='1'?true:v==='0'?false:null,valid:v=>typeof v==='boolean'});
  const [fallback,setFallback]=useState(false),mode3d=preferred3d&&!fallback;
  const [minute, setMinute] = useState(''), [panel, setPanel] = useState('実況');
  const calculationDialog = useRef(null), finishDialog = useRef(null), calculatedAt = useRef(null);
  const [autoLimit,setAutoLimit]=usePreference('match.autoSub',AUTO_SUB_DEFAULT,{valid:v=>AUTO_SUB_LIMITS.includes(v)}),[autoMade,setAutoMade]=useState([]); // 計算中の自動交代（体力しきい値。0=オフ。端末設定）と、その計算で予約した交代
  const {max,setMax,side,setSide,bare,blankTap,toggleMax} = useMatchMax();
  const [loopBusy, setLoopBusy] = useState(false), [, setRev] = useState(0), loopRef = useRef(false), runRef = useRef(false);
  const [lateOn]=usePreference(LATE_SUGGEST_KEY,true,{valid:v=>typeof v==='boolean'}),[latePop,setLatePop]=useState(false),lateShown=useRef(false),latePre=useRef(null),lateApplied=useRef(null); // 終盤の戦い方（提案は1回だけ）
  const [saved, setSaved] = useState(replay);
  const recovering = useRef(false), client = useRef(null), mounted = useRef(false), locked = useRef(true), latest = useRef(null);
  const liveMark = useRef(null), resumeOnReturn = useRef(false);
  function display(v, celebrate = false) {
    latest.current = v; setView(v);
    if (onLive && session.official && !session.practice && !replay && !v.finished) {
      const n = v.input?.changes?.length ?? 0, now = Date.now(), mark = liveMark.current;
      if (!mark || mark.n !== n || now - mark.at >= LIVE_MS) { liveMark.current = { n, at: now }; onLive({ fixture: session.id, input: v.input, t: v.frame.t, day: matchDay }); }
    }
    diagScoutTiming(v.scoutTiming);
    if (v.interventionError) { setError(v.interventionError); setRunning(false); }
    if (celebrate && !skipping.current) {
      // 得点・失点などは試合演出（matchFx）へ。PK戦の1本ずつは今までどおりの表示
      const kicks = goalNotices(v.input, v.events, seenEvents.current, v.frame.t).filter(g => g.kind === 'pk');
      if (kicks.length) setGoalQueue(q => [...q, ...kicks]);
      const showCuts = !spectator && speed <= CUT_MAX_SPEED;
      const scenes = fxScenes({input: v.input, events: v.events, from: seenEvents.current, tick: v.frame.t, persons, names, spectator})
        .filter(c => c.kind === 'goal' || c.kind === 'concede' || showCuts);
      const chance = showCuts && v.coming && fxOnce(`chance:${v.coming[0]}`) ? chanceScene({input: v.input, events: v.events, coming: v.coming, persons, names}) : null;
      if (chance) scenes.unshift(chance);
      const halfAt = v.events.findIndex(e => e[1] === EVENT.HALF && e[0] <= v.frame.t);
      if (halfAt >= seenEvents.current && halfAt >= 0 && !v.finished && fxOnce('ht')) scenes.push({kind: 'ht', t: v.frame.t, score: v.frame.score.slice(), shots: v.shots.slice()});
      if (v.finished && !fxDone.current) {
        const [a, b] = v.frame.score, pk = v.events.some(e => e[1] === EVENT.PK) ? v.frame.pk.slice() : null, d = a - b || (pk ? pk[0] - pk[1] : 0);
        scenes.push({kind: 'ft', t: v.frame.t, score: [a, b], pk, shots: v.shots.slice(), outcome: spectator ? null : d > 0 ? 'win' : d < 0 ? 'lose' : 'draw'});
      }
      fx.push(scenes);
      if (showCuts) {
        const cuts = weaponCuts(v.input, v.events, v.cues, persons), xt = extremeCut(cutExtreme.current, v, persons);
        if (xt) cuts.unshift(xt);
        const incidents = incidentCuts(v.input, v.events, seenEvents.current, persons); // 自校の退場・負傷交代（B96）
        cuts.push(...incidents.filter(c => c.kind === 'injury')); // 退場・交代は試合演出で出す
        const red = incidents.findLast(c => c.kind === 'red'); if (red) setRedReplay(red.t);
        if (cuts.length) setCutQueue(q => [...q, ...cuts]);
      }
    }
    if (v.finished) fxDone.current = true;
    seenEvents.current = v.events.length;
    // 終盤の戦い方の帯: 指示は次の中断で反映されるので、反映されたときに出す（計算で飛ばした分・記録再生は出さない）
    if (!readOnly && v.frame) {
      const late = appliedTactics(v).late ?? 0;
      if (lateApplied.current !== null && late !== lateApplied.current && !v.finished && !skipping.current) setBanner(lateNotice(['stay','closing','power'][late]));
      lateApplied.current = late;
    }
    const freshInjury=v.events.find(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===1&&e[0]>=v.frame.t-1&&!seenInjuries.current.has(e[0]+':'+e[3]));
    if(freshInjury&&!readOnly){
      seenInjuries.current.add(freshInjury[0]+':'+freshInjury[3]);
      if(!skipping.current){setRunning(false);setMax(false);setInjurySlot(freshInjury[3]);}
    }
    const breaks=periodBreaks(v.events,v.frame.t).filter(b=>!seenBreaks.current.has(b[0]));
    breaks.forEach(b=>seenBreaks.current.add(b[0]));
    if(breaks.length&&!v.finished&&!skipping.current)setBanner(breaks[breaks.length-1][1]);
    const reds=sentOffSlots(v.events,v.frame.t),fresh=reds.filter(slot=>!seenReds.current.has(slot));
    reds.forEach(slot=>seenReds.current.add(slot));
    if(!readOnly&&!v.finished&&!skipping.current&&v.frame.half!==5&&fresh.length){
      setRunning(false);setMax(false);
      if(reds.length===1&&reds[0]>0)setAutoZone(true);
    }
  }
  useEffect(()=>{if(!view||readOnly||calc||latePop||view.frame.t===calculatedAt.current)return;if(lateGameDue({rules,frame:view.frame,enabled:lateOn,live:true,shown:lateShown.current,finished:view.finished})){lateShown.current=true;setRunning(false);setLatePop(true);}},[view?.frame.t]);
  useEffect(()=>{if(!banner)return;const t=setTimeout(()=>setBanner(''),3500);return()=>clearTimeout(t);},[banner]);
  useEffect(()=>{
    if(spectator)return;
    if(!view?.finished||resultSeen.current||replay||record||!resultAnim)return;
    resultSeen.current=true;
    const cue=resultCue(session.resultInfo,view.frame.score,view.frame.pk);
    if(cue)setResultShown(cue);
  },[view?.finished]);
  useEffect(()=>{if(!preMatchCue)return;const t=setTimeout(()=>setPreMatchCue(null),3500);return()=>clearTimeout(t);},[preMatchCue]);
  useEffect(()=>{if(running)setPreMatchCue(null);},[running]);
  // キックオフ: 前半・後半の動き出しで1回（途中から戻ったときは出さない）
  useEffect(()=>{
    if(!running||!view||replay)return;
    const half=view.frame.half,start=half===1?0:half===2?view.events.find(e=>e[1]===EVENT.HALF)?.[0]:undefined;
    if(start!==undefined&&view.frame.t-start<200&&fxOnce(`ko:${half}`))fx.push([{kind:'kickoff',half,t:view.frame.t}]);
  },[running,view?.frame.half]);
  useEffect(()=>{if(injurySlot===null||!client.current)return;let active=true;client.current.send('injuryOptions',{slot:injurySlot}).then(v=>{if(active)setInjuryOptions(v);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[injurySlot]);
  async function request(type, args, text = '', celebrate = false) {
    if (locked.current) return null;
    locked.current = true; setBusy(true); setError(''); loopRef.current = !!celebrate; setLoopBusy(!!celebrate); // celebrate=true は観戦の進行（自動の繰り返し）の要求
    try { const v = typeof type==='function' ? await type() : await client.current.send(type, args); if (mounted.current) { display(v, celebrate); const said = type==='lineup'&&args.action==='sub'&&v.frame ? subNotice(v,args.args) : text; if (said && !v.pendingActions) setStatus(said); } return v; }
    catch (e) { if (e.dead && mounted.current) { await recover(); } else if (mounted.current) { setError(e.message); setRunning(false); } return null; }
    finally { locked.current = false; loopRef.current = false; if (mounted.current) { setBusy(false); setLoopBusy(false); } }
  }
  // 他のアプリへ移っている間に iOS が Worker を止めた・終了させたとき: 最後に見えていた試合の記録（最初の入力＋changes）から作り直し、同じ時刻まで進める。結果・進行は変わらない（決定性）。保存データは書き換えない。
  async function recover() {
    const last = latest.current; if (!last || replay || recovering.current) return;
    const wasRunning = runRef.current || resumeOnReturn.current; // 戻った直後に「再開」を押していたら、作り直したあとも続ける
    recovering.current = true; setRunning(false); setStatus('復帰しています…');
    try {
      client.current?.close(); client.current = new MatchClient();
      await client.current.send('start', { input: last.input, day: matchDay });
      let v = last.frame.t > 0 ? await client.current.send('advance', { until: last.frame.t, stops: {} }) : last;
      for (const [action, args] of Object.entries(last.lineupQueue ?? {})) {
        v = await client.current.send('lineup', { action, args: action === 'tactics' ? { tactics: args } : args });
      }
      if (mounted.current) { if (v) display(v); setError(''); if (wasRunning) { setRunning(true); setStatus('復帰しました。観戦を続けます'); } else setStatus('復帰しました。「再開」で続けられます'); }
    } catch (e) { if (mounted.current) setError('試合を復帰できませんでした。画面を閉じて開き直してください：' + e.message); }
    finally { recovering.current = false; locked.current = false; if (mounted.current) setBusy(false); }
  }
  // 戻ってきたとき（visible）に Worker が生きているか確かめる。返事がなければ作り直す。応答待ちの印（locked・busy）は残さない。
  async function checkAlive() {
    if (!client.current || recovering.current || replay) return;
    try { await client.current.send('ping', {}, 4000); }
    catch (e) { if (mounted.current && !recovering.current) { client.current.fail('復帰します'); await recover(); } }
  }
  useEffect(() => {
    mounted.current = true;
    async function start() {
      try {
        if (replay && record.own.engine !== ENGINE_VERSION) { setMax(false); setStatus('エンジンの版が違うため、結果の要約だけ表示します。'); return; }
        client.current = new MatchClient();
        let v = await client.current.send('start', { input: session.input, day: matchDay });
        if (replay) {
          await client.current.send('advance', { until: Infinity, stops: {} });
          const result = await client.current.send('result');
          if (result.check !== record.own.check) { setMax(false); setStatus('記録のチェック値が一致しないため、結果の要約だけ表示します。'); return; }
          v = await client.current.send('start', { input: session.input, day: matchDay });
        }
        // 公式戦の途中保存から戻るとき: 保存した時刻まで同じ入力・同じ変更で進め直す（決定性。recover と同じ手順）。
        const resumeAt = !replay && session.resumeAt > 0 ? session.resumeAt : 0;
        if (resumeAt) v = await client.current.send('advance', { until: resumeAt, stops: {} });
        if (mounted.current) { display(v); if (spectator && !document.hidden) setRunning(true); setStatus(spectator ? '観戦中' : replay ? '照合一致。記録した試合を再生できます。' : resumeAt ? '前回の途中から戻りました。「再開」で続けます。' : '準備できました。「再開」でキックオフ。'); }
      } catch (e) { if (mounted.current) { if(spectator)setMax(false); setError(e.message); } }
      finally { locked.current = false; if (mounted.current) setBusy(false); }
    }
    start();
    return () => { mounted.current = false; client.current?.close(); };
  }, [attempt]);
  useEffect(() => {
    if (!running || busy || !view || view.finished) return;
    const timer = setTimeout(async () => {
      const t = view.frame.t, target = minute !== '' ? matchTargetTick(rules,view.frame,+minute) : Infinity;
      const lateT=!readOnly&&lateOn&&!lateShown.current&&!calc?lateGameTick(rules,view.frame):null, stopT=lateT!==null&&lateT>t?Math.min(target,lateT):target; // 提案の時刻で止める
      const until = Math.min(t + Math.max(1, Math.round(speed * HZ / 20)), stopT > t ? stopT : Infinity);
      const liveStops={...stops,ownRed:!readOnly,ownInjury:!readOnly};
      const observe = speed <= EXTREME_WATCH_MAX_SPEED;
      const skip = !readOnly && skipDull;
      lastStep.current = performance.now();
      const v = speed===0?await request('watch',{highlight:true,target:stopT,stops:liveStops,trail:mode3d?16:0,observe},'',true):autoWatch?await request('watch',{speed,chanceSpeed,target:stopT,stops:liveStops,trail:mode3d?16:0,observe,skip},'',true):await request('advance', { until, stops:liveStops, trail:mode3d?16:0,observe,skip },'',true);
      if (v && (v.stopped || v.finished || v.frame.t === target || v.frame.t === stopT)) {
        setRunning(false); setStatus(v.finished ? '試合終了' : v.stopped === EVENT.CARD ? '自校の選手が退場しました。フィールドプレーヤー1人の退場時は配置を変更できます。' : v.stopped === EVENT.HALF ? 'ハーフタイム。交代・指示を変更できます。' : '区切りで停止しました。');
        if (v.frame.t === target) setMinute('');
      }
    }, speed ? Math.max(0, 50 - (performance.now() - lastStep.current)) : 50); // 観戦は1回50ms。計算と描画にかかった分は待ちから引く（端末が遅くても見る時間が延びにくい）
    return () => clearTimeout(timer);
    // ハイライトの先読み中は試合時計が進まない。応答ごとに次の処理を予約する。
  }, [running, busy, view, speed, stops, minute, autoWatch, chanceSpeed, skipDull]);
  useEffect(() => { runRef.current = running; if (running) setRedReplay(-1); }, [running]); // 退場のスロー再生は止まっている間だけ（再開したら出さない）
  useEffect(() => {
    const pause = () => { if (runRef.current) resumeOnReturn.current = true; setRunning(false); }; // 他のアプリへ移る前に進行中だったら、戻ったあとそのまま続ける
    let wd = 0;
    // 復帰（visible・pageshow・focus・resume）: 画面の一時状態を戻す（全面の演出・開いたメニュー）・表示を内部状態から作り直す・Worker の生死を確かめる。
    // 進行の要求が返事待ちのまま残っているとき（バックグラウンドで止まった）は、3.5秒待って返らなければ記録から作り直す。それまでも「再開」は押せる。
    const back = kind => () => {
      if (document.hidden) return;
      setGoalQueue([]); setCutQueue([]); fx.clear(); setPreMatchCue(null); setBanner(''); setBarMenu(false); setRev(n => n + 1);
      diagNote(`${kind}: 返事待ち=${locked.current ? (loopRef.current ? '進行' : 'その他') : 'なし'}`);
      const again = resumeOnReturn.current; resumeOnReturn.current = false;
      checkAlive().then(() => { if (again && mounted.current && !recovering.current && !latest.current?.finished && !document.hidden) setRunning(true); });
      clearTimeout(wd);
      if (locked.current && loopRef.current) wd = setTimeout(() => { if (mounted.current && locked.current && loopRef.current && !recovering.current && !document.hidden) { diagNote('進行の返事が戻らず作り直し'); client.current?.fail('復帰します'); } }, 3500);
    };
    const bv = back('visible'), bp = back('pageshow'), bf = back('focus'), br = back('resume');
    document.addEventListener('visibilitychange', pause); window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', bv); window.addEventListener('pageshow', bp); window.addEventListener('focus', bf); document.addEventListener('resume', br);
    return () => { clearTimeout(wd); document.removeEventListener('visibilitychange', pause); window.removeEventListener('blur', pause); document.removeEventListener('visibilitychange', bv); window.removeEventListener('pageshow', bp); window.removeEventListener('focus', bf); document.removeEventListener('resume', br); };
  }, []);
  async function finishCalculation(target = null, autoSubs = true) {
    if(locked.current||!latest.current||latest.current.finished)return;
    setPreMatchCue(null);
    skipping.current = true; setGoalQueue([]); setCutQueue([]); fx.clear(); setBanner(''); setRedReplay(-1);
    setRunning(false); setCalc(true); setStatus(target===null?'終了まで計算中…':`${target}分まで計算中…`);
    try {
      // 途中の退場・負傷交代は「終了まで」と同じ自動処理。
      // 自動交代（自校のみ・体力しきい値）: 区切りごとにしきい値を切った選手を控えの最上位へ予約。予約は input.changes に残る。
      const made=[],check=autoSubs&&!readOnly&&autoLimit>0?async cur=>{const r=await reserveTiredSubs(cur,{persons,limit:autoLimit,sub:(slot,bench)=>client.current.send('sub',{slot,bench})});made.push(...r.made);return r.view;}:null;
      setAutoMade([]);
      const v = await request(async()=>{
        const result=await calculateToMinute(latest.current,rules,target,args=>client.current.send('advance',args),check);
        calculatedAt.current=result.frame.t;
        return result;
      });
      if(v)setStatus(v.finished?'試合終了':`${target}分で停止しました`);
      if(mounted.current)setAutoMade(made);
    } finally { skipping.current=false; setCalc(false); }
  }
  // 「結果だけ」（B236）: 始めたらそのまま終了まで計算する。自動交代はしない（何も操作せずに観戦したときと同じ結果にする）
  useEffect(()=>{if(session.viewMode!=='result'||readOnly||resultRun.current||!view||busy)return;resultRun.current=true;setMax(false);finishCalculation(null,false);},[view,busy]);
  async function saveResult() {
    const result = await request('result');
    if (!result) return;
    setBusy(true); locked.current = true;
    try { await onFinish(result); setSaved(true); setStatus('試合結果を自動保存しました'); }
    catch (e) { setError(`保存できませんでした。もう一度「結果を保存」を押してください：${e.message}`); }
    finally { locked.current = false; setBusy(false); }
  }
  const savedEvents = record?.own?.sum?.ev;
  const f = view?.frame, commentaryEvents = view?.events ?? savedEvents ?? [];
  const log = commentary(view?.input ?? session.input, commentaryEvents, { shotXg: false, names: spectator ? names : undefined });
  const calculationMinutes=f&&!view.finished&&f.half!==5
    ? [...new Set([...Array.from({length:Math.floor(maxMinute/5)},(_,i)=>(i+1)*5),rules.half,maxMinute])].sort((a,b)=>a-b).filter(n=>matchTargetTick(rules,f,n)>f.t) : [];
  function openCalculation() {
    setRunning(false);
    calculationDialog.current.showModal();
  }
  const shots = view?.shots ?? record?.own?.sum?.st?.shots ?? [0, 0];
  const savedResult = record ? fixtureScore(record,record.own.selfAway?record.away:record.home) : null;
  const score = f?.score || savedResult?.score || [0,0];
  const [barMenu,setBarMenu]=useState(false),[finAsk,setFinAsk]=useState(false); // 帯の ⏭終了まで: 1回目で確認・3秒以内にもう一度で実行（B114）
  useEffect(()=>{if(!finAsk)return;const t=setTimeout(()=>setFinAsk(false),3000);return()=>clearTimeout(t);},[finAsk]);
  const cycleSpeed=()=>setSpeed(s=>BAR_SPEEDS[(BAR_SPEEDS.indexOf(s)+1)%BAR_SPEEDS.length]),tapFinish=()=>{if(!finAsk){setFinAsk(true);return;}setFinAsk(false);finishCalculation();};
  const openSide = p => { setRunning(false); setPanel(p); setSide(true); };
  const canOpenLineup = !!view && !readOnly && !view.finished && f.half !== 5 && !calc;
  // 負けているときの提案（B218）: 後半の中断を一度見たら、閉じる・交代する・選手の画面を開くまで出し続ける（中断は短いので、その間だけだと押せない）。
  const [chaseClosed,setChaseClosed]=useState(0),chaseSeen=useRef(false);
  const deficit = f ? f.score[1] - f.score[0] : 0;
  if (deficit <= 0) { chaseSeen.current = false; if (chaseClosed) setChaseClosed(0); }
  else if (f.half >= 2 && f.half !== 5 && (f.phase === PHASE.PAUSE || view.events.some(e => e[0] === f.t && e[1] === EVENT.HALF))) chaseSeen.current = true; // ハーフタイムの笛の直後も中断に数える
  function openLineup(slot) {
    if (!canOpenLineup) return;
    if (chaseSeen.current) setChaseClosed(deficit);
    rpWas.current = false; resumeOnReturn.current = false; setRunning(false);
    setLineup({ tab:'players', slot });
  }
  const editing = lineup ?? (autoZone && !incidentShowing ? { tab:'zones' } : null);
  function closeLineup(resume = false) {
    setLineup(null); setAutoZone(false);
    setRunning(resume); setStatus(resume ? '観戦中' : '停止しました');
  }
  // 体力交代の提案: 観戦中だけ（記録再生・終了まで計算・PK戦・交代画面や各ダイアログを開いている間は出さない）。体力が 50% 未満の選手がいるときだけ判定する。
  const canSuggest = view && !readOnly && !calc && !view.finished && f.half !== 5 && !editing && !(max && side) && injurySlot === null;
  const chase = canSuggest && !latePop && chaseSeen.current ? chaseSuggestion({ input: view.input, frame: f, events: view.events, persons, dismissed, closed: chaseClosed }) : null;
  const suggestion = chase ?? (canSuggest
    && Array.from(f.sta || []).slice(0, 11).some(v => v < FATIGUE_LIMIT) ? fatigueSuggestion({ input: view.input, frame: f, events: view.events, persons, dismissed }) : null);
  const autoSelect=readOnly?null:html`<${AutoSubSelect} value=${autoLimit} onChange=${setAutoLimit}/>`;
  const autoLine=(()=>{ if(!autoMade.length||!view)return null; // 計算で替えた交代（実行済みのものだけ。何分に誰を）
    const done=autoMade.map(a=>{const e=view.events.find(e=>e[1]===EVENT.SUB&&e[2]===0&&e[3]===a.slot&&e[4]===a.bench&&e[5]===1&&e[6]!==1);return e?`${matchClockLabel(rules,view.events,e[0])} ${persons?.[a.outId]?.name??''}→${persons?.[a.inId]?.name??''}`:null;}).filter(Boolean);
    return done.length?html`<p class="auto-sub-line"><${LineIcon} name="transfer"/>自動交代: ${done.join('、')}</p>`:null; })();
  async function acceptSuggestion(s) {
    if (s.deficit) setChaseClosed(s.deficit);
    const was = running; setRunning(false);
    for (let i = 0; i < 30 && locked.current; i++) await new Promise(r => setTimeout(r, 100)); // 進行中の通信が終わるのを待つ
    const v = await request('lineup', { action:'sub', args:{slot:s.slot,bench:s.bench} }, '交代を予約しました。');
    if (v && was) { setRunning(true); setStatus('観戦中'); }
  }
  async function chooseLate(id){
    setLatePop(false);
    const r=applyLateChoice({current:liveTactics(view),pre:latePre.current,id}),was=latePop;
    if(r.changed){
      for(let i=0;i<30&&locked.current;i++)await new Promise(x=>setTimeout(x,100));
      const v=await request('lineup',{action:'tactics',args:{tactics:r.tactics}},'終盤の指示を予約しました');
      if(!v){if(was)setRunning(true);return;}
      latePre.current=r.pre;
    }
    if(was)setRunning(true);
  }
  const clock=f?matchClockLong(rules,view.events,f.t,f):'―';
  const matchTitle=competitionTitle(session.title)||'練習試合';
  const recap = view?.finished || !view ? (record?.own?.extreme ?? view?.extreme) : null;
  const recapButton = recap?.length ? html`<button onClick=${() => setExtremeOpen(true)}>エクストリーム発動</button>` : null;
  const waitingSubs = view && f && !view.finished ? substitutionReadout(view.input,f,view.events).changes.filter(c=>c.status==='pending').map(c=>benchName(view.input,c.bench)) : [];
  const pendingNotice = view?.lineupQueue?.tactics || view?.lineupQueue?.zones ? '戦術予約 · 次の中断' : waitingSubs.length ? `交代予約 · ${waitingSubs.join('、')}（次の中断）` : view?.pendingActions ? '場面の後に反映' : '';
  const cards=view?[0,1].flatMap(k=>substitutionReadout(view.input,f,view.events,k).current.filter(row=>row.card).map(row=>({p:row.player,k,red:row.card===2}))):[];
  const xg=view?.xg ?? (savedEvents ? matchXg(savedEvents, record.own.engine) : [null,null]);
  const injuries=view?matchInjuries(view.input,view.events,f.t):[];
  let pitch = f ? pitch2d(f, session.colors, (k, slot) => view.players[k][slot].no) : '';
  const atkEx=f?attackSign(f.half):0; // PK戦（half 5）と試合前は 0＝表示しない
  const atkSvg=f&&atk==='on'&&!bare&&!spectator?attackSvg(atkEx,session.colors?.[0]?.shirt||'#e8453c'):'';
  const controls={ex:atkEx,attack:atk,onAttack:()=>setAtk(atk==='on'?'off':'on'),arrowRef:atkArrow,mode3d,color:session.colors?.[0]?.shirt,max,
    onMode:()=>fallback?setFallback(false):setMode3d(!mode3d),onMax:()=>toggleMax(!max),storyEnabled,setStoryEnabled,hideAttack:spectator,closeMenu:()=>setBarMenu(false)};
  const watchHelp = view && !spectator && !view.finished ? html`<${ScreenHelp} topic="観戦" onOpen=${()=>{setRunning(false);setStatus('停止しました');}}/>` : null;
  const matchState = `${mode3d ? '3D' : '2D'} ${running ? '進行中' : '停止中'} / 処理=${busy ? (loopBusy ? '進行待ち' : '操作待ち') : 'なし'} / ${max ? (bare ? '操作非表示' : '最大表示') : '通常表示'}${side ? ' パネル開' : ''}`;
  return html`<main data-match-state=${matchState} class=${`match-screen high-match${max?' pitch-max':''}${max&&side?' side-open':''}${max&&bare?' bare':''}${panel==='スタッツ'?' stats-open':''}`}>
    <${MatchFx} scene=${fx.queue[0]} names=${names} colors=${session.colors} onSkip=${fx.skip} load=${()=>client.current?.send('stats')}/>
    ${resultShown&&!fx.queue.some(s=>s.kind==='ft')?html`<${ResultOverlay} cue=${resultShown} onDone=${()=>setResultShown(null)}/>`:null}
    ${preMatchCue?html`<div class="important-match-overlay" role="status"><div><span>${preMatchCue.competition} · ${preMatchCue.round}</span><strong>vs ${preMatchCue.opponent}</strong><b>勝てば ${preMatchCue.reward}</b></div></div>`:null}
    <${GoalOverlay} goal=${goalQueue[0]} persons=${persons} onSkip=${()=>setGoalQueue(q=>q.slice(1))} names=${spectator ? names : undefined}/>
    <${CutIn} cut=${speed <= CUT_MAX_SPEED ? cutQueue[0] : null} onSkip=${() => setCutQueue(q => q.slice(1))}/>
    <header class="match-score"><span class="prematch-heading" title=${matchTitle}>${replay ? '記録再生' : matchTitle}</span><${NamedScore} names=${names} score=${score} colors=${session.colors} emblem=${emblem}/><span class="match-clock">${clock} ${f?.added?`（追加${f.added}分）`:''} ${f?.half === 5 ? `${f.pk.join('-')} ` : ''}${view?.finished ? '終了' : running ? view?.chance?'チャンス ×'+view.watchSpeed:'進行中' : '停止'}</span>
      <select aria-label="再生速度" value=${speed} onChange=${e => setSpeed(+e.currentTarget.value)}>${BAR_SPEEDS.map(n => html`<option value=${n}>${speedLabel(n)}</option>`)}</select>${!max?watchHelp:null}</header>
    <div class="match-pitch-stage">
    ${fallback?html`<p class="pitch-fallback-notice" role="status">3D が使えないため 2D で表示しています</p>`:null}
    <section class="match-pitch">${mode3d&&f?html`<${Pitch3D} controls=${controls} onUnavailable=${()=>setFallback(true)} frame=${f} trail=${view.trail} events=${view.events} cues=${view.cues} colors=${session.colors} emblem=${emblem} venue=${session.venue} matchDay=${matchDay} matchId=${session.id} players=${view.players} input=${view.input} persons=${persons} onReplay=${onReplay} onBlankTap=${blankTap} attack=${bare||spectator?'off':atk} attackArrow=${atkArrow} transient=${spectator} extreme=${view?.extremeActive && speed <= EXTREME_WATCH_MAX_SPEED && !calc ? view.extremeActive : null} showGoalReplay=${false} slowAt=${redReplay} onSlowDone=${()=>setRedReplay(-1)}/>`:html`<svg onClick=${blankTap} viewBox=${VIEWBOX} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: pitchSvg() + atkSvg + pitch }} /></svg><${MatchControls} controls=${controls}/>`}
      <${MatchStoryBand} story=${!goalQueue.length&&!fx.queue.length?story:null}/>
      ${max&&!bare&&f&&view?html`<${MatchHud} view=${view} names=${names} grades=${grades} colors=${session.colors} clock=${clock} load=${()=>client.current.send('stats')} onStats=${()=>{setPanel('スタッツ');setSide(true);}}/>`:null}
      ${max&&f?html`<div class="pitch-max-bar">${watchHelp}
        <div class="high-match-score"><${NamedScore} names=${names} score=${score} colors=${session.colors} emblem=${emblem}/><small>${clock}</small></div>
        ${view&&!view.finished?html`<button class="primary" aria-label=${running?'止める':f.t===0?'試合開始':'再開'} disabled=${busy&&!running&&!loopBusy} onClick=${() => { setRunning(!running); setStatus(running ? '停止しました' : '観戦中'); }}>${running?html`⏸<span class="bar-lbl"> 止める</span>`:html`▶<span class="bar-lbl"> ${f.t===0?'試合開始':'再開'}</span>`}</button><button class=${`bar-speed${speed===0?' hl':''}`} aria-label=${`再生速度 ${speedLabel(speed)}（押すと切り替え）`} onClick=${cycleSpeed}>${speed===0?html`<${LineIcon} name="highlight"/><span class="hl-lbl">ハイライト</span>`:html`<${LineIcon} name="speed"/>×${speed}`}</button>${canOpenLineup?html`<button class="live-lineup-open" onClick=${()=>openLineup()}>選手・戦術</button>`:null}<button class=${`bar-icon bar-finish${finAsk?' confirm':''}`} aria-label=${finAsk?'もう一度押すと終了まで計算':'終了まで計算'} disabled=${busy} onClick=${tapFinish}><${LineIcon} name="finish"/>${finAsk?'もう一度':'終了'}</button><button class="bar-more" aria-label="操作メニュー" aria-expanded=${barMenu} onClick=${()=>setBarMenu(m=>!m)}>☰</button>
        <div class=${`bar-menu${barMenu?' open':''}`} role="menu" onClick=${()=>setBarMenu(false)}><div class="bar-menu-slot"></div><button onClick=${()=>openSide('実況')}>実況</button>${spectator?html`<button onClick=${()=>openSide('体力')}>体力</button>`:null}<${StatsMenuButton} panel=${panel} setPanel=${setPanel} setSide=${setSide}/><button disabled=${busy||!calculationMinutes.length} onClick=${openCalculation}>指定分まで計算</button></div>`:null}${view?.finished?html`${recapButton}${spectator&&view.stats?html`<button onClick=${()=>setStatsOpen(true)}>試合後データ</button>`:null}${!readOnly&&!saved?html`<button class="primary" disabled=${busy} onClick=${saveResult}>結果を保存</button>`:null}${saved&&!spectator?html`<button disabled=${busy} onClick=${() => { setRunning(false); onClose(true); }}>戻る</button>`:null}`:null}${spectator?html`<button onClick=${onClose}>モード選択へ戻る</button>`:null}</div>`:null}
      ${suggestion?html`<${FatigueBubble} suggestion=${suggestion} view=${view} persons=${persons} ratings=${ratings} busy=${busy&&!running} onAccept=${acceptSuggestion} onLater=${s=>s.deficit?setChaseClosed(s.deficit):setDismissed(d=>({...d,[s.outId]:f.t}))} onChoose=${s=>openLineup(s.slot)}/>`:null}
      ${latePop&&view?html`<${LatePopup} diff=${f.score[0]-f.score[1]} remaining=${lateRemainingMinutes(f)} onChoose=${chooseLate}/>`:null}
      ${view&&!view.lineupQueue?.tactics&&liveTactics(view).late?html`<div class="late-chip">終盤: ${liveTactics(view).late===1?'クロージング':'パワープレー'}</div>`:null}
      ${spectator&&!f&&!error?html`<p class="summary-overlay" role="status">${status}</p>`:null}
      ${banner?html`<div class="period-banner" role="status">${banner}</div>`:null}
      ${speed===0&&running&&view?.hl&&view.hl.s!=='play'&&!view.finished?html`<div class="hl-seek" role="status"><${LineIcon} name="next"/>${view.hl.s==='end'?'終了へ':'次の見せ場'}<progress max="1" value=${view.hl.p}></progress></div>`:null}
      ${f&&view&&(f.half===5||view.events.some(e=>e[1]===9&&e[0]<=f.t))?html`<${PkBoard} events=${view.events} tick=${f.t} names=${names} colors=${session.colors}/>`:null}
      ${view?.extremeActive && speed <= EXTREME_WATCH_MAX_SPEED && !calc ? html`<div class=${`extreme-live ${view.extremeActive}`} role="status">発動中</div>` : null}
      ${pendingNotice && !side ? html`<div class="extreme-pending" role="status">${pendingNotice}</div>` : null}
      ${max && view?.interventionError ? html`<div class="extreme-pending" role="alert">${view.interventionError}</div>` : null}
      ${!f && record ? html`<div class="summary-overlay"><h2><${ResultMark} outcome=${savedResult.outcome}/> ${savedResult.label}</h2><p>保存された試合結果</p></div>` : null}
    </section>
    </div>
    <aside class="match-side">${max&&side?html`<button class="side-close" onClick=${()=>setSide(false)}>✕ 閉じて観戦に戻る</button>`:null}<div class="match-tabs">${(spectator ? ['実況', '体力', '停止', 'スタッツ'] : ['実況', '体力', '停止', 'スタッツ']).map(p => html`<button aria-pressed=${panel === p} onClick=${() => { if (p !== 'スタッツ') setRunning(false); setPanel(p); }}>${p}</button>`)}${canOpenLineup?html`<button class="live-lineup-open" onClick=${()=>openLineup()}>選手・戦術</button>`:null}</div>
      ${pendingNotice && side ? html`<p class="muted" role="status">${pendingNotice}</p>` : null}
      ${cards.length?html`<div class="match-cards" aria-label="警告と退場">${cards.map(({p,k,red})=>html`<span><b class=${red?'red-card':'yellow-card'}>${red?'退場':'警告'}</b> ${names[k]} ${p.no}番 ${p.name}</span>`)}</div>`:null}
      ${injuries.length?html`<div class="match-cards" aria-label="試合中の怪我">${injuries.map(r=>html`<span>${names[r.team]} ${r.player.no}番 ${r.player.name}：${INJURY_LABEL[r.kindCode]}${r.noSub?' · 交代できず離脱':r.out?' · 離脱':' · 続行'}</span>`)}</div>`:null}
      <div class="match-panel">
      ${panel === 'スタッツ' ? (view ? html`<${LiveStats} load=${()=>client.current.send('stats')} tick=${f?.t} finished=${view.finished} input=${view.input} names=${names} persons=${persons} events=${view.events}/>` : record ? html`<p>シュート ${shots.join(' – ')}</p><p>xG（得点見込み） ${xg.map(n=>n===null?'―':n.toFixed(2)).join(' – ')}</p>` : html`<p class="muted">スタッツは試合中・直後に見られます。</p>`) : panel === '体力' ? html`<${MatchFitness} view=${view} persons=${persons} names=${spectator ? names : undefined} onChoose=${canOpenLineup ? openLineup : null}/>` : panel === '実況' ? html`<p>シュート ${shots[0]} - ${shots[1]}</p>
        <${Commentary} rules=${rules} events=${commentaryEvents} lines=${log}/>` : html`
          <label class="stop-row"><input type="checkbox" checked=${autoWatch} onChange=${e=>setAutoWatch(e.currentTarget.checked)}/>チャンスだけ低速</label>${readOnly?null:html`<label class="stop-row"><input type="checkbox" checked=${skipDull} onChange=${e=>setSkipDull(e.currentTarget.checked)}/>止まった時間と中盤を飛ばす</label>`}<label>チャンス速度<select aria-label="チャンス速度" value=${chanceSpeed} onChange=${e=>setChanceSpeed(+e.currentTarget.value)}><option value="1">×1</option><option value="2">×2</option></select></label><p class="muted">シュート・PKの3秒前から2秒後を低速で観戦します。通常の速さは上の倍率で設定。</p><p>自動停止する場面</p>${[[EVENT.GOAL, 'ゴール'], [EVENT.SHOT, 'シュート'], [EVENT.HALF, 'ハーフタイム']].map(([id, text]) => html`<label class="stop-row"><input type="checkbox" checked=${!!stops[id]} onChange=${e => setStops({ ...stops, [id]: e.currentTarget.checked })} />${text}</label>`)}
          <label>指定時間（分）<select aria-label="指定時間（分）" value=${minute} onChange=${e=>setMinute(e.currentTarget.value)}><option value="">指定なし</option>${Array.from({length:Math.floor(maxMinute/5)},(_,i)=>(i+1)*5).map(n=>html`<option value=${String(n)} disabled=${!!f&&matchTargetTick(rules,f,n)<=f.t}>${n}分</option>`)}</select></label><p class="muted">表示時計の指定分で停止します。前の区間の追加時間は含めません。</p>`}
      </div>
    </aside>
    <footer class="match-bottom"><div role="status" class=${error ? 'error' : 'muted'}>${error || (busy ? spectator ? '計算中…' : '計算・保存中…' : status)}${view?.finished ? html`<br/>計算 ${view.computeMs.toFixed(0)} ms（描画・通信を除く）` : null}</div>${autoLine}
      ${recapButton}
      ${view?.finished&&view.stats?html`<button onClick=${()=>setStatsOpen(true)}>試合後データ</button>`:!view&&record?.own?.stats?html`<button onClick=${()=>setStatsOpen(true)}>試合後データ</button>`:null}
      ${!view && error ? html`<button class="primary" onClick=${() => { setError(''); setBusy(true); locked.current = true; setStatus(replay ? '記録を照合中…' : 'キックオフの準備中…'); setAttempt(n => n + 1); }}>再試行</button>` : null}
      ${spectator?html`<button onClick=${onClose}>モード選択へ戻る</button>`:saved || !view ? html`<button disabled=${busy&&!!view} onClick=${() => { setRunning(false); onClose(saved || replay); }}>戻る</button>` : null}
      ${view?.finished ? !readOnly&&!saved ? html`<button class="primary" disabled=${busy} onClick=${saveResult}>結果を保存</button>` : null : html`<button disabled=${busy||!calculationMinutes.length} onClick=${openCalculation}>指定分まで計算</button><button disabled=${busy || !view} onClick=${()=>{setRunning(false);finishDialog.current.showModal();}}>終了まで計算</button><button class="primary" disabled=${!view || busy && !running && !loopBusy} onClick=${() => { setRunning(!running); setStatus(running ? '停止しました' : '観戦中'); }}>${running ? '止める' : '再開'}</button>`}
    </footer>
    <dialog ref=${calculationDialog} aria-label="指定分まで計算">
      <form onSubmit=${e=>{e.preventDefault();const target=Number(new FormData(e.currentTarget).get('target'));if(!calculationMinutes.includes(target))return;calculationDialog.current.close();finishCalculation(target);}}>
        <div class="dialog-heading"><h2>指定分まで計算</h2><button type="button" onClick=${()=>calculationDialog.current.close()}>閉じる</button></div>
        <p>観戦を省き、表示時計の指定分で止めます。</p>
        ${autoSelect}
        <label>停止する分 <select name="target" required><option value="">選んでください</option>${calculationMinutes.map(n=>html`<option value=${n}>${n}分</option>`)}</select></label>
        <button class="primary" type="submit" disabled=${busy}>計算する</button>
      </form>
    </dialog>
    <dialog ref=${finishDialog} aria-label="終了まで計算">
      <form onSubmit=${e=>{e.preventDefault();finishDialog.current.close();finishCalculation();}}>
        <div class="dialog-heading"><h2>終了まで計算</h2><button type="button" onClick=${()=>finishDialog.current.close()}>閉じる</button></div>
        <p>観戦を省き、試合終了まで計算します。</p>
        ${autoSelect}
        <button class="primary" type="submit" disabled=${busy}>計算する</button>
      </form>
    </dialog>
    ${statsOpen?html`<${MatchStatsDialog} stats=${view?.stats||record.own.stats} input=${view?.input||replayInput(record)} names=${names} persons=${persons} onClose=${()=>setStatsOpen(false)}/>`:null}
    ${extremeOpen && recap?.length ? html`<${ExtremeDialog} scenes=${recap} names=${names} input=${view?.input || session.input} events=${view?.events || record.own.sum.ev} onClose=${() => setExtremeOpen(false)}/>` : null}
    ${editing&&view?html`<${LiveLineup} view=${view} persons=${persons} firstTab=${editing.tab} firstSlot=${editing.slot} busy=${busy}
      send=${(action,args)=>request('lineup',{action,args})} onBack=${()=>closeLineup()} onResume=${()=>closeLineup(true)}/>`:null}
    ${injurySlot!==null&&view&&!incidentShowing?html`<div class="injury-choice" role="dialog" aria-label="負傷交代"><h2><${PlayerLabel} player=${persons?.[view.players[0][injurySlot].id]||view.players[0][injurySlot]} grade=${true} name=${`${view.players[0][injurySlot].no}番 ${view.players[0][injurySlot].name}`}/>の負傷交代</h2><p class="injury-slot">負傷した持ち場: <b>${slotPositions(view.input.teams[0].formation,view.input.teams[0].shape)[injurySlot]}</b>（候補はこの位置での適性・能力）<${LabelHelpLink}/></p><p>控えを選択できます。閉じて再開すると自動で交代します。</p>${injuryOptions.map(({bench,reason})=>{const injPos=slotPositions(view.input.teams[0].formation,view.input.teams[0].shape)[injurySlot],p=view.input.teams[0].bench[bench];return html`<button class="cand" disabled=${busy||!!reason} onClick=${async()=>{const n=latest.current?.events.length??0,v=await request('injurySub',{slot:injurySlot,bench},'負傷交代を決めました');if(v){setInjurySlot(null);setInjuryOptions([]);if(!spectator&&speed<=CUT_MAX_SPEED)fx.push(fxScenes({input:v.input,events:v.events,from:n,persons,names}).filter(c=>c.kind==='sub'));}}}><${PlayerLabel} player=${persons?.[p.id]||p} name=${`${p.no} ${p.name}`} grade=${true}/><${CandidateFacts} person=${persons?.[p.id]} position=${injPos}/>${reason?html`<small class="cand-reason">${reason}</small>`:null}</button>`;})}<button disabled=${busy} onClick=${()=>{setInjurySlot(null);setInjuryOptions([]);}}>自動に任せる</button></div>`:null}
  </main>`;
}

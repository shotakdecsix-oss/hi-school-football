import {TacticControls,LineupEditor,TenPlayerZones} from './tactics.js';
import {LATE_SUGGEST_KEY,lateGameTick,lateGameDue,applyLateChoice,lateNotice,lateRemainingMinutes,LatePopup,LateModeBar} from './lateGame.js';
import {html,useState,useEffect,useRef} from './vendor/preact-htm.js';
import {normTactics} from '../data/tactics.js';
import {COMBOS} from '../data/combos.js';
import {ENGINE_VERSION} from '../engine/consts.js';
import {baseSetup,slotPositions,replayInput,hasStartingEleven} from '../sim/friendly.js';
import {commentary,HZ,EVENT,manOfTheMatch} from '../sim/matchSession.js';
import {hashStr} from '../engine/core/rng.js';
import {Portrait} from './portrait.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {dateLabel} from '../sim/clock.js';
import {pitchSvg,actorsSvg,VIEWBOX} from '../render/view2d.js';
import {attackSign,attackSvg} from '../render/attackdir.js';
import {dueMatch,nextOwnMatch,eligibleFor,prepareOfficial,opponentId} from '../sim/competitions.js';
import {schoolDisplayName} from '../sim/coach.js';
import {MatchStrength} from './matchStrength.js';
import {PersonalInstructions,traitName} from './personalInstr.js';
import {Pitch3D} from './match3d.js';
import {OpponentInfo} from './opponentInfo.js';
import {SubstitutionPanel,CandidateFacts} from './substitutions.js';
import {SetPieces} from './matchPlans.js';
import {FitnessPlanning} from './fitnessPlanning.js';
import {usePreference} from './preferences.js';
import {MatchFitness} from './matchFitness.js';
import {FatigueBubble} from './fatigueBubble.js';
import {MatchStatsDialog,LiveStats} from './matchStats.js';
import {fatigueSuggestion,FATIGUE_LIMIT} from '../sim/fatigueSuggest.js';
import {banOf,WHY_LABEL} from '../sim/suspensions.js';
import {diagNote,diagScoutTiming} from './diag.js';
import {matchTimeLabel,matchClockLabel,matchClockLong,matchTargetTick,sentOffSlots,periodBreaks} from '../sim/matchClock.js';
import {competitionTitle} from './competitionTitle.js';
import {calculateToMinute} from './matchCalculation.js';
import {PkBoard} from './pkBoard.js';
import {LiveZones} from './liveZones.js';
import {substitutionReadout} from '../sim/matchReadout.js';
import {matchXg,matchInjuries,INJURY_LABEL} from '../sim/matchEvents.js';
import {goalNotices} from './goalOverlay.js';
import {importantMatchCue} from './importantMatch.js';
import {ResultOverlay,resultInfo,resultCue,RESULT_ANIM_KEY,fixtureScore,ResultMark} from './resultOverlay.js';
import {matchPlayerStats} from '../sim/training.js';

function SchoolColor({name, shirt}) {
  let style;
  if (typeof shirt === 'string' && /^#[0-9a-f]{6}$/i.test(shirt)) {
    const [r,g,b] = [1,3,5].map(i => {
      const s = parseInt(shirt.slice(i,i+2),16)/255;
      return s<=.04045 ? s/12.92 : ((s+.055)/1.055)**2.4;
    });
    const color = .2126*r+.7152*g+.0722*b > .179 ? '#000' : '#fff';
    style = {backgroundColor:shirt,color,borderColor:color};
  }
  return html`<span class=${`score-school${style?' score-school-color':''}`} title=${name} style=${style}>${name}</span>`;
}
function NamedScore({names, score, colors}) {
  return html`<strong class="named-score"><${SchoolColor} name=${names[0]} shirt=${colors?.[0]?.shirt}/><span>${score[0]} - ${score[1]}</span><${SchoolColor} name=${names[1]} shirt=${colors?.[1]?.shirt}/></strong>`;
}

const extremeKinds = { T: 'チーム連携', C: '特性の組', TC: 'チーム連携＋特性の組' };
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
  return html`<dialog ref=${dialog} aria-label="連携の認定" onCancel=${onClose}>
    <div class="dialog-heading"><h2>連携の認定</h2><button onClick=${onClose}>閉じる</button></div>
    <${ExtremeRecap} ...${recap}/>
  </dialog>`;
}

export function MatchSummary({state,record,colors,onClose}) {
  const dialog=useRef(null),[statsOpen,setStatsOpen]=useState(false);
  useEffect(()=>{dialog.current.showModal();},[]);
  const input=replayInput(record),sum=record.own?.sum;
  const events=input&&sum?commentary(input,sum.ev).filter(e=>[EVENT.GOAL,EVENT.ET,EVENT.PKK].includes(e.type)):[];
  const mom=input&&sum?manOfTheMatch(input,sum.ev):null;
  const face=mom&&(state.persons[mom.player.id]||{name:[mom.player.name],face:{seed:hashStr(mom.player.id)},play:{cond:{form:0}}});
  const {score,penalties,outcome}=fixtureScore(record,state.ownSchool);
  const shots=sum?.st?.shots;
  const xg=sum?matchXg(sum.ev,record.own.engine):[null,null];
  const played=input&&sum?matchPlayerStats(input,sum.ev):null;
  const appearances=played?[...input.teams[0].players,...input.teams[0].bench].filter(p=>played.get(p.id)?.apps):[];
  const names = [schoolDisplayName(state, record.home), schoolDisplayName(state, record.away)];
  const engineNames = record.away===state.ownSchool ? [names[1], names[0]] : names;
  return html`<dialog ref=${dialog} aria-label="試合サマリ" onCancel=${onClose}>
    <div class="dialog-heading"><h2>試合サマリ</h2><button onClick=${onClose}>閉じる</button></div><${LabelHelpLink}/>
    <p>${dateLabel(record.day)} · ${competitionTitle(state.comps[record.comp].name)}</p>
    <h3 class="fixture-score"><${ResultMark} outcome=${outcome}/> <${NamedScore} names=${engineNames} score=${score} colors=${colors}/></h3>
    ${penalties?html`<p>PK ${penalties.join(' – ')}</p>`:null}
    ${shots?html`<p>シュート ${shots.join(' – ')}</p>`:null}
    <p>xG ${xg.map(n=>n===null?'未計測':n.toFixed(2)).join(' – ')} <small>各シュートの得点見込みの合計</small></p>
    ${record.own?.stats&&input?html`<p><button onClick=${()=>setStatsOpen(true)}>詳しいデータ（走行距離・ヒートマップなど）</button></p>`:null}
    ${statsOpen?html`<${MatchStatsDialog} stats=${record.own.stats} input=${input} names=${engineNames} persons=${state.persons} onClose=${()=>setStatsOpen(false)}/>`:null}
    ${mom?html`<div class="match-award"><${Portrait} player=${face}/><div><b>MOM · <${PlayerLabel} player=${state.persons[mom.player.id]||mom.player} name=${`${mom.player.no} ${mom.player.name}`} grade=${true}/></b><p>${mom.team===0?'自校':'相手'} · ${slotPositions(input.teams[mom.team].formation)[mom.slot]} · ${mom.goals}得点 ${mom.assists}アシスト ${mom.saves}セーブ ${mom.shots}シュート</p></div></div>`:sum?html`<p>MOM：記録なし</p>`:null}
    ${events.length?html`<ul>${events.map(e=>html`<li>${matchTimeLabel(input.rules,sum.ev,e.t)} ${e.text}</li>`)}</ul>`:!sum?html`<p>この試合の詳しい記録はありません。</p>`:null}
    ${input && record.own?.extreme?.length ? html`<details><summary>連携の認定（${record.own.extreme.length}件）</summary><${ExtremeRecap} scenes=${record.own.extreme} names=${engineNames} input=${input} events=${sum.ev}/></details>` : null}
    ${appearances.length?html`<details><summary>自校の出場記録（${appearances.length}人）</summary><ul>${appearances.map(p=>html`<li>${p.no} ${p.name} · ${played.get(p.id).min}分</li>`)}</ul></details>`:null}
  </dialog>`;
}
export function MatchesHub({state,busy,onStart,onSchedule,fixtureId:chosen}) {
  const fixture=state.matches[chosen]&&!state.matches[chosen].res?state.matches[chosen]:dueMatch(state)||nextOwnMatch(state);
  const eligible=eligibleFor(state,fixture),[setup,setSetup]=useState(()=>baseSetup(state,eligible)),[tab,setTab]=useState(fixture?.day<=state.clock.day?'スタメン':'相手'),[notice,setNotice]=useState('');
  const practice=fixture&&state.comps[fixture.comp].code==='friendly',ready=fixture&&fixture.day<=state.clock.day;
  const complete=hasStartingEleven(setup.selection);
  return html`<main class="coach-screen match-preparation"><header class="screen-tabs"><div class="match-tabs">${['相手','スタメン','体調','当日指示','セットプレー','個人指示'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>setTab(t)}>${t}</button>`)}</div><button class="primary" disabled=${busy||!ready||!complete} onClick=${()=>{try{const confirmed={...setup,selection:setup.selection.filter(Boolean)};const session=prepareOfficial(state,confirmed,fixture.id);session.practice=!!practice;session.preMatchCue=importantMatchCue(state,fixture);session.resultInfo=practice?null:resultInfo(state,fixture,confirmed.selection);onStart(session,confirmed);}catch(e){setNotice(e.message);}}}>${practice?'練習試合を始める':'公式戦を始める'}</button></header><div class="screen-body">
    ${fixture&&tab==='スタメン'?(()=>{const sus=Object.keys(state.archive.discipline?.ban||{}).filter(id=>state.persons[id]&&banOf(state,id,fixture.comp));return sus.length?html`<p class="suspension-notice" role="status">出場停止: ${sus.map(id=>`${state.persons[id].name.join(' ')}（${WHY_LABEL[banOf(state,id,fixture.comp).why]}）`).join('、')}</p>`:null;})():null}
    ${tab==='スタメン'?html`<${LineupEditor} state=${state} setup=${setup} onChange=${setSetup} busy=${busy} eligible=${eligible} matchDay=${true}/>`:tab==='体調'?html`<${FitnessPlanning} state=${state} setup=${setup}/>`:tab==='10人配置'?html`<${TenPlayerZones} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='セットプレー'?html`<${SetPieces} state=${state} setup=${setup} onChange=${setSetup} busy=${busy}/>`:tab==='個人指示'?html`<${PersonalInstructions} state=${state} setup=${setup} disabled=${busy} onChange=${setSetup}/>`:tab==='当日指示'?html`<${TacticControls} value=${setup.tactics} disabled=${busy} onChange=${tactics=>setSetup({...setup,tactics})}/>`:fixture?html`<section class="opponent-preview"><div><span class="eyebrow">${practice?'PRACTICE MATCH':'OFFICIAL MATCH'}</span><h2>${schoolDisplayName(state,opponentId(state,fixture))}</h2><p>${dateLabel(fixture.day)} · ${competitionTitle(state.comps[fixture.comp].name)}</p><strong>${ready?'今日の試合':`あと${fixture.day-state.clock.day}日`}</strong><p>${fixture.rules.half}分ハーフ ${fixture.rules.ko?'延長・PKは大会規定による':'引き分けあり'}</p><small>当日の変更はこの試合だけ。ベース設定は「戦術」で保存します。</small></div><${MatchStrength} state=${state} fixture=${fixture} setup=${setup}/><${OpponentInfo} state=${state} fixture=${fixture} setup=${setup}/></section>`:html`<section class="empty-state"><h2>次の試合は未定です</h2><p>大会・日程で予定と練習試合の頻度を確認できます。</p><button onClick=${onSchedule}>大会・日程へ</button></section>`}
    <p class="inline-notice" role="status">${complete?notice:'試合を始めるにはスタメン11人を選んでください'}</p></div></main>`;
}

class MatchClient {
  constructor() {
    this.worker = new Worker(new URL('../sim/matchWorker.js', import.meta.url), { type: 'module' });
    this.serial = 0; this.pending = new Map();
    this.worker.onmessage = ({ data }) => {
      const p = this.pending.get(data.id); if (!p) return;
      this.pending.delete(data.id); clearTimeout(p.timer);
      if (data.error) p.reject(new Error(data.error)); else p.resolve(data.value);
    };
    this.worker.onerror = () => this.fail('試合の計算を開始できません。ページを更新して再試行してください');
  }
  fail(message) { for (const p of this.pending.values()) { clearTimeout(p.timer); const e = new Error(message); e.dead = true; p.reject(e); } this.pending.clear(); }
  send(type, args = {}, timeout = 60000) {
    return new Promise((resolve, reject) => {
      if (this.dead) { const e = new Error('試合計算が停止しています'); e.dead = true; reject(e); return; }
      const id = ++this.serial;
      const timer = setTimeout(() => { this.pending.delete(id); const e = new Error('試合計算が時間内に応答しませんでした'); e.dead = true; this.dead = true; reject(e); this.worker.terminate(); }, timeout);
      this.pending.set(id, { resolve, reject, timer }); this.worker.postMessage({ id, type, ...args });
    });
  }
  close() { this.worker.terminate(); this.fail('試合画面を閉じました'); }
}

export function MatchScreen({ session, record, persons, stats, ratings, onFinish, onClose }) {
  const replay = !!record;
  const matchDay = record?.day ?? session.fixtureDay ?? session.day; // 公式戦の日付は、保存した日程と揃える。
  const rules = session.input.rules, maxMinute = 2 * (rules.half + rules.et);
  const [view, setView] = useState(null), [running, setRunning] = useState(false), [busy, setBusy] = useState(true);
  const runningRef = useRef(false), rpWas = useRef(false); runningRef.current = running;
  const onReplay = on => { if (on) { rpWas.current = runningRef.current; setRunning(false); } else if (rpWas.current) { rpWas.current = false; setRunning(true); } }; // 3Dのリプレイ中は試合を止める
  const [error, setError] = useState(''), [status, setStatus] = useState(replay ? '記録を照合中…' : 'キックオフの準備中…');
  const [speed, setSpeed] = useState(10), [stops, setStops] = useState({ [EVENT.HALF]: true });
  const [zoneGone,setZoneGone]=useState(null),seenReds=useRef(new Set());
  const [extremeOpen, setExtremeOpen] = useState(false);
  const [statsOpen,setStatsOpen]=useState(false),[dismissed,setDismissed]=useState({}),[calc,setCalc]=useState(false); // 体力交代の提案を「あとで」にした選手（id→tick）・「終了まで計算」中
  const [banner,setBanner]=useState(''),seenBreaks=useRef(new Set());
  const [goalQueue,setGoalQueue]=useState([]),seenEvents=useRef(0),skipping=useRef(false);
  const [resultAnim]=usePreference(RESULT_ANIM_KEY,true,{valid:v=>typeof v==='boolean'}),[resultShown,setResultShown]=useState(null),resultSeen=useRef(false);
  const [preMatchCue,setPreMatchCue]=useState(()=>replay?null:session.preMatchCue);
  const [injurySlot,setInjurySlot]=useState(null),[injuryOptions,setInjuryOptions]=useState([]),seenInjuries=useRef(new Set());
  const [atk,setAtk]=usePreference('match.attack','on',{valid:v=>v==='on'||v==='off'}),atkArrow=useRef(null); // 自校の攻める向きの表示
  const [autoWatch,setAutoWatch]=useState(true),[chanceSpeed,setChanceSpeed]=useState(2),[mode3d,setMode3d]=usePreference('match.3d',true,{legacy:'fb3d:on',parse:v=>v==='1'?true:v==='0'?false:null,valid:v=>typeof v==='boolean'});
  const [minute, setMinute] = useState(''), [panel, setPanel] = useState('実況');
  const calculationDialog = useRef(null), calculatedAt = useRef(null);
  const [max, setMax] = useState(true), [side, setSide] = useState(false), [bare, setBare] = useState(false), [loopBusy, setLoopBusy] = useState(false), [, setRev] = useState(0), loopRef = useRef(false), runRef = useRef(false); // bare: 何もないところをタップでバー・ボタンを隠して試合画面だけにする
  const blankTap = () => { if (max && !side) setBare(b => !b); };
  useEffect(() => { if (!max || side) setBare(false); }, [max, side]);
  // 既定は3D・ピッチ最大。交代・指示などは最大のまま上にかぶせて開く
  const toggleMax = on => { setMax(on); setSide(false); try { const d = document, el = d.documentElement; if (on) el.requestFullscreen?.().catch(() => {}); else if (d.fullscreenElement) d.exitFullscreen?.().catch(() => {}); } catch {} };
  useEffect(() => { const h = () => { if (!document.fullscreenElement) setMax(false); }; document.addEventListener('fullscreenchange', h); return () => document.removeEventListener('fullscreenchange', h); }, []);
  const [tactics, setTactics] = useState(normTactics(session.input.teams[0].tactics));
  const [lateOn]=usePreference(LATE_SUGGEST_KEY,true,{valid:v=>typeof v==='boolean'}),[latePop,setLatePop]=useState(false),[lateMode,setLateMode]=useState('stay'),lateShown=useRef(false),latePre=useRef(null); // 終盤の戦い方（提案は1回だけ）
  const [subSlot, setSubSlot] = useState(0), [subBench, setSubBench] = useState(0), [saved, setSaved] = useState(replay);
  const recovering = useRef(false), client = useRef(null), mounted = useRef(false), locked = useRef(true), latest = useRef(null);
  function display(v, celebrate = false) {
    latest.current = v; setView(v);
    diagScoutTiming(v.scoutTiming);
    if (v.interventionError) { setError(v.interventionError); setRunning(false); }
    if (celebrate && !skipping.current) {
      const goals = goalNotices(v.input, v.events, seenEvents.current, v.frame.t);
      if (goals.length) setGoalQueue(q => [...q, ...goals]);
    }
    seenEvents.current = v.events.length;
    const freshInjury=v.events.find(e=>e[1]===EVENT.INJURY&&e[2]===0&&e[5]===1&&e[0]>=v.frame.t-1&&!seenInjuries.current.has(e[0]+':'+e[3]));
    if(freshInjury&&!replay){
      seenInjuries.current.add(freshInjury[0]+':'+freshInjury[3]);
      if(!skipping.current){setRunning(false);setMax(false);setInjurySlot(freshInjury[3]);}
    }
    const breaks=periodBreaks(v.events,v.frame.t).filter(b=>!seenBreaks.current.has(b[0]));
    breaks.forEach(b=>seenBreaks.current.add(b[0]));
    if(breaks.length&&!v.finished&&!skipping.current)setBanner(breaks[breaks.length-1][1]);
    const reds=sentOffSlots(v.events,v.frame.t),fresh=reds.filter(slot=>!seenReds.current.has(slot));
    reds.forEach(slot=>seenReds.current.add(slot));
    if(!replay&&!v.finished&&!skipping.current&&v.frame.half!==5&&fresh.length){
      setRunning(false);setMax(false);
      if(reds.length===1&&reds[0]>0)setZoneGone(reds[0]);
    }
  }
  useEffect(()=>{if(!view||replay||calc||latePop||view.frame.t===calculatedAt.current)return;if(lateGameDue({rules,frame:view.frame,enabled:lateOn,live:true,shown:lateShown.current,finished:view.finished})){lateShown.current=true;setRunning(false);setLatePop(true);}},[view?.frame.t]);
  useEffect(()=>{if(!banner)return;const t=setTimeout(()=>setBanner(''),3500);return()=>clearTimeout(t);},[banner]);
  useEffect(()=>{if(!goalQueue.length)return;const t=setTimeout(()=>setGoalQueue(q=>q.slice(1)),2200);return()=>clearTimeout(t);},[goalQueue[0]]);
  useEffect(()=>{if(!view?.finished||resultSeen.current||replay||record||!resultAnim)return;resultSeen.current=true;const c=resultCue(session.resultInfo,view.frame.score,view.frame.pk);if(c)setResultShown(c);},[view?.finished]);
  useEffect(()=>{if(!preMatchCue)return;const t=setTimeout(()=>setPreMatchCue(null),3500);return()=>clearTimeout(t);},[preMatchCue]);
  useEffect(()=>{if(running)setPreMatchCue(null);},[running]);
  useEffect(()=>{if(injurySlot===null||!client.current)return;let active=true;client.current.send('injuryOptions',{slot:injurySlot}).then(v=>{if(active)setInjuryOptions(v);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[injurySlot]);
  async function request(type, args, text = '', celebrate = false) {
    if (locked.current) return null;
    locked.current = true; setBusy(true); setError(''); loopRef.current = !!celebrate; setLoopBusy(!!celebrate); // celebrate=true は観戦の進行（自動の繰り返し）の要求
    try { const v = typeof type==='function' ? await type() : await client.current.send(type, args); if (mounted.current) { display(v, celebrate); if (text && !v.pendingActions) setStatus(text); } return v; }
    catch (e) { if (e.dead && mounted.current) { await recover(); } else if (mounted.current) { setError(e.message); setRunning(false); } return null; }
    finally { locked.current = false; loopRef.current = false; if (mounted.current) { setBusy(false); setLoopBusy(false); } }
  }
  // 他のアプリへ移っている間に iOS が Worker を止めた・終了させたとき: 最後に見えていた試合の記録（最初の入力＋changes）から作り直し、同じ時刻まで進める。結果・進行は変わらない（決定性）。保存データは書き換えない。
  async function recover() {
    const last = latest.current; if (!last || replay || recovering.current) return;
    const wasRunning = runRef.current; // 戻った直後に「再開」を押していたら、作り直したあとも続ける
    recovering.current = true; setRunning(false); setStatus('復帰しています…');
    try {
      client.current?.close(); client.current = new MatchClient();
      await client.current.send('start', { input: last.input, day: matchDay });
      const v = last.frame.t > 0 ? await client.current.send('advance', { until: last.frame.t, stops: {} }) : null;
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
        if (replay && record.own.engine !== ENGINE_VERSION) { setStatus('エンジンの版が違うため、結果の要約だけ表示します。'); return; }
        client.current = new MatchClient();
        let v = await client.current.send('start', { input: session.input, day: matchDay });
        if (replay) {
          await client.current.send('advance', { until: Infinity, stops: {} });
          const result = await client.current.send('result');
          if (result.check !== record.own.check) { setStatus('記録のチェック値が一致しないため、結果の要約だけ表示します。'); return; }
          v = await client.current.send('start', { input: session.input, day: matchDay });
        }
        if (mounted.current) { display(v); setStatus(replay ? '照合一致。記録した試合を再生できます。' : '準備できました。「再開」でキックオフ。'); }
      } catch (e) { if (mounted.current) setError(e.message); }
      finally { locked.current = false; if (mounted.current) setBusy(false); }
    }
    start();
    return () => { mounted.current = false; client.current?.close(); };
  }, []);
  useEffect(() => {
    if (!running || !view || view.finished) return;
    const timer = setTimeout(async () => {
      const t = view.frame.t, target = minute !== '' ? matchTargetTick(rules,view.frame,+minute) : Infinity;
      const lateT=!replay&&lateOn&&!lateShown.current&&!calc?lateGameTick(rules,view.frame):null, stopT=lateT!==null&&lateT>t?Math.min(target,lateT):target; // 提案の時刻で止める
      const until = Math.min(t + Math.max(1, Math.round(speed * HZ / 20)), stopT > t ? stopT : Infinity);
      const liveStops={...stops,ownRed:!replay,ownInjury:!replay};
      const observe = speed <= EXTREME_WATCH_MAX_SPEED;
      const v = autoWatch?await request('watch',{speed,chanceSpeed,target:stopT,stops:liveStops,trail:mode3d?16:0,observe},'',true):await request('advance', { until, stops:liveStops, trail:mode3d?16:0,observe },'',true);
      if (v && (v.stopped || v.finished || v.frame.t === target || v.frame.t === stopT)) {
        setRunning(false); setStatus(v.finished ? '試合終了' : v.stopped === EVENT.CARD ? '自校の選手が退場しました。外野手1人の退場時は配置を変更できます。' : v.stopped === EVENT.HALF ? 'ハーフタイム。交代・指示を変更できます。' : '区切りで停止しました。');
        if (v.frame.t === target) setMinute('');
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [running, view?.frame.t, speed, stops, minute,autoWatch,chanceSpeed]);
  useEffect(() => { runRef.current = running; }, [running]);
  useEffect(() => {
    const pause = () => { setRunning(false); };
    let wd = 0;
    // 復帰（visible・pageshow・focus・resume）: 画面の一時状態を戻す（全面の演出・開いたメニュー）・表示を内部状態から作り直す・Worker の生死を確かめる。
    // 進行の要求が返事待ちのまま残っているとき（バックグラウンドで止まった）は、3.5秒待って返らなければ記録から作り直す。それまでも「再開」は押せる。
    const back = kind => () => {
      if (document.hidden) return;
      setGoalQueue([]); setPreMatchCue(null); setBanner(''); setBarMenu(false); setRev(n => n + 1);
      diagNote(`${kind}: 返事待ち=${locked.current ? (loopRef.current ? '進行' : 'その他') : 'なし'}`);
      checkAlive();
      clearTimeout(wd);
      if (locked.current && loopRef.current) wd = setTimeout(() => { if (mounted.current && locked.current && loopRef.current && !recovering.current && !document.hidden) { diagNote('進行の返事が戻らず作り直し'); client.current?.fail('復帰します'); } }, 3500);
    };
    const bv = back('visible'), bp = back('pageshow'), bf = back('focus'), br = back('resume');
    document.addEventListener('visibilitychange', pause); window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', bv); window.addEventListener('pageshow', bp); window.addEventListener('focus', bf); document.addEventListener('resume', br);
    return () => { clearTimeout(wd); document.removeEventListener('visibilitychange', pause); window.removeEventListener('blur', pause); document.removeEventListener('visibilitychange', bv); window.removeEventListener('pageshow', bp); window.removeEventListener('focus', bf); document.removeEventListener('resume', br); };
  }, []);
  async function finishCalculation(target = null) {
    if(locked.current||!latest.current||latest.current.finished)return;
    setPreMatchCue(null);
    skipping.current = true; setGoalQueue([]); setBanner('');
    setRunning(false); setCalc(true); setStatus(target===null?'終了まで計算中…':`${target}分まで計算中…`);
    try {
      // 途中の退場・負傷交代は「終了まで」と同じ自動処理。
      const v = await request(async()=>{
        const result=await calculateToMinute(latest.current,rules,target,args=>client.current.send('advance',args));
        calculatedAt.current=result.frame.t;
        return result;
      });
      if(v)setStatus(v.finished?'試合終了':`${target}分で停止しました`);
    } finally { skipping.current=false; setCalc(false); }
  }
  async function saveResult() {
    const result = await request('result');
    if (!result) return;
    setBusy(true); locked.current = true;
    try { await onFinish(result); setSaved(true); setStatus('試合結果を自動保存しました'); }
    catch (e) { setError(`保存できませんでした。もう一度「結果を保存」を押してください：${e.message}`); }
    finally { locked.current = false; setBusy(false); }
  }
  const f = view?.frame, log = view ? commentary(view.input, view.events) : [];
  const calculationMinutes=f&&!view.finished&&f.half!==5
    ? Array.from({length:maxMinute},(_,i)=>i+1).filter(n=>matchTargetTick(rules,f,n)>f.t) : [];
  function openCalculation() {
    setRunning(false);
    calculationDialog.current.showModal();
  }
  const shots = view?.shots || record?.own.sum.st.shots || [0, 0];
  const savedResult = record ? fixtureScore(record,record.own.selfAway?record.away:record.home) : null;
  const score = f?.score || savedResult?.score || [0,0];
  const [barMenu,setBarMenu]=useState(false);
  const openSide = p => { setRunning(false); setPanel(p); setSide(true); };
  // 体力交代の提案: 観戦中だけ（記録再生・終了まで計算・PK戦・交代画面や各ダイアログを開いている間は出さない）。体力が 50% 未満の選手がいるときだけ判定する。
  const suggestion = view && !replay && !calc && !view.finished && f.half !== 5 && panel !== '交代' && !(max && side) && injurySlot === null && zoneGone === null
    && Array.from(f.sta || []).slice(0, 11).some(v => v < FATIGUE_LIMIT) ? fatigueSuggestion({ input: view.input, frame: f, events: view.events, persons, dismissed }) : null;
  async function acceptSuggestion(s) {
    const was = running; setRunning(false);
    for (let i = 0; i < 30 && locked.current; i++) await new Promise(r => setTimeout(r, 100)); // 進行中の通信が終わるのを待つ
    const v = await request('sub', { slot: s.slot, bench: s.bench }, '交代を予約しました。次の中断で入ります。');
    if (v && was) { setRunning(true); setStatus('観戦中'); }
  }
  async function chooseLate(id){
    setLatePop(false);
    const r=applyLateChoice({current:tactics,pre:latePre.current,id}),was=latePop;
    if(r.changed){
      for(let i=0;i<30&&locked.current;i++)await new Promise(x=>setTimeout(x,100));
      const v=await request('tactics',{tactics:r.tactics},lateNotice(id));
      if(!v){if(was)setRunning(true);return;}
      latePre.current=r.pre;setTactics(r.tactics);setLateMode(id);if(!v.pendingActions)setBanner(lateNotice(id));
    } else setLateMode(id);
    if(was)setRunning(true);
  }
  const canIntervene = !!view && !running && !busy && !view.finished && f.half !== 5 && !replay;
  const clock=f?matchClockLong(rules,view.events,f.t,f):'―';
  const names=[session.homeName||'自校',session.awayName==='練習相手（仮）'?'練習相手':session.awayName||'相手'];
  const matchTitle=competitionTitle(session.title)||'練習試合';
  const recap = view?.finished || !view ? (record?.own?.extreme ?? view?.extreme) : null;
  const recapButton = recap?.length ? html`<button onClick=${() => setExtremeOpen(true)}>連携の認定</button>` : null;
  const pendingNotice = view?.pendingActions ? '場面の後に反映' : '';
  const redSlots=view?sentOffSlots(view.events,f.t):[];
  const cards=view?[0,1].flatMap(k=>substitutionReadout(view.input,f,view.events,k).current.filter(row=>row.card).map(row=>({p:row.player,k,red:row.card===2}))):[];
  const xg=view?.xg||matchXg(record?.own.sum.ev||[],record?.own.engine||ENGINE_VERSION);
  const injuries=view?matchInjuries(view.input,view.events,f.t):[];
  // 既存actorsSvgはスロット番号表示。図の数字をSVGのtextContentとして重ねる。
  let pitch = f ? actorsSvg(f, false, { colors: session.colors }) : '';
  const atkEx=f?attackSign(f.half):0; // PK戦（half 5）と試合前は 0＝表示しない
  const atkSvg=f&&atk==='on'&&!bare?attackSvg(atkEx,session.colors?.[0]?.shirt||'#e8453c'):'';
  if (f) { let i = 0; pitch = pitch.replace(/(<text\b[^>]*>)[^<]*(<\/text>)/g, (_, a, b) => a + view.players[Math.floor(i / 11)][i++ % 11].no + b); }
  const matchState = `${mode3d ? '3D' : '2D'} ${running ? '進行中' : '停止中'} / 処理=${busy ? (loopBusy ? '進行待ち' : '操作待ち') : 'なし'} / ${max ? (bare ? '操作非表示' : '最大表示') : '通常表示'}${side ? ' パネル開' : ''}`;
  return html`<main data-match-state=${matchState} class=${`match-screen${max?' pitch-max':''}${max&&side?' side-open':''}${max&&bare?' bare':''}${panel==='交代'?' substitution-open':''}${panel==='スタッツ'?' stats-open':''}`}>
    ${resultShown?html`<${ResultOverlay} cue=${resultShown} onDone=${()=>setResultShown(null)}/>`:null}
    ${preMatchCue?html`<div class="important-match-overlay" role="status"><div><span>${preMatchCue.competition} · ${preMatchCue.round}</span><strong>vs ${preMatchCue.opponent}</strong><b>勝てば ${preMatchCue.reward}</b></div></div>`:null}
    ${goalQueue.length?html`<div class=${`goal-overlay ${goalQueue[0].team===0?'goal-own':'goal-away'}`} role="status"><div><strong>${goalQueue[0].team===0?'GOAL!':'失点'}</strong><span>${goalQueue[0].name}${goalQueue[0].ownGoal?'（オウンゴール）':''}</span><small>${goalQueue[0].time}</small></div></div>`:null}
    <header class="match-score"><span class="match-title" title=${matchTitle}>${replay ? '記録再生' : matchTitle}</span><${NamedScore} names=${names} score=${score} colors=${session.colors}/><span class="match-clock">${clock} ${f?.added?`（追加${f.added}分）`:''} ${f?.half === 5 ? `${f.pk.join('-')} ` : ''}${view?.finished ? '終了' : running ? view?.chance?'チャンス ×'+view.watchSpeed:'進行中' : '停止'}</span>
      <select aria-label="再生速度" value=${speed} onChange=${e => setSpeed(+e.currentTarget.value)}>${[1, 2, 5, 10, 30, 60, 180, 600].map(n => html`<option value=${n}>×${n}</option>`)}</select></header>
    <section class="match-pitch">${mode3d&&f?html`<${Pitch3D} frame=${f} trail=${view.trail} events=${view.events} cues=${view.cues} colors=${session.colors} venue=${session.venue} players=${view.players} input=${view.input} persons=${persons} onReplay=${onReplay} onBlankTap=${blankTap} attack=${bare?'off':atk} attackArrow=${atkArrow}/>`:html`<svg onClick=${blankTap} viewBox=${VIEWBOX} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: pitchSvg() + atkSvg + pitch }} /></svg>`}
      ${atkEx?html`<button class=${`attack-badge${atk==='on'?'':' off'}`} aria-pressed=${atk==='on'} title="自校が攻める向きの表示を切り替え" onClick=${()=>setAtk(atk==='on'?'off':'on')}>${atk==='on'?html`<i ref=${atkArrow} style=${{...(mode3d?{}:{transform:`rotate(${atkEx>0?0:180}deg)`}),color:session.colors?.[0]?.shirt||'#e8453c'}}>➜</i> 自校の攻め`:'攻め向き：オフ'}</button>`:null}
      ${f?html`<button class="pitch-mode" aria-label=${mode3d?'2D表示に切り替え':'3D表示に切り替え'} onClick=${()=>{const n=!mode3d;setMode3d(n);}}>${mode3d?'2D':'3D'}</button>`:null}
      ${f?html`<button class="pitch-full" aria-label=${max?'画面最大を終了':'ピッチを画面最大にする'} onClick=${()=>toggleMax(!max)}>${max?'縮小':'⛶'}</button>`:null}
      ${max&&f?html`<div class="pitch-max-bar"><${NamedScore} names=${names} score=${score} colors=${session.colors}/><small>${clock}</small>${view&&!view.finished?html`<button class="primary" disabled=${busy&&!running&&!loopBusy} onClick=${() => { setRunning(!running); setStatus(running ? '停止しました' : '観戦中'); }}>${running?'⏸ 止める':'▶ 再開'}</button>${!replay?html`<button onClick=${()=>openSide('交代')}>交代</button>`:null}<button class="bar-more" aria-label="操作メニュー" aria-expanded=${barMenu} onClick=${()=>setBarMenu(m=>!m)}>☰</button>
        <div class=${`bar-menu${barMenu?' open':''}`} role="menu" onClick=${()=>setBarMenu(false)}><label>速度 <select aria-label="再生速度" value=${speed} onClick=${e=>e.stopPropagation()} onChange=${e => {setSpeed(+e.currentTarget.value);setBarMenu(false);}}>${[1, 2, 5, 10, 30, 60, 180, 600].map(n => html`<option value=${n}>×${n}</option>`)}</select></label>${!replay?html`<button onClick=${()=>openSide('指示')}>指示</button>`:null}<button onClick=${()=>openSide('実況')}>実況</button><button aria-label="スタッツ" onClick=${()=>{setPanel('スタッツ');setSide(s=>panel==='スタッツ'?!s:true);}}>📊 スタッツ</button><button disabled=${busy||!calculationMinutes.length} onClick=${openCalculation}>指定分まで計算</button><button disabled=${busy} onClick=${()=>finishCalculation()}>⏭ 終了まで</button></div>`:null}${view?.finished?html`${recapButton}${!saved?html`<button class="primary" disabled=${busy} onClick=${saveResult}>結果を保存</button>`:null}${saved?html`<button disabled=${busy} onClick=${() => { setRunning(false); onClose(saved || replay); }}>戻る</button>`:null}`:null}</div>`:null}
      ${suggestion?html`<${FatigueBubble} suggestion=${suggestion} view=${view} persons=${persons} ratings=${ratings} busy=${busy&&!running} onAccept=${acceptSuggestion} onLater=${s=>setDismissed(d=>({...d,[s.outId]:f.t}))}/>`:null}
      ${latePop&&view?html`<${LatePopup} diff=${f.score[0]-f.score[1]} remaining=${lateRemainingMinutes(f)} onChoose=${chooseLate}/>`:null}
      ${lateMode!=='stay'?html`<div class="late-chip">終盤: ${lateMode==='closing'?'クロージング':'パワープレー'}</div>`:null}
      ${banner?html`<div class="period-banner" role="status">${banner}</div>`:null}
      ${f&&view&&(f.half===5||view.events.some(e=>e[1]===9&&e[0]<=f.t))?html`<${PkBoard} events=${view.events} tick=${f.t} names=${names} colors=${session.colors}/>`:null}
      ${f?.own >= 0 ? html`<div class="ball-holder">ボール保持：${view.players[Math.floor(f.own / 11)][f.own % 11].no} ${view.players[Math.floor(f.own / 11)][f.own % 11].name}</div>` : null}
      ${view?.extremeActive && speed <= EXTREME_WATCH_MAX_SPEED && !calc ? html`<div class=${`extreme-live ${view.extremeActive}`} role="status">発動中</div>` : null}
      ${pendingNotice && !side ? html`<div class="extreme-pending" role="status">${pendingNotice}</div>` : null}
      ${max && view?.interventionError ? html`<div class="extreme-pending" role="alert">${view.interventionError}</div>` : null}
      ${!f && record ? html`<div class="summary-overlay"><h2><${ResultMark} outcome=${savedResult.outcome}/> ${savedResult.label}</h2><p>保存された試合結果</p></div>` : null}
    </section>
    <aside class="match-side">${max&&side?html`<button class="side-close" onClick=${()=>setSide(false)}>✕ 閉じて観戦に戻る</button>`:null}<div class="match-tabs">${['実況', '体力', '指示', '交代', '停止', 'スタッツ'].map(p => html`<button aria-pressed=${panel === p} onClick=${() => { if (p !== 'スタッツ') setRunning(false); setPanel(p); }}>${p}</button>`)}</div>
      ${pendingNotice && side ? html`<p class="muted" role="status">${pendingNotice}</p>` : null}
      ${cards.length?html`<div class="match-cards" aria-label="警告と退場">${cards.map(({p,k,red})=>html`<span><b class=${red?'red-card':'yellow-card'}>${red?'退場':'警告'}</b> ${names[k]} ${p.no}番 ${p.name}</span>`)}</div>`:null}
      ${injuries.length?html`<div class="match-cards" aria-label="試合中の怪我">${injuries.map(r=>html`<span>${names[r.team]} ${r.player.no}番 ${r.player.name}：${INJURY_LABEL[r.kindCode]}${r.noSub?' · 交代できず離脱':r.out?' · 離脱':' · 続行'}</span>`)}</div>`:null}
      <div class=${`match-panel${panel==='交代'?' sub-panel':''}`}>
      ${panel === 'スタッツ' ? (view&&!replay ? html`<${LiveStats} load=${()=>client.current.send('stats')} tick=${f?.t} finished=${view.finished} input=${view.input} names=${names} persons=${persons}/>` : html`<p class="muted">スタッツは試合中・直後に見られます（保存済みの試合は「試合後データ」）。</p>`) : panel === '体力' ? html`<${MatchFitness} view=${view} persons=${persons} onChoose=${slot=>{setRunning(false);setSubSlot(slot);setPanel('交代');}}/>` : panel === '実況' ? html`<p>シュート ${shots[0]} - ${shots[1]} · xG ${xg.map(n=>n===null?'―':n.toFixed(2)).join(' - ')}</p>${view&&!replay?html`<p class="muted">パス・保持率は「スタッツ」で確認できます。</p>`:null}
        <ol class="commentary">${(view ? log : commentary(session.input, record?.own.sum.ev || [])).slice().reverse().map(e => html`<li class=${e.type === EVENT.GOAL ? 'notice' : ''}><time>${matchTimeLabel(rules,view?.events||record?.own.sum.ev||[],e.t)}</time> ${e.text}</li>`)}</ol>` : panel === '指示' ? html`
          <button disabled=${!canIntervene||redSlots.length!==1||redSlots[0]===0} onClick=${()=>setZoneGone(redSlots[0])}>退場後の配置を変更</button><p class="muted">外野手1人の退場時に配置を編集できます。GK・複数退場の個別配置は未対応です。</p><p class="muted">停止中に変更して適用します。PK戦中の変更はできません。試合中の陣形変更は後で追加します。</p><${LateModeBar} mode=${lateMode} disabled=${!canIntervene||!view||f?.half===5||view.finished} onChoose=${chooseLate}/><${TacticControls} value=${tactics} disabled=${!canIntervene} onChange=${setTactics} /><button class="primary" disabled=${!canIntervene} onClick=${() => request('tactics', { tactics }, 'チーム指示を変更しました')}>指示を適用</button>` : panel === '交代' ? html`
          <${SubstitutionPanel} session=${session} view=${view} persons=${persons} ratings=${ratings} stats=${stats} slot=${subSlot} bench=${subBench} onSlot=${setSubSlot} onBench=${setSubBench} onReserve=${(slot, bench) => request('sub', { slot, bench }, '交代を予約しました。次の中断で入ります。')} onDone=${() => { setPanel('実況'); setSide(false); setRunning(true); setStatus('観戦中'); }} canIntervene=${canIntervene} onBack=${() => { setPanel('実況'); setSide(false); }} error=${error}/>` : html`
          <label class="stop-row"><input type="checkbox" checked=${autoWatch} onChange=${e=>setAutoWatch(e.currentTarget.checked)}/>チャンスだけ低速</label><label>チャンス速度<select aria-label="チャンス速度" value=${chanceSpeed} onChange=${e=>setChanceSpeed(+e.currentTarget.value)}><option value="1">×1</option><option value="2">×2</option></select></label><p class="muted">シュート・PKの3秒前から2秒後を低速で観戦します。通常の速さは上の倍率で設定。</p><p>自動停止する場面</p>${[[EVENT.GOAL, 'ゴール'], [EVENT.SHOT, 'シュート'], [EVENT.HALF, 'ハーフタイム']].map(([id, text]) => html`<label class="stop-row"><input type="checkbox" checked=${!!stops[id]} onChange=${e => setStops({ ...stops, [id]: e.currentTarget.checked })} />${text}</label>`)}
          <label>指定時間（分）<select aria-label="指定時間（分）" value=${minute} onChange=${e=>setMinute(e.currentTarget.value)}><option value="">指定なし</option>${Array.from({length:Math.floor(maxMinute/5)},(_,i)=>(i+1)*5).map(n=>html`<option value=${String(n)} disabled=${!!f&&matchTargetTick(rules,f,n)<=f.t}>${n}分</option>`)}</select></label><p class="muted">表示時計の指定分で停止します。前の区間の追加時間は含めません。</p>`}
      </div>
    </aside>
    <footer class="match-bottom"><div role="status" class=${error ? 'error' : 'muted'}>${error || (busy ? '計算・保存中…' : status)}${view?.finished ? html`<br/>計算 ${view.computeMs.toFixed(0)} ms（描画・通信を除く）` : null}</div>
      ${recapButton}
      ${view?.finished&&view.stats?html`<button onClick=${()=>setStatsOpen(true)}>試合後データ</button>`:!view&&record?.own?.stats?html`<button onClick=${()=>setStatsOpen(true)}>試合後データ</button>`:null}
      ${saved || !view ? html`<button disabled=${busy&&!!view} onClick=${() => { setRunning(false); onClose(saved || replay); }}>戻る</button>` : null}
      ${view?.finished ? !saved ? html`<button class="primary" disabled=${busy} onClick=${saveResult}>結果を保存</button>` : null : html`<button disabled=${busy||!calculationMinutes.length} onClick=${openCalculation}>指定分まで計算</button><button disabled=${busy || !view} onClick=${()=>finishCalculation()}>終了まで計算</button><button class="primary" disabled=${!view || busy && !running && !loopBusy} onClick=${() => { setRunning(!running); setStatus(running ? '停止しました' : '観戦中'); }}>${running ? '止める' : '再開'}</button>`}
    </footer>
    <dialog ref=${calculationDialog} aria-label="指定分まで計算">
      <form onSubmit=${e=>{e.preventDefault();const target=Number(new FormData(e.currentTarget).get('target'));if(!calculationMinutes.includes(target))return;calculationDialog.current.close();finishCalculation(target);}}>
        <div class="dialog-heading"><h2>指定分まで計算</h2><button type="button" onClick=${()=>calculationDialog.current.close()}>閉じる</button></div>
        <p>観戦を省き、表示時計の指定分で止めます。</p>
        <label>停止する分 <select name="target" required><option value="">選んでください</option>${calculationMinutes.map(n=>html`<option value=${n}>${n}分</option>`)}</select></label>
        <button class="primary" type="submit" disabled=${busy}>計算する</button>
      </form>
    </dialog>
    ${statsOpen?html`<${MatchStatsDialog} stats=${view?.stats||record.own.stats} input=${view?.input||replayInput(record)} names=${names} persons=${persons} onClose=${()=>setStatsOpen(false)}/>`:null}
    ${extremeOpen && recap?.length ? html`<${ExtremeDialog} scenes=${recap} names=${names} input=${view?.input || session.input} events=${view?.events || record.own.sum.ev} onClose=${() => setExtremeOpen(false)}/>` : null}
    ${zoneGone!==null&&view?html`<${LiveZones} key=${zoneGone} view=${view} persons=${persons} gone=${zoneGone} busy=${busy} onClose=${()=>setZoneGone(null)} onApply=${async zones=>{const v=await request('zones',{zones,gone:zoneGone},'退場後の配置を変更しました');if(v)setZoneGone(null);}}/>`:null}
    ${injurySlot!==null&&view?html`<div class="injury-choice" role="dialog" aria-label="負傷交代"><h2><${PlayerLabel} player=${persons?.[view.players[0][injurySlot].id]||view.players[0][injurySlot]} grade=${true} name=${`${view.players[0][injurySlot].no}番 ${view.players[0][injurySlot].name}`}/>の負傷交代</h2><p class="injury-slot">負傷した持ち場: <b>${slotPositions(view.input.teams[0].formation)[injurySlot]}</b>（候補はこの位置での適性・能力）<${LabelHelpLink}/></p><p>控えを選択できます。閉じて再開すると自動で交代します。</p>${injuryOptions.map(({bench,reason})=>{const injPos=slotPositions(view.input.teams[0].formation)[injurySlot],p=view.input.teams[0].bench[bench];return html`<button class="cand" disabled=${busy||!!reason} onClick=${async()=>{const v=await request('injurySub',{slot:injurySlot,bench},'負傷交代を決めました');if(v){setInjurySlot(null);setInjuryOptions([]);}}}><${PlayerLabel} player=${persons?.[p.id]||p} name=${`${p.no} ${p.name}`} grade=${true}/><${CandidateFacts} person=${persons?.[p.id]} position=${injPos}/>${reason?html`<small class="cand-reason">${reason}</small>`:null}</button>`;})}<button disabled=${busy} onClick=${()=>{setInjurySlot(null);setInjuryOptions([]);}}>自動に任せる</button></div>`:null}
  </main>`;
}

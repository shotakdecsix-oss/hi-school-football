import {playMatchSound} from './sound.js';
import {useMatchCrowd} from './matchCrowd.js';
import { displayKits2d } from './kitContrast.js';
import './bars.js';
import {calculateToMinute} from './matchCalculation.js';
import {useMatchCalculation} from './matchCalcControl.js';
import {MatchHud} from './matchHud.js';
import {MatchControls,MatchStoryBand,useMatchStory,FINISH_CONFIRM_MS} from './matchControls.js';
import {VsIntro} from './vsView.js';
// Jリーグモードの観戦（3D/2D・実況・スタッツ）と「結果だけ」。
import { html, useState, useEffect, useMemo, useRef } from './vendor/preact-htm.js';
import { commentary } from '../sim/matchSession.js';
import { matchClockLabel, matchClockLong, pkKicks } from '../sim/matchClock.js';
import { goalNotices } from './goalOverlay.js';
import { CUP_STAGES } from '../sim/success/consts.js';
import { useMatchEffects, useKickoffFx, MatchEffects } from './matchEffects.js';
import { NamedScore, useMatchMax, useGoalQueue, GoalOverlay, AttackBadge, PitchButtons, pitch2d, Commentary, StatsMenuButton } from './matchView.js';
import { attackSign, attackSvg } from '../render/attackdir.js';
import { matchKits } from '../data/kits.js';
import { pitchSvg, VIEWBOX } from '../render/view2d.js';
import { Pitch3D } from './match3d.js';
import { LiveStats, MatchStatsDialog } from './matchStats.js';
import { usePreference } from './preferences.js';
import { successSeason } from '../sim/success/weather.js';
import { LiveLineup } from './liveLineup.js';
import { ScreenHelp } from './coachHelp.js';
import { LineIcon } from './lineIcon.js';
import { NationFlag } from './nationFlag.js';

export class Client {
  constructor() {
    this.worker = new Worker(new URL('./proWorker.js', import.meta.url), { type: 'module' });
    this.serial = 0; this.pending = new Map();
    this.ready = new Promise((resolve) => { this.start = resolve; });
    this.worker.onmessage = ({ data }) => { if (data.ready) { this.start(); return; } const p = this.pending.get(data.id); if (!p) return; this.pending.delete(data.id); if (data.error) p.reject(new Error(data.error)); else p.resolve(data.value); };
    this.worker.onerror = () => { this.start(); this.failed = true; for (const p of this.pending.values()) p.reject(new Error('試合の計算を開始できません。ページを更新して再試行してください')); this.pending.clear(); };
  }
  async send(type, args = {}) {
    await this.ready;
    if (this.failed) throw new Error('試合の計算を開始できません。ページを更新して再試行してください');
    return new Promise((resolve, reject) => { const id = ++this.serial; this.pending.set(id, { resolve, reject }); this.worker.postMessage({ id, type, ...args }); });
  }
  close() { this.worker.terminate(); }
}
const SPEEDS = [1, 2, 5, 10, 30, 60];
const BAR_SPEEDS = [1, 2, 5, 10]; // 代表の帯の速度ボタン（高校モードと同じ順送り。ハイライトは無い）
// mode: 'watch'（観戦） | 'skip'（結果だけ）
// intervene: 観戦中の戦術変更・交代を出す（日本代表だけ。Jリーグは今まで通り）
// 「もう一度」は key を変えて画面ごと作り直す（進行中・計算中の印、前の局面、演出の記録、Worker を残さない）。作り直した後の VS紹介は出さない
export function MatchView(props) {
  const [attempt, setAttempt] = useState(0);
  return html`<${Match} key=${attempt} ...${props} intro=${attempt ? null : props.intro} onRetry=${() => setAttempt((n) => n + 1)}/>`;
}
function Match({ prepared, clubName, mode, onFinish, onBack, onRetry, intervene = false, nationalOpponent, intro, end, crowd }) {
  const [vs, setVs] = useState(() => intro ?? null); // 試合前のVS紹介（開いたときの1回）。日本代表は自前の対戦紹介があるので渡さない
  const vsView = vs ? html`<${VsIntro} info=${vs} onDone=${() => setVs(null)}/>` : null;
  const [view, setView] = useState(null), [error, setError] = useState('');
  const {story,storyEnabled,setStoryEnabled}=useMatchStory(view);
  const [running, setRunning] = useState(false), [speed, setSpeed] = useState(intervene ? 2 : 10), [busy, setBusy] = useState(false), [menu, setMenu] = useState(false);
  useMatchCrowd(view, running, vs && 'official', crowd); // 場内の音（試合中は BGM を止める）
  const [preferred3d, setMode3d] = usePreference('success.3d', true, { valid: (v) => typeof v === 'boolean' });
  const [fallback,setFallback]=useState(false),mode3d=preferred3d&&!fallback;
  const [atk, setAtk] = usePreference('match.attack', 'on', { valid: (v) => v === 'on' || v === 'off' }), atkArrow = useRef(null);
  const { max, side, setSide, bare, blankTap, toggleMax } = useMatchMax();
  const [goals, setGoals] = useGoalQueue(), effects = useMatchEffects(), fxCtx = useRef(null), seen = useRef(0), client = useRef(null), alive = useRef(true), sent = useRef(false);
  const [panel, setPanel] = useState('実況'), [statsOpen, setStatsOpen] = useState(false);
  const finish = (r) => { if (!sent.current) { sent.current = true; onFinish(r); } };
  useEffect(() => {
    alive.current = true; client.current = new Client();
    (async () => {
      try {
        if (mode === 'skip') { const r = await client.current.send('skip', { prepared }); if (alive.current) finish(r); return; }
        const v = await client.current.send('open', { prepared });
        if (alive.current) setView(v);
      } catch (e) { if (alive.current) setError(e.message); }
    })();
    return () => { alive.current = false; client.current.close(); };
  }, []);
  const roster = prepared.rosters[0];
  const persons = useMemo(() => Object.fromEntries(roster.map((p) => [p.id, p])), [roster]);
  const [lineup, setLineup] = useState(false), [lineupError,setLineupError] = useState('');
  const tabs = ['実況', 'スタッツ'];
  const shown = panel;
  const canOpenLineup = intervene && view && !view.finished && view.frame.half !== 5;
  function openLineup() {
    if (!canOpenLineup) return;
    setRunning(false); setLineup(true); setLineupError('');
  }
  async function editLineup(action,args) {
    setBusy(true);
    try {
      const v=await client.current.send('lineup',{action,args});
      if(alive.current)setView(v);
      return v;
    } finally { if(alive.current)setBusy(false); }
  }
  // 高校モードと同じ帯（代表だけ）: ？・速度・交代・指示・終了（2回押しで最後まで計算。結果は「スキップして結果へ」と同じ）
  const calc=useMatchCalculation({view,busy,onOpen:()=>setRunning(false),onCalculate:async until=>{
    setBusy(true);try{const v=await calculateToMinute(view,view.input.rules,until,opts=>client.current.send('advance',{...opts,trail:0}));if(alive.current){seen.current=v.events.length;effects.clear(v.events.length);setView(v);}}catch(e){if(alive.current)setError(e.message);}finally{if(alive.current)setBusy(false);}
  }});
  const [finAsk, setFinAsk] = useState(false);
  useEffect(() => { if (!finAsk) return; const t = setTimeout(() => setFinAsk(false), FINISH_CONFIRM_MS); return () => clearTimeout(t); }, [finAsk]);
  const toEnd = async () => {
    if (!finAsk) { setFinAsk(true); return; }
    setFinAsk(false); setRunning(false); setBusy(true);
    try { const v = await client.current.send('advance', { until: Infinity, trail: 0 }); if (alive.current) { seen.current = v.events.length; effects.clear(v.events.length); setView(v); } }
    catch (e) { if (alive.current) setError(e.message); }
    finally { if (alive.current) setBusy(false); }
  };
  const openSide = (p) => { setPanel(p); setSide(true); };
  const help = () => html`<${ScreenHelp} topic="観戦" onOpen=${() => setRunning(false)}/>`;
  useEffect(() => { if (error) setRunning(false); }, [error]); // エラー画面の裏で進行を繰り返さない
  const runningRef = useRef(running), replayWas = useRef(false); runningRef.current = running;
  const onReplay = (on) => { if (on) { replayWas.current = runningRef.current; setRunning(false); } else if (replayWas.current) { replayWas.current = false; if (!lineup) setRunning(true); } };
  useEffect(() => { const pause = () => { if (document.hidden) setRunning(false); }; document.addEventListener('visibilitychange', pause); return () => document.removeEventListener('visibilitychange', pause); }, []);
  useEffect(() => {
    if (!running || !view || view.finished || busy || lineup) return;
    const current=client.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const v = await current.send('watch', { speed, trail: mode3d ? 16 : 0 });
        if (!alive.current || current!==client.current) return;
        playMatchSound(v.events.slice(seen.current),v.cues,v.kicks,speed,v.posts);
        const scored = goalNotices(v.input, v.events, seen.current, v.frame.t).filter((g) => g.kind === 'pk'); // 得点・失点は試合の演出で出す
        if (fxCtx.current) effects.consume(v, { from: seen.current, speed, ...fxCtx.current });
        if (scored.length) setGoals((q) => [...q, ...scored]);
        seen.current = v.events.length;
        setView(v);
        if(v.interventionError){setLineupError(v.interventionError);setRunning(false);}
      } catch (e) { if (alive.current && current===client.current) setError(e.message); }
      finally { if (alive.current && current===client.current) setBusy(false); }
    }, 50);
    return () => clearTimeout(timer);
  }, [running, view, speed, busy, lineup, mode3d]);
  const toResult = async () => {
    setBusy(true);
    try { const r = await client.current.send(view.finished ? 'result' : 'rest'); if (alive.current) finish(r); }
    catch (e) { if (alive.current) setError(e.message); }
  };
  if (error) return html`<div class="sx-body"><p class="sx-error" role="alert">${error}</p><button onClick=${onRetry}>もう一度</button><button onClick=${onBack}>戻る</button></div>`;
  useKickoffFx(effects, { running, view, names: fxCtx.current?.names, off: !fxCtx.current });
  if (!view) return html`${vsView}<div class="sx-body sx-wait"><p role="status">試合を計算しています…</p><button onClick=${onBack}>戻る</button></div>`;
  const f = view.frame, done = view.finished, rules = view.input.rules, names = [clubName, prepared.opponent];
  const kits = matchKits(prepared.kits, prepared.fixture.isHome ? 0 : 1);
  const colors = mode3d ? kits : displayKits2d(kits);
  const title = `${prepared.cup ? prepared.cup.name : `第${prepared.round + 1}節`} ${prepared.fixture.isHome ? 'ホーム' : 'アウェー'}`;
  const kicks = done ? pkKicks(view.events) : null, pkText = kicks?.[0].length ? ` (PK ${kicks.map((k) => k.filter((v) => v === 1).length).join('-')})` : ''; // カップ戦のPK戦
  const ex = attackSign(f.half), color = colors?.[0]?.shirt;
  const controls={ex:ex,attack:atk,onAttack:()=>setAtk(atk==='on'?'off':'on'),arrowRef:atkArrow,mode3d,color,max,onMode:()=>fallback?setFallback(false):setMode3d(!mode3d),onMax:()=>toggleMax(!max),storyEnabled,setStoryEnabled,closeMenu:()=>setMenu(false)};
  const two = mode3d ? '' : pitchSvg() + (atk === 'on' && !bare ? attackSvg(ex, color || '#e8453c') : '') + pitch2d(f, colors, (k, slot) => view.players[k][slot]?.no ?? '');
  const playButton = html`<button class="primary" onClick=${() => setRunning(!running)}>${running ? '⏸ 止める' : f.t===0?'▶ 試合開始':'▶ 再開'}</button>`;
  fxCtx.current = { persons, names, end: end ?? { champion: prepared.cup?.stage === CUP_STAGES.length - 1 } };
  const speedSelect = html`<select aria-label="再生速度" value=${speed} onClick=${(e) => e.stopPropagation()} onChange=${(e) => { setSpeed(+e.currentTarget.value); setMenu(false); }}>${SPEEDS.map((n) => html`<option value=${n}>×${n}</option>`)}</select>`;
  const skipButton = html`<button disabled=${busy} onClick=${toResult}>⏭ スキップして結果へ</button>`;
  const doneButton = html`<button class="primary" disabled=${busy} onClick=${toResult}>次へ</button>`;
  const statsButton = done && view.stats ? html`<button onClick=${() => setStatsOpen(true)}>試合後データ</button>` : null;
  return html`${vsView}<div class=${`match-screen sx-match${intervene ? ' nt-match' : ''}${canOpenLineup?' lineup-enabled':''}${max ? ' pitch-max' : ''}${max && side ? ' side-open' : ''}${shown === 'スタッツ' ? ' stats-open' : ''}${max && bare ? ' bare' : ''}`}>
    <${GoalOverlay} goal=${goals[0]} persons=${persons} colors=${colors} onSkip=${()=>setGoals(q=>q.slice(1))} names=${names}/>
    <${MatchEffects} effects=${effects} names=${names} colors=${colors} speed=${speed} load=${() => client.current.send('stats')}/>
    <header class="match-score"><span class="match-title">${title}</span><${NamedScore} names=${names} score=${f.score} colors=${colors}/><span class="match-clock">${done ? '試合終了' : matchClockLong(rules, view.events, f.t, f)}</span>${speedSelect}${intervene && !max && !done ? help() : null}</header>
    ${fallback?html`<p class="pitch-fallback-notice" role="status">3D が使えないため 2D で表示しています</p>`:null}
    <section class="match-pitch">${mode3d ? html`<${Pitch3D} controls=${controls} onUnavailable=${()=>setFallback(true)} frame=${f} trail=${view.trail} events=${view.events} cues=${view.cues} colors=${colors} players=${view.players} input=${view.input} persons=${persons} onReplay=${onReplay} onBlankTap=${blankTap} attack=${bare ? 'off' : atk} attackArrow=${atkArrow} skySeason=${successSeason(prepared.season, prepared.day)}/>` :
        html`<svg onClick=${blankTap} viewBox=${VIEWBOX} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: two }}/></svg><${MatchControls} controls=${controls}/>`}
      <${MatchStoryBand} story=${story}/>
      ${max&&!bare&&view?html`<${MatchHud} view=${view} names=${names} colors=${colors} nationIds=${nationalOpponent?['jpn',nationalOpponent]:null} clock=${done?'終了':matchClockLabel(rules,view.events,f.t,f)} load=${()=>client.current.send('stats')} onStats=${()=>{setPanel('スタッツ');setSide(true);}}/>`:null}
      ${max && intervene ? html`<div class="pitch-max-bar bar-foot">${done ? null : help()}<${NamedScore} names=${names} score=${f.score} colors=${colors}/><small>${done ? '終了' : matchClockLong(rules, view.events, f.t, f)}</small>${done ? doneButton : html`<button class="primary" onClick=${() => setRunning(!running)}>${running ? html`⏸<span class="bar-lbl"> 止める</span>` : html`▶<span class="bar-lbl"> ${f.t===0?'試合開始':'再開'}</span>`}</button>
        <button class="bar-speed" aria-label=${`再生速度 ×${speed}（押すと切り替え）`} onClick=${() => setSpeed(BAR_SPEEDS[(BAR_SPEEDS.indexOf(speed) + 1) % BAR_SPEEDS.length])}><${LineIcon} name="speed"/>×${speed}</button>
        ${canOpenLineup?html`<button class="live-lineup-open" onClick=${openLineup}>選手・戦術</button>`:null}
        <button class=${`bar-icon bar-finish${finAsk ? ' confirm' : ''}`} aria-label=${finAsk ? 'もう一度押すと終了まで計算' : '終了まで計算'} disabled=${busy} onClick=${toEnd}><${LineIcon} name="finish"/>${finAsk ? 'もう一度' : '終了'}</button>
        <button class="bar-more" aria-label="操作メニュー" aria-expanded=${menu} onClick=${() => setMenu((m) => !m)}>☰</button>
        <div class=${`bar-menu${menu ? ' open' : ''}`} role="menu" onClick=${() => setMenu(false)}><div class="bar-menu-slot"></div><button onClick=${() => openSide('実況')}>実況</button><${StatsMenuButton} panel=${panel} setPanel=${setPanel} setSide=${setSide}/><button disabled=${calc.disabled} onClick=${calc.open}>指定分まで計算</button></div>`}</div>` :
        max ? html`<div class="pitch-max-bar bar-foot"><${NamedScore} names=${names} score=${f.score} colors=${colors}/><small>${done ? '終了' : matchClockLabel(rules, view.events, f.t, f)}</small>${done ? doneButton : html`${playButton}<button class="bar-more" aria-label="操作メニュー" aria-expanded=${menu} onClick=${() => setMenu((m) => !m)}>☰</button>
        <div class=${`bar-menu${menu ? ' open' : ''}`} role="menu" onClick=${() => setMenu(false)}><div class="bar-menu-slot"></div><label>速度 ${speedSelect}</label><button onClick=${() => { setRunning(false); setPanel('実況'); setSide(true); }}>実況</button><${StatsMenuButton} panel=${panel} setPanel=${setPanel} setSide=${setSide}/><button disabled=${calc.disabled} onClick=${calc.open}>指定分まで計算</button>${skipButton}</div>`}</div>` : null}
      ${done ? html`<div class="sx-fulltime">${nationalOpponent?html`<h2>試合終了</h2>
        <strong class="fulltime-score"><${NationFlag} id="jpn" name=${names[0]}/> ${f.score.join(' - ')}${pkText} <${NationFlag} id=${nationalOpponent} name=${names[1]}/></strong>`
        :html`<h2>試合終了 ${f.score.join(' - ')}${pkText}</h2>`}${statsButton}${doneButton}</div>` : null}</section>
    <aside class="match-side">${max && side ? html`<button class="side-close" onClick=${() => setSide(false)}>✕ 閉じて観戦に戻る</button>` : null}
      <div class="match-tabs">${tabs.map((p) => html`<button aria-pressed=${shown === p} onClick=${() => setPanel(p)}>${p}</button>`)}${canOpenLineup?html`<button class="live-lineup-open" onClick=${openLineup}>選手・戦術</button>`:null}</div>
      <div class="match-panel">${shown === 'スタッツ' ? html`<${LiveStats} load=${() => client.current.send('stats')} tick=${f.t} finished=${done} input=${view.input} names=${names} persons=${persons}/>` :
        html`<${Commentary} rules=${rules} events=${view.events} lines=${commentary(view.input, view.events, { names })}/>`}</div></aside>
    <footer class="match-bottom"><div role="status" class="muted">${lineupError || (done ? '試合終了' : running ? '観戦中' : '停止しました')}</div>
      ${done ? html`${statsButton}${doneButton}` : html`${skipButton}<button disabled=${calc.disabled} onClick=${calc.open}>指定分まで計算</button>${playButton}`}</footer>
    ${lineup?html`<${LiveLineup} view=${view} persons=${persons} busy=${busy} send=${editLineup} onBack=${()=>setLineup(false)} onResume=${()=>{setLineup(false);setRunning(true);}}/>`:null}
    ${calc.dialog}
    ${statsOpen ? html`<${MatchStatsDialog} stats=${view.stats} input=${view.input} names=${names} persons=${persons} sides=${['', '']} nationIds=${nationalOpponent?['jpn',nationalOpponent]:null} score=${f.score} onClose=${() => setStatsOpen(false)}/>` : null}</div>`;
}

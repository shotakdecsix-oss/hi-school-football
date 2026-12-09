// Jリーグモードの観戦（3D/2D・実況・スタッツ）と「結果だけ」。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { commentary } from '../sim/matchSession.js';
import { matchClockLabel, matchClockLong, pkKicks } from '../sim/matchClock.js';
import { goalNotices } from './goalOverlay.js';
import { NamedScore, useMatchMax, useGoalQueue, GoalOverlay, AttackBadge, PitchButtons, pitch2d, BallHolder, Commentary, StatsMenuButton } from './matchView.js';
import { attackSign, attackSvg } from '../render/attackdir.js';
import { matchKits } from '../data/kits.js';
import { pitchSvg, VIEWBOX } from '../render/view2d.js';
import { Pitch3D } from './match3d.js';
import { LiveStats, MatchStatsDialog } from './matchStats.js';
import { usePreference } from './preferences.js';
import { successSeason } from '../sim/success/weather.js';

class Client {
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
// mode: 'watch'（観戦） | 'skip'（結果だけ）
export function MatchView({ prepared, clubName, mode, onFinish, onBack }) {
  const [view, setView] = useState(null), [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const [running, setRunning] = useState(true), [speed, setSpeed] = useState(10), [busy, setBusy] = useState(false), [menu, setMenu] = useState(false);
  const [mode3d, setMode3d] = usePreference('success.3d', true, { valid: (v) => typeof v === 'boolean' });
  const [atk, setAtk] = usePreference('match.attack', 'on', { valid: (v) => v === 'on' || v === 'off' }), atkArrow = useRef(null);
  const { max, side, setSide, bare, blankTap, toggleMax } = useMatchMax();
  const [goals, setGoals] = useGoalQueue(), seen = useRef(0), client = useRef(null), alive = useRef(true), sent = useRef(false);
  const [panel, setPanel] = useState('実況'), [statsOpen, setStatsOpen] = useState(false);
  const finish = (r) => { if (!sent.current) { sent.current = true; onFinish(r); } };
  useEffect(() => {
    alive.current = true; client.current = new Client(); setError('');
    (async () => {
      try {
        if (mode === 'skip') { const r = await client.current.send('skip', { prepared }); if (alive.current) finish(r); return; }
        const v = await client.current.send('open', { prepared });
        if (alive.current) setView(v);
      } catch (e) { if (alive.current) setError(e.message); }
    })();
    return () => { alive.current = false; client.current.close(); };
  }, [attempt]);
  const runningRef = useRef(running), replayWas = useRef(false); runningRef.current = running;
  const onReplay = (on) => { if (on) { replayWas.current = runningRef.current; setRunning(false); } else if (replayWas.current) { replayWas.current = false; setRunning(true); } };
  useEffect(() => { const pause = () => { if (document.hidden) setRunning(false); }; document.addEventListener('visibilitychange', pause); return () => document.removeEventListener('visibilitychange', pause); }, []);
  useEffect(() => {
    if (!running || !view || view.finished || busy) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const v = await client.current.send('advance', { until: view.frame.t + speed, trail: mode3d ? 16 : 0 });
        if (cancelled || !alive.current) return;
        const scored = goalNotices(v.input, v.events, seen.current, v.frame.t);
        if (scored.length) setGoals((q) => [...q, ...scored]);
        seen.current = v.events.length;
        setView(v);
      } catch (e) { if (alive.current) setError(e.message); }
    }, 50);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [running, view, speed, busy]);
  const toResult = async () => {
    setBusy(true);
    try { const r = await client.current.send(view.finished ? 'result' : 'rest'); if (alive.current) finish(r); }
    catch (e) { if (alive.current) setError(e.message); }
  };
  if (error) return html`<div class="sx-body"><p class="sx-error" role="alert">${error}</p><button onClick=${() => setAttempt((n) => n + 1)}>もう一度</button><button onClick=${onBack}>戻る</button></div>`;
  if (!view) return html`<div class="sx-body sx-wait"><p role="status">試合を計算しています…</p><button onClick=${onBack}>戻る</button></div>`;
  const f = view.frame, done = view.finished, rules = view.input.rules, names = [clubName, prepared.opponent];
  const colors = matchKits(prepared.kits, prepared.fixture.isHome ? 0 : 1);
  const persons = Object.fromEntries(prepared.rosters[0].map((p) => [p.id, p]));
  const title = `${prepared.cup ? prepared.cup.name : `第${prepared.round + 1}節`} ${prepared.fixture.isHome ? 'ホーム' : 'アウェー'}`;
  const kicks = done ? pkKicks(view.events) : null, pkText = kicks?.[0].length ? ` (PK ${kicks.map((k) => k.filter((v) => v === 1).length).join('-')})` : ''; // カップ戦のPK戦
  const ex = attackSign(f.half), color = colors?.[0]?.shirt;
  const two = mode3d ? '' : pitchSvg() + (atk === 'on' && !bare ? attackSvg(ex, color || '#e8453c') : '') + pitch2d(f, colors, (k, slot) => view.players[k][slot]?.no ?? '');
  const playButton = html`<button class="primary" onClick=${() => setRunning(!running)}>${running ? '⏸ 止める' : '▶ 再開'}</button>`;
  const speedSelect = html`<select aria-label="再生速度" value=${speed} onClick=${(e) => e.stopPropagation()} onChange=${(e) => { setSpeed(+e.currentTarget.value); setMenu(false); }}>${SPEEDS.map((n) => html`<option value=${n}>×${n}</option>`)}</select>`;
  const skipButton = html`<button disabled=${busy} onClick=${toResult}>⏭ スキップして結果へ</button>`;
  const doneButton = html`<button class="primary" disabled=${busy} onClick=${toResult}>次へ</button>`;
  const statsButton = done && view.stats ? html`<button onClick=${() => setStatsOpen(true)}>試合後データ</button>` : null;
  return html`<div class=${`match-screen sx-match${max ? ' pitch-max' : ''}${max && side ? ' side-open' : ''}${panel === 'スタッツ' ? ' stats-open' : ''}${max && bare ? ' bare' : ''}`}>
    <${GoalOverlay} goal=${goals[0]} names=${names}/>
    <header class="match-score"><span class="match-title">${title}</span><${NamedScore} names=${names} score=${f.score} colors=${colors}/><span class="match-clock">${done ? '試合終了' : matchClockLong(rules, view.events, f.t, f)}</span>${speedSelect}</header>
    <section class="match-pitch">${mode3d ? html`<${Pitch3D} frame=${f} trail=${view.trail} events=${view.events} cues=${view.cues} colors=${colors} players=${view.players} input=${view.input} persons=${persons} onReplay=${onReplay} onBlankTap=${blankTap} attack=${bare ? 'off' : atk} attackArrow=${atkArrow} skySeason=${successSeason(prepared.season, prepared.day)}/>` :
        html`<svg onClick=${blankTap} viewBox=${VIEWBOX} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: two }}/></svg>`}
      <${AttackBadge} ex=${ex} on=${atk} onToggle=${() => setAtk(atk === 'on' ? 'off' : 'on')} arrowRef=${atkArrow} mode3d=${mode3d} color=${color}/>
      <${PitchButtons} mode3d=${mode3d} onMode=${() => setMode3d(!mode3d)} max=${max} onMax=${() => toggleMax(!max)}/>
      ${max ? html`<div class="pitch-max-bar"><${NamedScore} names=${names} score=${f.score} colors=${colors}/><small>${done ? '終了' : matchClockLabel(rules, view.events, f.t, f)}</small>${done ? doneButton : html`${playButton}<button class="bar-more" aria-label="操作メニュー" aria-expanded=${menu} onClick=${() => setMenu((m) => !m)}>☰</button>
        <div class=${`bar-menu${menu ? ' open' : ''}`} role="menu" onClick=${() => setMenu(false)}><label>速度 ${speedSelect}</label><button onClick=${() => { setRunning(false); setPanel('実況'); setSide(true); }}>実況</button><${StatsMenuButton} panel=${panel} setPanel=${setPanel} setSide=${setSide}/>${skipButton}</div>`}</div>` : null}
      <${BallHolder} frame=${f} players=${view.players}/>
      ${done ? html`<div class="sx-fulltime"><h2>試合終了 ${f.score.join(' - ')}${pkText}</h2>${statsButton}${doneButton}</div>` : null}</section>
    <aside class="match-side">${max && side ? html`<button class="side-close" onClick=${() => setSide(false)}>✕ 閉じて観戦に戻る</button>` : null}
      <div class="match-tabs">${['実況', 'スタッツ'].map((p) => html`<button aria-pressed=${panel === p} onClick=${() => setPanel(p)}>${p}</button>`)}</div>
      <div class="match-panel">${panel === 'スタッツ' ? html`<${LiveStats} load=${() => client.current.send('stats')} tick=${f.t} finished=${done} input=${view.input} names=${names} persons=${persons}/>` :
        html`<${Commentary} rules=${rules} events=${view.events} lines=${commentary(view.input, view.events, { names })}/>`}</div></aside>
    <footer class="match-bottom"><div role="status" class="muted">${done ? '試合終了' : running ? '観戦中' : '停止しました'}</div>
      ${done ? html`${statsButton}${doneButton}` : html`${skipButton}${playButton}`}</footer>
    ${statsOpen ? html`<${MatchStatsDialog} stats=${view.stats} input=${view.input} names=${names} persons=${persons} sides=${['', '']} onClose=${() => setStatsOpen(false)}/>` : null}</div>`;
}

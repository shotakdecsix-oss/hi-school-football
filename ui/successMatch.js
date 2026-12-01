// 試合前（起用・要求・個人指示・見方）と、試合（観戦・ハイライト・スキップ）。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { HZ, EVENT } from '../sim/matchSession.js';
import { slotPositions } from '../sim/friendly.js';
import { overall, HERO_ID } from '../sim/success/player.js';
import { standings } from '../sim/success/league.js';
import { SCENES } from '../sim/success/scenes.js';
import { matchClockLabel } from '../sim/matchClock.js';
import { schoolKit, matchKits } from '../data/kits.js';
import { pitchSvg, actorsSvg, VIEWBOX } from '../render/view2d.js';
import { Pitch3D } from './match3d.js';
import { usePreference } from './preferences.js';
import { Requests } from './successWeek.js';
import { highlights, heroBubble, timedFruits, starView } from './successHighlight.js';
import { STATUS_NAMES, STYLE_TEXT, ability } from './successText.js';

const SEGMENTS = [['stay', '位置どり', ['後ろに残る', '指示なし', '前に残る']], ['shoot', '仕掛け', ['つなぐ', '指示なし', '撃つ']], ['free', '動き', ['持ち場を守る', '指示なし', '自由に動く']]];
function Lineup({ title, lineup, style }) {
  const positions = slotPositions(lineup.formation);
  const row = (p, pos) => html`<li class=${p.id === HERO_ID ? 'own-row' : ''}><b>${pos}</b><span>${p.id === HERO_ID ? '★' : ''}${p.name.join(' ')}</span><small>${ability(overall(p))}</small></li>`;
  return html`<details open><summary>${title}（${lineup.formation}・${STYLE_TEXT[style]}）</summary><ol class="sx-lineup">${lineup.starters.map((p, i) => row(p, positions[i]))}</ol>
    <p class="muted">ベンチ</p><ol class="sx-lineup">${lineup.bench.map((p) => row(p, p.play.mainPosition))}</ol></details>`;
}
function Instructions({ prepared, onInstr }) {
  const value = prepared.instr ?? {}, opp = prepared.lineups[1], positions = slotPositions(opp.formation);
  const set = (key, v) => { const next = { ...value }; if (v === undefined) delete next[key]; else next[key] = v; onInstr(Object.keys(next).length ? next : null); };
  return html`<div class="sx-instr"><h3>個人指示</h3>
    ${SEGMENTS.map(([key, name, labels]) => html`<div class="sx-seg" role="group" aria-label=${name}><span>${name}</span>${[-1, 0, 1].map((v, i) => html`<button aria-pressed=${(value[key] ?? 0) === v} onClick=${() => set(key, v || undefined)}>${labels[i]}</button>`)}</div>`)}
    <label>マンマーク<select value=${value.mark ?? ''} onChange=${(e) => set('mark', e.currentTarget.value === '' ? undefined : +e.currentTarget.value)}><option value="">指示なし</option>
      ${opp.starters.map((p, i) => (i ? html`<option value=${i}>${positions[i]} ${p.name.join(' ')}（${ability(overall(p))}）</option>` : null))}</select></label>
    <p class="muted">試合中は変えられません。</p></div>`;
}
export function PreMatch({ state, prepared, onInstr, onPlay, onBack }) {
  const table = standings(state.league, state.seed), opponent = table.find((t) => t.name === prepared.opponent), plays = prepared.status === 'start' || prepared.status === 'bench';
  const cond = prepared.rosters[0].find((p) => p.id === HERO_ID).play.cond;
  return html`<div class="sx-body sx-two"><section class="card">
      <h2>第${prepared.round + 1}節 ${prepared.fixture.isHome ? 'ホーム' : 'アウェー'} vs ${prepared.opponent}${state.round ? `（${opponent.rank}位）` : ''}</h2>
      <p class=${`sx-status sx-${prepared.status}`}>監督の発表：<strong>${STATUS_NAMES[prepared.status]}</strong></p>
      <p class="muted">練習後の疲労 ${cond.fatigue} ・ 意識 ${prepared.focus ? SCENES[prepared.focus.scene].name : 'なし'}</p>
      <${Requests} match=${prepared.request.match} season=${prepared.request.season}/>
      ${plays ? html`<${Instructions} prepared=${prepared} onInstr=${onInstr}/>` : html`<p>今節は出番がありません。結果だけ確認します。</p>`}
      <div class="sx-next"><button onClick=${onBack}>練習に戻る</button>
        ${plays ? html`<button onClick=${() => onPlay('watch')}>観戦</button><button class="primary" onClick=${() => onPlay('highlight')}>ハイライト</button><button onClick=${() => onPlay('skip')}>スキップ</button>` :
          html`<button class="primary" onClick=${() => onPlay('skip')}>結果を見る</button>`}</div></section>
    <section class="card"><${Lineup} title="自クラブ" lineup=${prepared.lineups[0]} style=${state.manager.style}/>
      <${Lineup} title=${prepared.opponent} lineup=${prepared.lineups[1]} style=${state.league.clubs.find((c) => c.name === prepared.opponent).style}/></section></div>`;
}

class Client {
  constructor() {
    this.worker = new Worker(new URL('./successWorker.js', import.meta.url), { type: 'module' });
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
export function MatchView({ prepared, mode: first, onFinish, onBack }) {
  const [mode, setMode] = useState(first), [result, setResult] = useState(null), [view, setView] = useState(null), [error, setError] = useState('');
  const [running, setRunning] = useState(true), [speed, setSpeed] = useState(first === 'highlight' ? 2 : 10), [bubble, setBubble] = useState(null), [fruit, setFruit] = useState(0), [label, setLabel] = useState('');
  const [mode3d, setMode3d] = usePreference('success.3d', true, { valid: (v) => typeof v === 'boolean' });
  const client = useRef(null), alive = useRef(true), scenes = useRef([]), scene = useRef(0), sent = useRef(false), retry = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const finish = (r) => { if (!sent.current) { sent.current = true; onFinish(r); } };
  useEffect(() => {
    alive.current = true; client.current = new Client(); setError('');
    (async () => {
      try {
        const r = await client.current.send('prepare', { prepared });
        if (!alive.current) return;
        if (first === 'skip') { finish(r); return; }
        scenes.current = highlights(prepared, r); scene.current = 0;
        const v = await client.current.send('open');
        if (alive.current) { setResult(r); setView(v); }
      } catch (e) { if (alive.current) setError(e.message); }
    })();
    return () => { alive.current = false; client.current.close(); };
  }, [attempt]);
  // 他のアプリへ移っている間は止める
  useEffect(() => { const pause = () => { if (document.hidden) setRunning(false); }; document.addEventListener('visibilitychange', pause); return () => document.removeEventListener('visibilitychange', pause); }, []);
  useEffect(() => {
    if (!running || !view || view.finished || !result) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const t = view.frame.t;
        let until = t + speed, jump = false;
        if (mode === 'highlight') {
          while (scene.current < scenes.current.length && scenes.current[scene.current].to <= t) scene.current++;
          const s = scenes.current[scene.current];
          if (!s) { until = Number.MAX_SAFE_INTEGER; jump = true; setLabel(''); }
          else if (t < s.from) { until = s.from; jump = true; setLabel(s.label); }
          else { until = Math.min(until, s.to); setLabel(s.label); }
        }
        const v = await client.current.send('advance', { until, trail: !jump && mode3d ? 16 : 0 });
        if (cancelled || !alive.current) return;
        const end = v.frame.t;
        if (jump) v.cues = []; // 飛ばした間の吹き出しは出さない
        else {
          const b = heroBubble(result, t, end);
          if (b) setBubble({ ...b, key: end });
          if (timedFruits(prepared.focus?.scene, result).some((f) => f > t && f <= end)) setFruit((n) => n + 1);
        }
        setView(v);
      } catch (e) { if (alive.current) setError(e.message); }
    }, 50);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [running, view, speed, mode, result]);
  useEffect(() => { if (!bubble) return; const t = setTimeout(() => setBubble(null), 2200); return () => clearTimeout(t); }, [bubble?.key]);
  const [banner, setBanner] = useState(false);
  useEffect(() => { if (!fruit) return; setBanner(true); const t = setTimeout(() => setBanner(false), 2800); return () => clearTimeout(t); }, [fruit]);

  const f = view?.frame, shown = view ? starView(view) : null;
  // 主人公の足元に選手の目印を出す（3D）
  const heroAt = shown ? shown.players[0].findIndex((p) => p?.id === HERO_ID) : -1;
  useEffect(() => { if (mode3d && heroAt >= 0) window.view3d?.setSelected(heroAt); });
  if (error) return html`<div class="sx-body"><p class="sx-error" role="alert">${error}</p><button onClick=${() => setAttempt((n) => n + 1)}>もう一度</button><button onClick=${onBack}>試合前に戻る</button></div>`;
  if (!view || !result) return html`<div class="sx-body sx-wait"><p role="status">試合を計算しています…</p><button onClick=${onBack}>試合前に戻る</button></div>`;
  const colors = matchKits([schoolKit(null, 'success-own'), schoolKit(null, prepared.opponent)], prepared.fixture.isHome ? 0 : 1);
  const persons = Object.fromEntries(prepared.rosters[0].map((p) => [p.id, p]));
  let two = '';
  if (!mode3d) { let i = 0; two = actorsSvg(f, false, { colors }).replace(/(<text\b[^>]*>)[^<]*(<\/text>)/g, (_, a, b) => { const slot = i++, p = shown.players[Math.floor(slot / 11)][slot % 11]; return a + (p?.id === HERO_ID ? '★' : p?.no ?? '') + b; }); }
  return html`<div class="sx-match">
    <header class="sx-score"><span>${prepared.fixture.isHome ? 'ホーム' : 'アウェー'}</span><strong>自クラブ ${f.score[0]} - ${f.score[1]} ${prepared.opponent}</strong>
      <span>${view.finished ? '試合終了' : matchClockLabel(view.input.rules, view.events, f.t, f)}</span></header>
    <section class="match-pitch sx-pitch">${mode3d ? html`<${Pitch3D} frame=${f} trail=${view.trail} events=${view.events} cues=${view.cues} colors=${colors} players=${shown.players} input=${shown.input} persons=${persons}/>` :
        html`<svg viewBox=${VIEWBOX} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: pitchSvg() + two }}/></svg>`}
      <button class="pitch-mode" onClick=${() => setMode3d(!mode3d)}>${mode3d ? '2D' : '3D'}</button>
      ${mode === 'highlight' && label && !view.finished ? html`<p class="sx-scene">${label}</p>` : null}
      ${banner ? html`<div class="sx-fruit" role="status">練習の成果！<small>${SCENES[prepared.focus.scene].name}</small></div>` : null}
      ${bubble && !view.finished ? html`<p class=${`sx-bubble sx-bubble-${bubble.style}`} role="status">★ ${bubble.text}</p>` : null}
      ${heroAt < 0 && !view.finished ? html`<p class="sx-benched">★ はピッチの外です</p>` : null}
      ${view.finished ? html`<div class="sx-fulltime"><h2>試合終了 ${f.score.join(' - ')}</h2>${result.judge.fruits.length ? html`<p>練習の成果 ${result.judge.fruits.length}回！</p>` : null}<button class="primary" onClick=${() => finish(result)}>試合後レポートへ</button></div>` : null}</section>
    <footer class="sx-controls">${view.finished ? null : html`<button onClick=${() => setRunning(!running)}>${running ? '一時停止' : '再開'}</button>
      <select aria-label="再生速度" value=${speed} onChange=${(e) => setSpeed(+e.currentTarget.value)}>${SPEEDS.map((n) => html`<option value=${n}>×${n}</option>`)}</select>
      <button onClick=${() => { setMode(mode === 'watch' ? 'highlight' : 'watch'); setSpeed(mode === 'watch' ? 2 : 10); setLabel(''); scene.current = 0; }}>${mode === 'watch' ? 'ハイライトに切替' : '観戦に切替'}</button>
      <button onClick=${() => finish(result)}>スキップして結果へ</button>`}</footer></div>`;
}

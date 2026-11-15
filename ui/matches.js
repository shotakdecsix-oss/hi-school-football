import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { FORMATIONS } from '../data/formations.js';
import { TACTICS, normTactics } from '../data/tactics.js';
import { STYLES } from '../data/styles.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import { ownPlayers, primaryPosition } from '../sim/players.js';
import { automaticLineup, baseSetup, slotPositions, positionFactor, prepareFriendly } from '../sim/friendly.js';
import { commentary, HZ, EVENT } from '../sim/matchSession.js';
import { dateLabel } from '../sim/clock.js';
import { pitchSvg, actorsSvg, VIEWBOX } from '../render/view2d.js';
import { SchedulePanel } from './schedule.js';
import { dueMatch, nextOwnMatch, eligibleFor, prepareOfficial, opponentId } from '../sim/competitions.js';

const timeLabel = tick => `${Math.floor(tick / HZ / 60)}:${String(Math.floor(tick / HZ) % 60).padStart(2, '0')}`;
export function TacticControls({ value, onChange, disabled = false }) {
  return html`<div class="tactic-controls"><div class="actions">${Object.values(STYLES).map(style => html`<button disabled=${disabled} onClick=${() => onChange(normTactics(style.tac))}>${style.name}</button>`)}</div>
    ${TACTICS.map(t => html`<label class="tactic-row"><span>${t.name}${!t.on ? '（未実装）' : ''}</span>
      <select aria-label=${t.name} disabled=${disabled || !t.on} value=${value[t.key]} onChange=${e => onChange({ ...value, [t.key]: +e.currentTarget.value })}>
        ${[-1, -.5, 0, .5, 1].map(v => html`<option value=${v}>${v === 0 ? '標準' : `${v < 0 ? t.lo : t.hi}${Math.abs(v) === .5 ? '（少し）' : ''}`}</option>`)}
      </select></label>`)}</div>`;
}
export function MatchesHub({ state, busy, onBaseSave, onStart, onReplay }) {
  const [fixtureId, setFixtureId] = useState(() => dueMatch(state)?.id || null);
  const fixture = fixtureId && !state.matches[fixtureId]?.res ? state.matches[fixtureId] : null;
  const eligible = eligibleFor(state, fixture);
  const [setup, setSetup] = useState(() => baseSetup(state, eligibleFor(state, dueMatch(state)))), [tab, setTab] = useState('先発・控え'), [notice, setNotice] = useState('');
  const players = ownPlayers(state).filter(eligible), positions = slotPositions(setup.formation);
  const nextFixture = nextOwnMatch(state);
  const history = Object.values(state.matches).filter(m => m.own && m.res).reverse();
  function select(index, id) {
    const selection = setup.selection.slice(), other = selection.indexOf(id);
    if (other >= 0) selection[other] = selection[index];
    selection[index] = id; setSetup({ ...setup, selection });
  }
  return html`<main class="match-hub"><section class="setup-list card">
    <div class="match-tabs">${['先発・控え', 'チーム指示', '日程・大会', '試合履歴'].map(t => html`<button aria-pressed=${tab === t} onClick=${() => setTab(t)}>${t}</button>`)}</div>
    ${tab === '先発・控え' ? html`<div class="setup-heading"><label>陣形 <select aria-label="陣形" value=${setup.formation} onChange=${e => setSetup({ ...setup, formation: e.currentTarget.value })}>${Object.keys(FORMATIONS).map(f => html`<option>${f}</option>`)}</select></label><button disabled=${busy} onClick=${() => setSetup({ ...setup, selection: automaticLineup(state, setup.formation, eligible) })}>適性から自動選出</button></div>
      ${setup.selection.map((id, i) => {
        const p = state.persons[id], pos = positions[i];
        return html`<label class="lineup-row"><span>${i < 11 ? `${i + 1} ${pos}` : `控え ${i - 10}`}</span>
          <select aria-label=${i < 11 ? `先発${i + 1} ${pos}` : `控え${i - 10}`} value=${id} onChange=${e => select(i, e.currentTarget.value)}>${players.map(p => html`<option value=${p.id}>${p.play.no} ${p.name.join(' ')} · ${primaryPosition(p)} · ${p.grade}年</option>`)}</select>
          <small class=${i < 11 && p.play.pos[pos] < 10 ? 'error' : 'muted'}>${i < 11 ? `適性${p.play.pos[pos]}/20 · ${Math.round(positionFactor(p, pos) * 100)}%` : primaryPosition(p)}<br/>疲労${p.play.cond.fatigue} ${p.play.cond.form>0?'↑':p.play.cond.form<0?'↓':'→'}</small></label>`;
      })}` : tab === 'チーム指示' ? html`<${TacticControls} value=${setup.tactics} onChange=${tactics => setSetup({ ...setup, tactics })} />` : tab === '日程・大会' ? html`
        <${SchedulePanel} state=${state} busy=${busy} onReplay=${onReplay} onPrepare=${m => { setFixtureId(m.id); setSetup(baseSetup(state, eligibleFor(state,m))); setTab('先発・控え'); setNotice('公式戦の先発を確認してください'); }} />` : html`
        ${history.length ? history.map(m => html`<section class="history-row"><div><strong>${m.res.h} - ${m.res.a}${m.res.pk ? ` PK ${m.res.pk.join('-')}` : ''}</strong> ${state.schools[opponentId(state,m)].name}<p class="muted">${dateLabel(m.day)} · ${state.comps[m.comp].name || '練習試合'}</p></div><button disabled=${busy} onClick=${() => onReplay(m)}>結果・再生</button></section>`) : html`<p>まだ試合の記録はありません。</p>`}`}
    </section><aside class="setup-details card"><h2>${fixture ? '公式戦の準備' : '練習試合'}</h2><p>相手：${fixture ? state.schools[opponentId(state,fixture)].name : '練習相手（仮）'}</p>
      ${fixture ? html`<p>${state.comps[fixture.comp].name}</p><p class="notice">試験用の仮規定：${fixture.rules.half}分ハーフ${fixture.rules.ko ? `・${fixture.rules.et ? `延長${fixture.rules.et}分ハーフ` : '延長なし'}・PKあり` : '・引き分けあり'}</p>${state.comps[fixture.comp].code === 'rookie' ? html`<p>新人戦：1・2年生のみ（試験規定）</p>` : null}` : html`<p>自校の各位置と同程度の能力から生成します。</p><p class="muted">前後半45分 · 延長・PKなし</p>`}<p class="muted">交代5人／3機会（ハーフタイムを除く）</p>
      <p class="muted">適性が低い位置では技術・判断が最大20%下がります。元の能力は変わりません。</p>
      <p class="muted">疲労・調子も試合に反映されます。疲れた選手を休ませるか、控えと交代できます。</p>
      <p class="muted">${nextFixture ? `次の公式戦：${dateLabel(nextFixture.day)}` : '公式戦の予定はありません'}</p><p role="status">${notice}</p>
      <div class="actions"><button disabled=${busy} onClick=${async () => { if (await onBaseSave(setup)) setNotice('基本スタメンと戦術を保存しました'); }}>基本設定を保存</button><button class="primary" disabled=${busy} onClick=${() => {
        try { onStart(fixture ? prepareOfficial(state, setup, fixture.id) : prepareFriendly(state, setup), setup); } catch(e) { setNotice(e.message); }
      }}>${fixture ? '公式戦を始める' : '練習試合を始める'}</button>${fixture ? html`<button disabled=${busy} onClick=${() => { setFixtureId(null); setSetup(baseSetup(state)); }}>練習試合へ</button>` : dueMatch(state) ? html`<button onClick=${() => { const m = dueMatch(state); setFixtureId(m.id); setSetup(baseSetup(state,eligibleFor(state,m))); }}>今日の公式戦へ</button>` : null}</div>
    </aside></main>`;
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
  fail(message) { for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error(message)); } this.pending.clear(); }
  send(type, args = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.serial;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('試合計算が時間内に応答しませんでした')); this.worker.terminate(); }, 60000);
      this.pending.set(id, { resolve, reject, timer }); this.worker.postMessage({ id, type, ...args });
    });
  }
  close() { this.worker.terminate(); this.fail('試合画面を閉じました'); }
}

export function MatchScreen({ session, record, onFinish, onClose }) {
  const replay = !!record;
  const rules = session.input.rules, maxMinute = 2 * (rules.half + rules.et);
  const [view, setView] = useState(null), [running, setRunning] = useState(false), [busy, setBusy] = useState(true);
  const [error, setError] = useState(''), [status, setStatus] = useState(replay ? '記録を照合中…' : 'キックオフの準備中…');
  const [speed, setSpeed] = useState(60), [stops, setStops] = useState({ [EVENT.GOAL]: true, [EVENT.HALF]: true });
  const [minute, setMinute] = useState(''), [panel, setPanel] = useState('実況');
  const [tactics, setTactics] = useState(normTactics(session.input.teams[0].tactics));
  const [subSlot, setSubSlot] = useState(0), [subBench, setSubBench] = useState(0), [saved, setSaved] = useState(replay);
  const client = useRef(null), mounted = useRef(false), locked = useRef(true), latest = useRef(null);
  function display(v) { latest.current = v; setView(v); }
  async function request(type, args, text = '') {
    if (locked.current) return null;
    locked.current = true; setBusy(true); setError('');
    try { const v = await client.current.send(type, args); if (mounted.current) { display(v); if (text) setStatus(text); } return v; }
    catch (e) { if (mounted.current) { setError(e.message); setRunning(false); } return null; }
    finally { locked.current = false; if (mounted.current) setBusy(false); }
  }
  useEffect(() => {
    mounted.current = true;
    async function start() {
      try {
        if (replay && record.own.engine !== ENGINE_VERSION) { setStatus('エンジンの版が違うため、結果の要約だけ表示します。'); return; }
        client.current = new MatchClient();
        let v = await client.current.send('start', { input: session.input });
        if (replay) {
          await client.current.send('advance', { until: Infinity, stops: {} });
          const result = await client.current.send('result');
          if (result.check !== record.own.check) { setStatus('記録のチェック値が一致しないため、結果の要約だけ表示します。'); return; }
          v = await client.current.send('start', { input: session.input });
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
      const t = view.frame.t, target = minute !== '' ? +minute * 60 * HZ : Infinity;
      const until = Math.min(t + Math.max(1, Math.round(speed * HZ / 20)), target > t ? target : Infinity);
      const v = await request('advance', { until, stops });
      if (v && (v.stopped || v.finished || v.frame.t === target)) {
        setRunning(false); setStatus(v.finished ? '試合終了' : v.stopped === EVENT.HALF ? 'ハーフタイム。交代・指示を変更できます。' : '区切りで停止しました。');
        if (v.frame.t === target) setMinute('');
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [running, view?.frame.t, speed, stops, minute]);
  useEffect(() => {
    const pause = () => { setRunning(false); };
    document.addEventListener('visibilitychange', pause); window.addEventListener('blur', pause);
    return () => { document.removeEventListener('visibilitychange', pause); window.removeEventListener('blur', pause); };
  }, []);
  async function finishCalculation() {
    setRunning(false); setStatus('終了まで計算中…');
    const v = await request('advance', { until: Infinity, stops: {} });
    if (v) setStatus('試合終了');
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
  const currentPlayers = view?.players[0] || session.input.teams[0].players;
  const reserved = view?.input.changes.filter(c => c.type === 'sub' && c.k === 0) || [];
  const shots = view?.shots || record?.own.sum.st.shots || [0, 0];
  const savedScore = record ? record.own.selfAway ? [record.res.a,record.res.h] : [record.res.h,record.res.a] : [0,0];
  const score = f?.score || savedScore;
  const canIntervene = !!view && !running && !busy && !view.finished && f.half !== 5 && !replay;
  // 既存actorsSvgはスロット番号表示。図の数字をSVGのtextContentとして重ねる。
  let pitch = f ? actorsSvg(f) : '';
  if (f) { let i = 0; pitch = pitch.replace(/(<text\b[^>]*>)[^<]*(<\/text>)/g, (_, a, b) => a + view.players[Math.floor(i / 11)][i++ % 11].no + b); }
  return html`<main class="match-screen">
    <header class="match-score"><span class="match-title" title=${session.title || '練習試合'}>${replay ? '記録再生' : session.title || '練習試合'}${rules.ko ? '（仮規定）' : ''}</span><strong><span class="home-dot">●</span> 自校 ${score[0]} - ${score[1]} 相手 <span class="away-dot">●</span></strong><span class="match-clock">${f ? f.half === 5 ? 'PK戦' : timeLabel(f.t) : '―'} ${f?.half === 5 ? `${f.pk.join('-')} ` : ''}${view?.finished ? '終了' : running ? '進行中' : '停止'}</span>
      <select aria-label="再生速度" value=${speed} onChange=${e => setSpeed(+e.currentTarget.value)}>${[1, 10, 30, 60, 180, 600].map(n => html`<option value=${n}>×${n}</option>`)}</select></header>
    <section class="match-pitch"><svg viewBox=${VIEWBOX} role="img" aria-label="試合の2Dピッチ" preserveAspectRatio="xMidYMid meet"><g dangerouslySetInnerHTML=${{ __html: pitchSvg() + pitch }} /></svg>
      ${f?.own >= 0 ? html`<div class="ball-holder">ボール保持：${view.players[Math.floor(f.own / 11)][f.own % 11].no} ${view.players[Math.floor(f.own / 11)][f.own % 11].name}</div>` : null}
      ${!f && record ? html`<div class="summary-overlay"><h2>${score.join(' - ')}</h2><p>${record.res.pk ? `PK ${record.res.pk.join('-')}（ホーム・アウェイ順）` : ''}</p><p>保存された試合結果</p></div>` : null}
    </section>
    <aside class="match-side"><div class="match-tabs">${['実況', '指示', '交代', '停止'].map(p => html`<button aria-pressed=${panel === p} onClick=${() => { setRunning(false); setPanel(p); }}>${p}</button>`)}</div>
      <div class="match-panel">
      ${panel === '実況' ? html`<p>シュート ${shots[0]} - ${shots[1]}</p><p class="muted">パス・保持率：未確認</p>
        <ol class="commentary">${(view ? log : commentary(session.input, record?.own.sum.ev || [])).slice().reverse().map(e => html`<li class=${e.type === EVENT.GOAL ? 'notice' : ''}><time>${timeLabel(e.t)}</time> ${e.text}</li>`)}</ol>` : panel === '指示' ? html`
          <p class="muted">停止中に変更して適用します。PK戦中の変更はできません。試合中の陣形変更は後で追加します。</p><${TacticControls} value=${tactics} disabled=${!canIntervene} onChange=${setTactics} /><button class="primary" disabled=${!canIntervene} onClick=${() => request('tactics', { tactics }, 'チーム指示を変更しました')}>指示を適用</button>` : panel === '交代' ? html`
          <p>交代は次の中断で実行します。</p><p class="muted">予約を含め ${reserved.length}/${f?.half >= 3 && f.half !== 5 ? 6 : 5}人 · 通常3機会、延長は追加1人・1機会</p>
          <label>下げる選手<select aria-label="下げる選手" value=${subSlot} disabled=${!canIntervene} onChange=${e => setSubSlot(+e.currentTarget.value)}>${currentPlayers.map((p, i) => html`<option value=${i}>${slotPositions(session.input.teams[0].formation)[i]} ${p.no} ${p.name}</option>`)}</select></label>
          <label>入れる控え<select aria-label="入れる控え" value=${subBench} disabled=${!canIntervene} onChange=${e => setSubBench(+e.currentTarget.value)}>${session.input.teams[0].bench.map((p, i) => html`<option value=${i} disabled=${reserved.some(c => c.bench === i)}>${p.no} ${p.name}${reserved.some(c => c.bench === i) ? '（予約・出場済）' : ''}</option>`)}</select></label>
          <button class="primary" disabled=${!canIntervene} onClick=${() => request('sub', { slot: subSlot, bench: subBench }, '交代を予約しました。次の中断で入ります。')}>交代を予約</button>
          ${reserved.map(c => html`<p class="muted">${timeLabel(c.t)} ${session.input.teams[0].bench[c.bench].name}：${view.events.some(e => e[1] === EVENT.SUB && e[2] === 0 && e[3] === c.slot && e[4] === c.bench) ? '処理済（実況を確認）' : '次の中断待ち'}</p>`)}` : html`
          <p>自動停止する場面</p>${[[EVENT.GOAL, 'ゴール'], [EVENT.SHOT, 'シュート'], [EVENT.HALF, 'ハーフタイム']].map(([id, text]) => html`<label class="stop-row"><input type="checkbox" checked=${!!stops[id]} onChange=${e => setStops({ ...stops, [id]: e.currentTarget.checked })} />${text}</label>`)}
          <label>指定時間（分）<input aria-label="指定時間（分）" type="number" min="1" max=${maxMinute} step="1" value=${minute} onInput=${e => { const n = +e.currentTarget.value; setMinute(e.currentTarget.value === '' ? '' : String(Math.max(1, Math.min(maxMinute, Math.round(n || 1))))); }} /></label><p class="muted">現在より先の時刻で停止します。</p>`}
      </div>
    </aside>
    <footer class="match-bottom"><div role="status" class=${error ? 'error' : 'muted'}>${error || (busy ? '計算・保存中…' : status)}${view?.finished ? html`<br/>計算 ${view.computeMs.toFixed(0)} ms（描画・通信を除く）` : null}</div>
      <button disabled=${busy} onClick=${() => { setRunning(false); onClose(saved || replay); }}>${saved ? '戻る' : '中止して戻る'}</button>
      ${view?.finished ? !saved ? html`<button class="primary" disabled=${busy} onClick=${saveResult}>結果を保存</button>` : null : html`<button disabled=${busy || !view} onClick=${finishCalculation}>終了まで計算</button><button class="primary" disabled=${!view || busy && !running} onClick=${() => { setRunning(!running); setStatus(running ? '停止しました' : '観戦中'); }}>${running ? '止める' : '再開'}</button>`}
    </footer>
  </main>`;
}

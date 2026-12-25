import {MatchPresetPicker} from './formationPreview.js';
// 日本代表監督モードの戦術画面（B23。SHO 2026-12-12: 高校モードと同じように、ベース戦術と試合戦術）。
// 画面は高校の部品をそのまま使い、state には代表の名簿を写した形（sim/national/tactics.js の schoolView）を渡す。
import { html, useState, useRef } from './vendor/preact-htm.js';
import { TacticsScreen, TacticControls, LineupEditor } from './tactics.js';
import { SetPieces } from './matchPlans.js';
import { PersonalInstructions } from './personalInstr.js';
import { ScreenHelp } from './coachHelp.js';
import { LineIcon } from './lineIcon.js';
import { hasStartingEleven, validateSetup } from '../sim/friendly.js';
import { ntView } from './nationalPlay.js';
import { baseTactics, saveTactics, removeTactics } from '../sim/national/tactics.js';
import { activeCaptain } from '../sim/national/captain.js';
import { squadPool } from '../sim/national/save.js';
import { rosterIds } from '../sim/national/cycle.js';
import { NationalCrest } from './nationalArt.js';
import { NationFlag } from './nationFlag.js';
import { TabRow, HeadRow } from './bars.js';

export function nationalView(state) {
  const byId = new Map(squadPool(state).map((p) => [p.id, p]));
  return ntView(state, rosterIds(state).map((id) => byId.get(id)));
}

// ベース戦術。onSave(tactics) は代表のセーブへ書く（失敗は例外）
export function BaseTactics({ state, busy, onSave, onBack }) {
  const view = nationalView(state);
  const [error, setError] = useState(''), [leave, setLeave] = useState(false), dirty = useRef(false);
  const run = async (make) => {
    try { setError(''); await onSave(make()); return true; } catch (e) { setError(e.message); return false; }
  };
  return html`<div class="nat-tactics">
    <${HeadRow} back=${html`<button onClick=${() => { if (dirty.current && !leave) setLeave(true); else onBack(); }}>◀ ${leave ? '保存せず戻る' : '戻る'}</button>`}>
      <${NationalCrest} size=${30}/><strong>ベース戦術</strong><small>「試合」で適用。招集後も引き継ぎ</small>${error ? html`<small class="sx-error" role="alert">${error}</small>` : null}</${HeadRow}>
    <${TacticsScreen} state=${view} busy=${busy} onDraft=${(d) => { dirty.current = !!d; if (!d) setLeave(false); }}
      onSave=${(setup) => run(() => saveTactics(view, setup))} onDelete=${(id) => run(() => removeTactics(view, id))}/></div>`;
}

const TABS = [['スタメン', 'player'], ['当日指示', 'instr'], ['セットプレー', 'tech'], ['個人指示', 'target']];
const MATCH_HELP = [
  '相手と大会を確認し、スタメン11人を選んで試合を開始します。',
  '当日指示・セットプレー・個人指示の変更はこの試合だけです。ベース戦術はホームの「戦術」で設定できます。',
];
// 試合戦術: この試合だけ（保存しない）。何も変えなければ onStart(null) = ベース戦術のとおり
export function MatchTactics({ state, opponent, opponentId, competition, busy, onStart, onBack }) {
  const [view] = useState(() => nationalView(state)), [first] = useState(() => baseTactics(view));
  const [setup, setSetup] = useState(first), [tab, setTab] = useState('スタメン'), [error, setError] = useState('');
  const complete = hasStartingEleven(setup.selection);
  const start = () => {
    try {
      const confirmed = { ...setup, selection: setup.selection.filter(Boolean) };
      validateSetup(view, confirmed, true);
      onStart(JSON.stringify(setup) === JSON.stringify(first) ? null : confirmed);
    } catch (e) { setError(e.message); }
  };
  const p = { state: view, setup, onChange: setSetup, busy };
  return html`<div class="nat-tactics"><${HeadRow} back=${html`<button onClick=${onBack}>◀ 戻る</button>`}
      main=${html`<button class="primary" disabled=${busy || !complete} onClick=${start}><${LineIcon} name="ball"/> 試合開始</button>`}>
    <span class="nat-tactics-duel"><${NationFlag} id="jpn" name="日本"/> 日本 <b>VS</b> <${NationFlag} id=${opponentId} name=${opponent}/> <strong>${opponent}</strong></span>
    <small>${competition}</small><small>🚩 ${activeCaptain(state.captain, view.schools.jpn.roster.map((id) => view.persons[id]))?.name.join(' ').trim() ?? '主将なし'}</small></${HeadRow}>
    <main class="coach-screen match-preparation soft-ui"><${TabRow} current=${tab} onSelect=${setTab} items=${TABS.map(([t, icon]) => ({ id: t, label: html`<${LineIcon} name=${icon}/> ${t}` }))}>
      <${ScreenHelp} topic="試合準備" lines=${MATCH_HELP}/></${TabRow}>
      <div class="screen-body">${tab === 'スタメン' ? html`<${MatchPresetPicker} ...${p}/><${LineupEditor} ...${p} compactPitch=${true}/>` : tab === '当日指示' ? html`<${TacticControls} value=${setup.tactics} disabled=${busy} onChange=${(tactics) => setSetup({ ...setup, tactics })}/>` :
        tab === 'セットプレー' ? html`<${SetPieces} ...${p}/>` : html`<${PersonalInstructions} ...${p} disabled=${busy}/>`}
        <p class="inline-notice" role="status">${error || (complete ? '' : 'スタメン11人を選んでください')}</p></div></main></div>`;
}

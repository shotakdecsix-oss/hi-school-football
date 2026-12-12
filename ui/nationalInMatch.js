// B23 代表の観戦中の戦術変更・交代。部品は高校モードのもの（指示・終盤の戦い方・交代・退場後の配置）をそのまま使う。
import { html, useState, useRef } from './vendor/preact-htm.js';
import { TacticControls } from './tactics.js';
import { LateModeBar, applyLateChoice, lateNotice } from './lateGame.js';
import { SubstitutionPanel } from './substitutions.js';
import { LiveZones } from './liveZones.js';
import { sentOffSlots } from '../sim/matchClock.js';
import { normTactics } from '../data/tactics.js';

export function useInMatch({ view, persons, canIntervene, send, onBack, onDone }) {
  const [draft, setDraft] = useState(null), [slot, setSlot] = useState(1), [bench, setBench] = useState(0);
  const [note, setNote] = useState(''), [error, setError] = useState(''), [late, setLate] = useState('stay'), [gone, setGone] = useState(null);
  const pre = useRef(null);
  const act = async (type, args, text = '') => {
    setError(''); setNote('');
    try { const v = await send(type, args); setNote(text); return v; } catch (e) { setError(e.message); return null; }
  };
  // いま効いているチーム指示 = 最後の変更。無ければ試合開始の指示
  const current = () => normTactics(view.input.changes.filter((c) => c.type === 'tac' && c.k === 0).at(-1)?.tactics ?? view.input.teams[0].tactics);
  const chooseLate = async (id) => {
    const r = applyLateChoice({ current: draft ?? current(), pre: pre.current, id });
    if (r.changed && !await act('tactics', { tactics: r.tactics }, lateNotice(id))) return;
    pre.current = r.pre; setDraft(null); setLate(id);
  };
  const tactics = () => {
    const red = sentOffSlots(view.events, view.frame.t);
    return html`<div class="nt-inmatch">
      ${red.length === 1 && red[0] > 0 ? html`<button disabled=${!canIntervene} onClick=${() => setGone(red[0])}>退場後の配置を変更</button>` : null}
      <${LateModeBar} mode=${late} disabled=${!canIntervene} onChoose=${chooseLate}/>
      <${TacticControls} value=${draft ?? current()} disabled=${!canIntervene} onChange=${setDraft}/>
      <button class="primary" disabled=${!canIntervene} onClick=${async () => { if (await act('tactics', { tactics: draft ?? current() }, 'チーム指示を変更しました')) setDraft(null); }}>指示を適用</button>
      <p role="status" class=${error ? 'error' : 'muted'}>${error || note || (canIntervene ? '' : '止めると変更できます')}</p></div>`;
  };
  const subs = () => html`<${SubstitutionPanel} session=${{ input: view.input }} view=${view} persons=${persons} slot=${slot} bench=${bench} onSlot=${setSlot} onBench=${setBench}
    onReserve=${(s, b) => act('sub', { slot: s, bench: b })} onSwap=${(a, b) => act('swap', { a, b })} onCancel=${(ref) => act('cancel', { ref })}
    onDone=${onDone} canIntervene=${canIntervene} onBack=${onBack} error=${error}/>`;
  const dialog = () => gone !== null && view ? html`<${LiveZones} key=${gone} view=${view} persons=${persons} gone=${gone} busy=${!canIntervene} onClose=${() => setGone(null)}
    onApply=${async (zones, roles) => { if (await act('zones', { zones, gone, roles }, '退場後の配置を変更しました')) setGone(null); }}/>` : null;
  return { tactics, subs, dialog };
}

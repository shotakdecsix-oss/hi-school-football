// 試合中の入れ替え（B10・G6）。交代画面（substitutions.js）の「入れ替え」タブ。2人を選ぶ → 入れ替え後の適性・能力を見る → 予約。
// 持ち場（役割・領域）はそのままで、立つ選手だけが入れ替わる。交代の枠・機会は使わない。実行は交代と同じ次の中断。
import { html, useState } from './vendor/preact-htm.js';
import { ROLE_NAME, ROLE_IMPORTANT } from '../data/roles.js';
import { currentRoles, abilityAtRole, aptitudeAtRole, slotPositions } from '../sim/friendly.js';
import { roleAbilityKeys } from '../sim/players.js';
import { AB } from '../engine/abil.js';
import { starsLabel } from '../sim/playerPresentation.js';
import { ABILITY_LABELS } from './abilityLabels.js';
import { PlayerLabel } from './playerLabel.js';
import { Fitness } from './substitutions.js';
import { INJURY_LABEL } from '../sim/matchEvents.js';

const SWAP_STATUS = { pending: '次の中断待ち', done: '入れ替え済み', failed: '不成立（退場・負傷・倒れている選手がいた）' };
const num = n => (Math.round(n * 10) / 10).toFixed(1);
const arrow = (a, b) => `${num(a)} → ${num(b)}`;
const diffClass = (a, b) => (b - a >= .5 ? 'swap-up' : a - b >= .5 ? 'swap-down' : '');

// 入れ替え後の姿: 選手 row（いま持ち場 from）が、持ち場 to（役割 role）に立つとき。適性と、新しい持ち場で大事な能力の前後
export function swapOutlook(input, row, from, to, roles) {
  const form = input.teams[0].formation, sh = input.teams[0].shape, positions = slotPositions(form, sh), p = row.player;
  const keys = (ROLE_IMPORTANT[roles[to]] || roleAbilityKeys(positions[to])).slice(0, 4);
  const now = abilityAtRole(p, form, from, roles[from], sh), next = abilityAtRole(p, form, to, roles[to], sh);
  return { aptNow: aptitudeAtRole(p.pos, form, from, roles[from], sh), aptNext: aptitudeAtRole(p.pos, form, to, roles[to], sh),
    keys: keys.map(k => ({ key: k, now: now[AB[k]], next: next[AB[k]] })) };
}

function SwapCard({ row, person, rating, from, to, roles, input, title }) {
  if (!row) return html`<section class="sub-player-card swap-card"><h3>${title}</h3><p class="muted">選手を選んでください</p></section>`;
  const p = row.player;
  if (to === undefined) return html`<section class="sub-player-card swap-card"><h3>${title}</h3><p class="swap-name"><b><${PlayerLabel} player=${person || p} name=${`${p.no} ${p.name}`}/></b></p><p class="muted">もう1人を選ぶと、入れ替え後の適性・能力が出ます</p><${Fitness} value=${row.fitness} compact=${true}/></section>`;
  const o = swapOutlook(input, row, from, to, roles);
  return html`<section class="sub-player-card swap-card"><h3>${title}</h3>
    <p class="swap-name"><b><${PlayerLabel} player=${person || p} name=${`${p.no} ${p.name}`}/></b><small> ${starsLabel(rating?.stars)}${row.card === 1 ? ' · 警告1枚' : ''}</small></p>
    <p class="swap-move">${ROLE_NAME[roles[from]]} <b>→ ${ROLE_NAME[roles[to]]}</b></p>
    <dl class="sub-facts"><div><dt>適性</dt><dd class=${diffClass(o.aptNow, o.aptNext)}>${o.aptNow} → ${o.aptNext} /20</dd></div></dl>
    <dl class="sub-abilities swap-abilities">${o.keys.map(k => html`<div><dt>${ABILITY_LABELS[k.key]}</dt><dd class=${diffClass(k.now, k.next)}>${arrow(k.now, k.next)}</dd></div>`)}</dl>
    <${Fitness} value=${row.fitness} compact=${true}/>
  </section>`;
}

// 予約の一覧。まだ実行されていない予約（次の中断待ち）だけ取り消せる。取り消しは2回押し（誤操作防止）
export function Reservations({ data, input, persons, onCancel, enabled }) {
  const [asking, setAsking] = useState(null);
  const label = r => html`<${PlayerLabel} player=${persons?.[r.player.id] || r.player} name=${`${r.player.no} ${r.player.name}`} grade=${true}/>`;
  const rows = [
    ...data.swaps.map(c => ({ key: `s${c.t}:${c.a}:${c.b}`, ref: { type: 'swap', a: c.a, b: c.b }, status: c.status,
      text: html`入れ替え ${label(data.current[c.a])} ⇄ ${label(data.current[c.b])}`, status_text: SWAP_STATUS[c.status] })),
    ...data.changes.map(c => { const p = input.teams[0].bench[c.bench];
      return { key: `u${c.t}:${c.slot}:${c.bench}`, ref: { type: 'sub', slot: c.slot, bench: c.bench }, status: c.status,
        text: html`${c.injury ? '負傷交代' : '交代'} ${label(c.outgoing ? { player: c.outgoing } : data.current[c.slot])} → ${p.no} ${p.name}`, status_text: { pending: '次の中断待ち', done: '交代済み', failed: '交代不成立' }[c.status] }; }),
  ];
  if (!rows.length) return null;
  return html`<details class="sub-queue" open><summary>予約・履歴</summary>${rows.map(r => html`<p class="swap-reservation" key=${r.key}>
    <span>${r.text}: <b>${r.status_text}</b></span>
    ${r.status === 'pending' ? (asking === r.key
      ? html`<span class="swap-confirm"><button class="danger" disabled=${!enabled} onClick=${async () => { setAsking(null); await onCancel(r.ref); }}>取り消す</button><button onClick=${() => setAsking(null)}>やめる</button></span>`
      : html`<button disabled=${!enabled} aria-label="予約を取り消す" onClick=${() => setAsking(r.key)}>取り消し</button>`) : null}</p>`)}</details>`;
}

export function SwapPanel({ data, view, persons, ratings, canIntervene, onReserve, onCancel, onDone, onBack, error }) {
  const [pick, setPick] = useState([]), [deciding, setDeciding] = useState(false);
  const input = view.input, form = input.teams[0].formation, positions = slotPositions(form, input.teams[0].shape), roles = currentRoles(input, 0, view.frame.t);
  const [a, b] = pick, A = data.current[a], B = data.current[b];
  const blocked = row => row.slot === 0 ? 'GK' : row.card === 2 ? '退場' : row.out ? `${INJURY_LABEL[row.injury]}・離脱` : row.pending ? '交代予約中' : row.swapPending ? '入れ替え予約中' : '';
  const choose = slot => setPick(pick.includes(slot) ? pick.filter(s => s !== slot) : pick.length >= 2 ? [pick[0], slot] : [...pick, slot]);
  const reason = !canIntervene ? '停止中に入れ替えできます（記録再生・PK戦・試合終了後を除く）' : pick.length < 2 ? '入れ替える2人を、出場中の一覧から選んでください' : '';
  const reserve = async () => { setDeciding(true); try { if (await onReserve(a, b)) { setPick([]); onDone?.(); } } finally { setDeciding(false); } };
  return html`<div class="sub-workbench swap-workbench"><section class="sub-roster" aria-label="入れ替える選手の一覧">
      <div class="sub-list-tabs"><span class="swap-hint">入れ替える2人をタップ <small>${pick.length}/2</small></span></div>
      <div class="sub-roster-scroll">${data.current.map(row => { const p = row.player, person = persons?.[p.id], why = blocked(row), mark = row.slot === a ? 'A' : row.slot === b ? 'B' : '';
        return html`<button class="sub-roster-row" aria-pressed=${!!mark} disabled=${!!why} onClick=${() => choose(row.slot)}>
          <span class="sub-row-name"><b>${mark ? html`<span class="swap-mark">${mark}</span>` : null}<${PlayerLabel} player=${person || p} name=${`${p.no} ${p.name}`}/></b><small>${ROLE_NAME[roles[row.slot]] || positions[row.slot]} · ${starsLabel(ratings?.[p.id]?.stars)}</small></span>
          ${why ? html`<span class="sub-row-status">${why}</span>` : html`<div class="sub-row-bottom"><${Fitness} value=${row.fitness} compact=${true}/></div>`}
        </button>`; })}</div></section>
    <div class="sub-detail"><div class="sub-comparison">
        <${SwapCard} title="A が移る" row=${A} person=${persons?.[A?.player.id]} rating=${ratings?.[A?.player.id]} from=${a} to=${b} roles=${roles} input=${input}/>
        <${SwapCard} title="B が移る" row=${B} person=${persons?.[B?.player.id]} rating=${ratings?.[B?.player.id]} from=${b} to=${a} roles=${roles} input=${input}/></div>
      <${Reservations} data=${data} input=${input} persons=${persons} onCancel=${onCancel} enabled=${canIntervene}/>
      <p class="sub-help">持ち場（役割・担当範囲）はそのままで、立つ選手だけが入れ替わります。交代の人数・機会は使いません。次の中断で入れ替わり、新しい持ち場へ歩いて向かいます。能力は新しい持ち場での適性で変わります。</p></div>
  </div>
  <footer class="sub-reserve"><div role=${error ? 'alert' : 'status'}>${error ? html`<span class="error">${error}</span><br/>` : null}${reason || html`${A.player.no} ${A.player.name} ⇄ ${B.player.no} ${B.player.name}（次の中断で入れ替え・交代枠は使わない）`}</div>
    <button onClick=${() => { setPick([]); onBack(); }}>キャンセル</button>
    <button class="primary" disabled=${deciding || !!reason} onClick=${reserve}>入れ替えを予約</button></footer>`;
}

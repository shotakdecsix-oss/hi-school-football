// 日本代表監督モードの周期の画面（B23 D-5）: 進行表・次の試合（遊ぶ／簡易）・予選表と大会・成績。文字より絵とゲージ。
import { html, useState } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { NATIONS } from '../data/nations.js';
import { NT_CUP_RESULT } from '../sim/national/consts.js';
import { TIMELINE, runOf, currentStep, nextGame, qualTable, cupView, simGame, simStep, simCycle, ownStrength, canCall, callMade } from '../sim/national/cycle.js';
import { KIND_NAME } from './nationalPlay.js';

const ICON = { friendly: 'ball', qual: 'table', ac: 'medal', wc: 'crown' };
const nameOf = Object.fromEntries(NATIONS.map((n) => [n.id, n.name]));
const outcome = (g) => g.score[0] > g.score[1] || (g.score[0] === g.score[1] && g.pk && g.pk[0] > g.pk[1]) ? 'w' : g.score[0] === g.score[1] && !g.pk ? 'd' : 'l';
const scoreText = (g) => `${g.score[0]}-${g.score[1]}${g.pk ? `(${g.pk[0]}-${g.pk[1]})` : ''}`;
export const resultName = (v) => (v == null ? '—' : v < 0 ? '出場なし' : NT_CUP_RESULT[v]);

const Chip = ({ g }) => html`<span class=${`nat-chip ${outcome(g)}`}>${scoreText(g)}</span>`;

function Overlay({ title, onClose, children }) {
  return html`<div class="pro-overlay"><section class="card nat-over"><header><h2>${title}</h2><button onClick=${onClose}>閉じる</button></header><div class="nat-over-body">${children}</div></section></div>`;
}
function QualTable({ state }) {
  const t = qualTable(state);
  return html`<table class="nat-table"><tbody>${t.table.map((r) => html`<tr key=${r.id} class=${r.id === 'jpn' ? 'me' : ''}><td>${r.rank}</td><td>${r.name}</td><td>${r.pts}点</td><td>${r.w}-${r.d}-${r.l}</td><td>${r.gf - r.ga >= 0 ? '+' : ''}${r.gf - r.ga}</td>
    <td>${t.done && r.rank <= 2 ? html`<${LineIcon} name="check"/>` : null}</td></tr>`)}</tbody></table>`;
}
function CupList({ state }) {
  const b = cupView(state);
  if (!b) return null;
  return html`<ol class="nat-games">${b.games.map((g) => html`<li key=${g.k}><small>${g.stage === 'G' || typeof g.stage !== 'number' ? 'G' : g.stage}</small><span>${nameOf[g.opp] ?? g.opp}</span><${Chip} g=${g}/></li>`)}
    ${b.next ? html`<li class="next"><small>${b.next.ko ? 'KO' : 'G'}</small><span>${nameOf[b.next.opp] ?? b.next.opp}</span><${LineIcon} name="next"/></li>` : null}</ol>`;
}
function History({ state }) {
  if (!state.history.length) return html`<p class="nat-why">まだ終えた周期がありません。</p>`;
  return html`<table class="nat-table"><thead><tr><th>周期</th><th><${LineIcon} name="ball"/></th><th><${LineIcon} name="table"/></th><th><${LineIcon} name="medal"/></th><th><${LineIcon} name="crown"/></th></tr></thead>
    <tbody>${state.history.map((h) => html`<tr key=${h.cycle}><td>${h.cycle}</td><td>${h.fr.join('-')}</td><td>${h.qual.rank}位${h.qual.ok ? '' : '×'}</td><td>${resultName(h.ac)}</td><td>${resultName(h.wc)}</td></tr>`)}</tbody></table>`;
}

export function CycleScreen({ state, busy, onPlay, onCall, onGame, onStep, onCycle, onNext }) {
  const [over, setOver] = useState(null);
  const info = currentStep(state), run = runOf(state), ng = info ? nextGame(state) : null, end = state.phase === 'cycleEnd';
  const last = state.history[state.history.length - 1];
  const cupKind = info && (info.kind === 'ac' || info.kind === 'wc'), shown = cupKind ? run.cup : run.cur;
  return html`<div class="sx-body nat-cycle">
    <div class="nat-line" role="img" aria-label=${`第${state.cycle.no}周期 ${info ? `年${info.year}` : '終了'}`}>
      <b>${state.cycle.no}</b>${TIMELINE.map((t, i) => html`<i key=${i} class=${`${t.kind}${i < state.cycle.step ? ' done' : i === state.cycle.step ? ' now' : ''}`} title=${KIND_NAME[t.kind]}><${LineIcon} name=${ICON[t.kind]}/></i>`)}</div>
    <div class="nat-main"><section class="card nat-next">${end ? html`<h2><${LineIcon} name="medal"/> 第${state.cycle.no}周期 おわり</h2>
        <p class="nat-sum"><span><${LineIcon} name="ball"/> ${last?.fr.join('-')}</span><span><${LineIcon} name="table"/> ${last?.qual.rank}位</span><span><${LineIcon} name="medal"/> ${resultName(last?.ac)}</span><span><${LineIcon} name="crown"/> ${resultName(last?.wc)}</span></p>
        <div class="nat-btns"><button class="primary" disabled=${busy} onClick=${onNext}><${LineIcon} name="next"/> 次の周期</button></div>` :
      html`<h2><${LineIcon} name=${ICON[info.kind]}/> ${KIND_NAME[info.kind]} <small>年${info.year}</small></h2>
        ${ng ? html`<p class="nat-foe"><i class="nat-kit" style=${{ background: ng.color[0], borderColor: ng.color[1] }}/><strong>${ng.name}</strong>${ng.ko ? html`<small>KO</small>` : null}</p>
          <div class="nat-gap" aria-label="相手の強さ"><i style=${{ width: `${Math.max(8, Math.min(100, 50 + ng.gap))}%` }}/></div>` : null}
        <div class="nat-btns"><button disabled=${busy || !ng || !canCall(state)} onClick=${onCall} aria-label="招集"><${LineIcon} name="team"/><${LineIcon} name=${callMade(state) ? 'check' : 'plus'}/></button>
          <button class="primary" disabled=${busy || !ng} onClick=${onPlay}><${LineIcon} name="ball"/> 試合</button>
          <button disabled=${busy || !ng} onClick=${onGame} aria-label="この試合を簡易で"><${LineIcon} name="skip"/> 1試合</button>
          <button disabled=${busy || !ng} onClick=${onStep} aria-label="この段を簡易で"><${LineIcon} name="speed"/> 段</button>
          <button disabled=${busy || !ng} onClick=${onCycle} aria-label="周期の終わりまで簡易で"><${LineIcon} name="stairs"/> 周期</button></div>`}</section>
      <aside class="nat-side2"><div class="nat-chips">${(end ? [] : shown).map((g, i) => html`<${Chip} key=${i} g=${g}/>`)}</div>
        <div class="nat-btns"><button onClick=${() => setOver('qual')} aria-label="予選の順位表"><${LineIcon} name="table"/></button>
          ${cupKind ? html`<button onClick=${() => setOver('cup')} aria-label="大会の試合"><${LineIcon} name=${ICON[info.kind]}/></button>` : null}
          <button onClick=${() => setOver('history')} aria-label="成績"><${LineIcon} name="report"/></button></div></aside></div>
    ${over ? html`<${Overlay} title=${over === 'qual' ? 'W杯予選' : over === 'cup' ? KIND_NAME[info.kind] : '成績'} onClose=${() => setOver(null)}>
      ${over === 'qual' ? html`<${QualTable} state=${state}/>` : over === 'cup' ? html`<${CupList} state=${state}/>` : html`<${History} state=${state}/>`}<//>` : null}</div>`;
}
export { simGame, simStep, simCycle, ownStrength };

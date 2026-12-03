import {html} from './vendor/preact-htm.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {previewOpponent,opponentId} from '../sim/competitions.js';
import {rivalOf,rivalSummary} from '../sim/rivals.js';
import {opponentScoutReport} from '../sim/opponentScouting.js';
import {abilityValues,highSchoolRank} from '../sim/playerPresentation.js';

function scoutLevel(value) {
  const rank=highSchoolRank(value*10);
  return 'SAB'.includes(rank)?'とても高い':rank==='C'?'高い':rank==='D'?'標準':'低め';
}

// 試合前の「対戦相手」の情報。能力値や隠し値は出さず、選手評・特性・武器の見える範囲だけを出す。
export function opponentPlayer(p) {
  return {id:`opp-${p.slot}`,name:p.name.split(' '),play:{no:p.no,mainPosition:p.pos,pos:{[p.pos]:20},ab:p.ab.map(n=>Math.round(n*10)),traits:p.traits}};
}
export function OpponentInfo({state,fixture}) {
  if(!fixture)return null;
  const info=previewOpponent(state,fixture),opp=opponentId(state,fixture),rv=rivalOf(state),isRv=rv?.id===opp;
  const report=opponentScoutReport(state,fixture);
  return html`<section class="opponent-info" aria-label="対戦相手の情報">
    <h3>対戦相手の情報${isRv?html` <span class="rival-badge">ライバル</span>`:null}</h3>
    ${isRv?html`<p class="rival-note">${rivalSummary(state,opp)}。接戦・再戦・番狂わせの記録から決まったライバルです。</p>`:null}
    <p class="opponent-tactics"><b>陣形</b> ${info.formation} <b>スタイル</b> ${info.styleName}</p>
    <p class="opponent-instr"><b>主な指示</b> ${info.notes.length?info.notes.map(n=>html`<span class="opponent-instr-item">${n.name}：${n.text}</span>`):'すべて標準'}</p>
    <small class="muted">${report?'偵察済み · 高校年代を基準にした能力の目安です。':'「行動」で偵察すると、注目選手の能力の目安がわかります。'}</small>
    <h4>注目選手（能力が高い3人）</h4>
    <ol class="opponent-notable">${info.notable.map(p=>{
      const player=opponentPlayer(p);
      return html`<li key=${p.slot}><b>${p.pos}</b> <${PlayerLabel} player=${player} name=${`${p.no} ${p.name}`} noForm=${true}/>
        ${report?html`<dl class="scout-bands">${abilityValues(player).map(({label,value})=>html`<div key=${label}><dt>${label}</dt><dd>${scoutLevel(value)}</dd></div>`)}</dl>`:null}</li>`;
    })}</ol>
    <${LabelHelpLink}/>
  </section>`;
}

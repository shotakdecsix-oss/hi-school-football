import {html} from './vendor/preact-htm.js';
import {PlayerLabel,PlayerLabelLegend} from './playerLabel.js';
import {previewOpponent} from '../sim/competitions.js';

// 試合前の「対戦相手」の情報。能力値や隠し値は出さず、選手評・特性・武器の見える範囲だけを出す。
export function opponentPlayer(p) {
  return {id:`opp-${p.slot}`,name:p.name.split(' '),play:{no:p.no,mainPosition:p.pos,pos:{[p.pos]:20},ab:p.ab.map(n=>Math.round(n*10)),traits:p.traits}};
}
export function OpponentInfo({state,fixture,setup}) {
  if(!fixture)return null;
  const info=previewOpponent(state,fixture,setup.formation);
  return html`<section class="opponent-info" aria-label="対戦相手の情報">
    <h3>対戦相手の情報</h3>
    <p class="opponent-tactics"><b>陣形</b> ${info.formation} <b>スタイル</b> 標準 <b>指示</b> すべて標準</p>
    <small class="muted">相手校ごとの陣形・戦術はまだありません。いまは、自校と同じ陣形・標準の指示で戦います（この欄は戦術が入ったときに相手校のものへ替わります）。</small>
    <h4>注目選手（能力が高い3人）</h4>
    <ol class="opponent-notable">${info.notable.map(p=>html`<li><b>${p.pos}</b> <${PlayerLabel} player=${opponentPlayer(p)} name=${`${p.no} ${p.name}`} noForm=${true}/></li>`)}</ol>
    <${PlayerLabelLegend}/>
  </section>`;
}

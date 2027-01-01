import {LineIcon} from './lineIcon.js';
import {html} from './vendor/preact-htm.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {previewOpponent,opponentId} from '../sim/competitions.js';
import {rivalOf,rivalRecord,aceLine} from '../sim/rivals.js';
import {Portrait} from './portrait.js';
import {competitionTitle} from './competitionTitle.js';
import {hashStr} from '../engine/core/rng.js';
import {opponentScoutReport} from '../sim/opponentScouting.js';
import {abilityValues,highSchoolRank} from '../sim/playerPresentation.js';

function scoutLevel(value) {
  const rank=highSchoolRank(value*10);
  return 'SAB'.includes(rank)?'とても高い':rank==='C'?'高い':rank==='D'?'標準':'低め';
}

// 試合前の「対戦相手」の情報。能力値や隠し値は出さず、選手評・スキル・武器の見える範囲だけを出す。
export function opponentPlayer(p) {
  return {id:`opp-${p.slot}`,name:p.name.split(' '),play:{no:p.no,mainPosition:p.pos,pos:{[p.pos]:20},ab:p.ab.map(n=>Math.round(n*10)),traits:p.traits}};
}
// ライバル校のエース（注目選手の1人目）。顔の種は試合の3D・MOM と同じ選手IDから作る。
function RivalAce({state,fixture,school,ace}) {
  const record=rivalRecord(state,school),line=aceLine(record,`${fixture.id}:${ace.id}`);
  const face={name:ace.name.split(' '),face:{seed:hashStr(ace.id)},play:{cond:{form:0}}};
  return html`<div class="rival-ace">
    <${Portrait} player=${face} size=${64}/>
    <div>
      <p class="rival-ace-name"><b>エース</b> ${ace.pos} ${ace.no} ${ace.name}（${ace.grade}年）</p>
      ${line?html`<p class="rival-ace-line">「${line}」</p>`:null}
      <p>公式戦 通算${record.total}回 · ${record.w}勝${record.d?`${record.d}分`:''}${record.l}敗</p>
      <ul>${record.recent.map(r=>html`<li key=${r.id}>${r.season}年度 ${competitionTitle(r.comp)} <b>${r.result} ${r.gf}-${r.ga}</b>${r.pk?`（PK ${r.pk[0]}-${r.pk[1]}）`:r.et?'（延長）':''}</li>`)}</ul>
    </div>
  </div>`;
}
export function OpponentInfo({state,fixture}) {
  if(!fixture)return null;
  const info=previewOpponent(state,fixture),opp=opponentId(state,fixture),rv=rivalOf(state),isRv=rv?.id===opp;
  const report=opponentScoutReport(state,fixture);
  return html`<section class="opponent-info" aria-label="対戦相手の情報">
    <h3>相手の戦い方${isRv?html` <details class="rival-badge"><summary>ライバル</summary><p>直近2年度の接戦・再戦・番狂わせの記録から決まったライバルです。</p></details>`:null}</h3>
    ${isRv?html`<${RivalAce} state=${state} fixture=${fixture} school=${opp} ace=${info.notable[0]}/>`:null}
    <p class="opponent-tactics"><b>陣形</b> ${info.formation} <b>スタイル</b> ${info.styleName}</p>
    <p class="opponent-instr"><b>主な指示</b> ${info.notes.length?info.notes.map(n=>html`<span class="opponent-instr-item">${n.name}：${n.text}</span>`):'すべて標準'}</p>
    <h4>注目選手 <small class="muted">${report?'✓ 偵察済み':html`<${LineIcon} name="lock"/> 偵察で能力が見える`}</small></h4>
    <ol class="opponent-notable">${info.notable.map(p=>{
      const player=opponentPlayer(p);
      return html`<li key=${p.slot}><b>${p.pos}</b> <${PlayerLabel} player=${player} name=${`${p.no} ${p.name}`} noForm=${true}/>
        ${report?html`<dl class="scout-bands">${abilityValues(player).map(({label,value})=>html`<div key=${label}><dt>${label}</dt><dd>${scoutLevel(value)}</dd></div>`)}</dl>`:null}</li>`;
    })}</ol>
    <${LabelHelpLink}/>
  </section>`;
}

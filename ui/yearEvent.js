import {html} from './vendor/preact-htm.js';
import {PlayerLabel} from './playerLabel.js';
import {rankName} from '../sim/playerPresentation.js';
import {careerLabel} from '../sim/generation.js';
import {YEAR_EVENT_TITLE,intakeResult,nextYearOutlook,captainOutlook,careerOutlook} from '../sim/yearEvents.js';
import {conversionPositionLabel} from './conversion.js';
import {dateLabel} from '../sim/clock.js';
import {LineIcon} from './lineIcon.js';

const P=pos=>conversionPositionLabel(pos);
function Result({state,onPage}) {
  const list=intakeResult(state),out=nextYearOutlook(state),name=id=>state.persons[id];
  const rank=x=>x.rank?`（見立て ${rankName(x.rank)}）`:'（未視察）';
  return html`<div>
    ${list.length?html`<p>声かけした${list.length}人のうち、入部予定は${out.joined.length}人です（確定は3月31日の年度更新）。</p>
      <ul>${list.map(x=>html`<li>${x.joins?'入部予定':'他校へ'}：<${PlayerLabel} player=${name(x.id)}/> ${P(x.position)}${rank(x)}</li>`)}</ul>`:html`<p>今年度は声かけをした候補がいません。新入生は一般入部のみです。</p>`}
    <p>来年度の人数の見込み：${Object.entries(out.counts).map(([p,n])=>`${P(p)}${n}`).join('・')}</p>
    ${out.holes.length?html`<p>手薄：${out.holes.map(P).join('・')}（1人以下）</p>`:null}
    ${out.surplus.length?html`<p>余り気味：${out.surplus.map(P).join('・')}</p>`:null}
    ${out.leads.length?html`<p>コンバート指導の候補：</p><ul>${out.leads.map(l=>html`<li><${PlayerLabel} player=${name(l.id)} grade=${true}/> ${P(l.from)}→${P(l.to)}（適性 ${l.aptitude}）</li>`)}</ul>`:null}
    <button onClick=${()=>onPage('選手')}>選手の画面で、コンバート指導を考える</button></div>`;
}
function Captain({state}) {
  const c=captainOutlook(state);
  return html`<div><p>${c.vacant?'主将は3年生の卒業で空席になります。':'現主将は来年度も残ります。'}2年生${c.candidates}人を含む在校生から、新年度の前に任命できます（選手の詳細）。</p>
    <p>卒業で空く背番号：${c.numbers.length?c.numbers.join('・'):'なし'}。新入生には年度更新で空き番号が割り当てられます。</p></div>`;
}
function Career({state}) {
  const list=careerOutlook(state);
  return html`<div><p>3年生${list.length}人の進路の見込みです（3月末の最終判定で確定）。</p>
    <ul>${list.map(x=>html`<li><${PlayerLabel} player=${state.persons[x.id]} grade=${true}/>：${careerLabel({life:{now:{role:x.role}}})}</li>`)}</ul></div>`;
}
function Review({state,onPage}) {
  const goal=state.club.coach?.goal;
  return html`<div><p>3月31日に年度の振り返りと年度更新ができます。${goal?'今年度の目標の最終判定もその日に出ます。':''}</p>
    <p>来年度の目標は、新年度の4月から決められます（部 → 目標）。</p><button onClick=${()=>onPage('部')}>部を開く</button></div>`;
}
export function YearEventReport({state,report,onAcknowledge,onPage}) {
  const e=report.params.event,Body={result:Result,captain:Captain,career:Career,review:Review}[e];
  return html`<section class="period-report coach-report year-event soft-ui" aria-label=${YEAR_EVENT_TITLE[e]}>
    <header><h2><${LineIcon} name="week"/> ${YEAR_EVENT_TITLE[e]}</h2><small>${dateLabel(report.day)}</small></header>
    <${Body} state=${state} onPage=${onPage}/>
    <footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
}

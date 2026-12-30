import {GuideMessage} from './guide.js';
import {html} from './vendor/preact-htm.js';
import {PlayerLabel} from './playerLabel.js';
import {rankName} from '../sim/playerPresentation.js';
import {careerLabel} from '../sim/generation.js';
import {YEAR_EVENT_TITLE,intakeResult,nextYearOutlook,captainOutlook,careerOutlook,yearClosed,pastSeniors} from '../sim/yearEvents.js';
import {conversionPositionLabel} from './conversion.js';
import {dateLabel} from '../sim/clock.js';
import {LineIcon} from './lineIcon.js';
import {aceNumbers,ownPlayers,isActivePlayer} from '../sim/players.js';

const P=pos=>conversionPositionLabel(pos);
function PastResult({state,year}) {
  const list=intakeResult(state,year);
  return list.length?html`<div><p>声かけした${list.length}人のうち、入部したのは${list.filter(x=>x.joins).length}人です。</p>
    <ul>${list.map(x=>html`<li>${x.joins?'入部':'他校へ'}：<${PlayerLabel} player=${state.persons[x.id]}/> ${P(x.position)}</li>`)}</ul></div>`
    :html`<p>${year}年度は声かけをした候補がいませんでした。</p>`;
}
function Result({state,year,onPage}) {
  if(yearClosed(state,year))return html`<${PastResult} state=${state} year=${year}/>`;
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
// B100 段3: 決めることが残っていれば、この日は「引き継ぎ」の画面が代わりに出る（app.js）。ここは決めたあとのまとめ
function Captain({state,year}) {
  if(yearClosed(state,year)){
    const past=pastSeniors(state,year),cap=past&&state.persons[past.captain];
    return past?html`<div><p>${year}年度末の主将：${cap?html`<${PlayerLabel} player=${cap}/>`:'記録なし'}</p><p>卒業で空いた背番号：${past.numbers.length?past.numbers.join('・'):'なし'}</p></div>`:html`<p>${year}年度の記録は残っていません。</p>`;
  }
  const c=captainOutlook(state),cap=state.persons[c.current],aces=aceNumbers(state).map(no=>[no,ownPlayers(state).find(p=>p.play.no===no&&isActivePlayer(p))]);
  return html`<div><p>${cap&&!c.vacant?html`主将：<${PlayerLabel} player=${cap} grade=${true}/>`:'主将は卒業で空席になります。在校生から任命できます（選手の詳細）。'}</p>
    <p>特別な番号：${aces.map(([no,p])=>`${no}${p?`（${p.name[0]}）`:'（空き）'}`).join('・')}</p>
    <p>卒業で空く背番号：${c.numbers.length?c.numbers.join('・'):'なし'}。新入生には年度更新で空き番号が割り当てられます。</p></div>`;
}
function Career({state,year}) {
  const past=yearClosed(state,year),list=past?pastSeniors(state,year)?.careers:careerOutlook(state);
  if(!list)return html`<p>${year}年度の記録は残っていません。</p>`;
  return html`<div><p>${past?`${year}年度の卒業生${list.length}人の進路です。`:`3年生${list.length}人の進路の見込みです（3月末の最終判定で確定）。`}</p>
    <ul>${list.map(x=>html`<li><${PlayerLabel} player=${state.persons[x.id]} grade=${!past}/>：${careerLabel({life:{now:{role:x.role}}})}</li>`)}</ul></div>`;
}
function Review({state,year,onPage}) {
  if(yearClosed(state,year))return html`<div><p>${year}年度は終了しました。振り返りは「部 → 年度」で見られます。</p><button onClick=${()=>onPage('部')}>部を開く</button></div>`;
  const goal=state.club.coach?.goal;
  return html`<div><${GuideMessage}><p>3月31日に年度の振り返りと年度更新ができますよ。${goal?'今年度の目標の最終判定もその日に出ます。':''}</p>
    <p>来年度の目標は、新年度の4月から決められます（部 → 目標）。</p><//><button onClick=${()=>onPage('部')}>部を開く</button></div>`;
}
export function YearEventReport({state,report,onAcknowledge,onPage}) {
  const e=report.params.event,Body={result:Result,captain:Captain,career:Career,review:Review}[e];
  return html`<section class="period-report coach-report year-event soft-ui" aria-label=${YEAR_EVENT_TITLE[e]}>
    <header><h2><${LineIcon} name="week"/> ${YEAR_EVENT_TITLE[e]}</h2><small>${dateLabel(report.day)}</small></header>
    ${e==='review'?null:html`<${GuideMessage}><p>${{result:'来年度の入部予定を確認してくださいね。',captain:'主将と背番号について確認してくださいね。',career:'3年生の進路を確認してくださいね。'}[e]}</p><//>`}
    <${Body} state=${state} year=${report.params.year} onPage=${onPage}/>
    <footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
}

import {GuideMessage} from './guide.js';
import {html} from './vendor/preact-htm.js';
import {SPONSOR,SPONSOR_TIERS,sponsorOf,sponsorName,answerSponsor,validSponsorNotice} from '../sim/sponsor.js';
import {dateLabel} from '../sim/clock.js';
import {clubTab} from './club.js';
import {LineIcon} from './lineIcon.js';
import {Q} from './dashboard.js';

const rule=`年度替わりに1社から打診が届きます。年額は 小${SPONSOR.amount[0]}万円・中${SPONSOR.amount[1]}万円（学校の格${SPONSOR.midStanding}以上か、前年度のカップ戦${SPONSOR.midWins}勝以上）・大${SPONSOR.amount[2]}万円（格${SPONSOR.bigStanding}以上）。1年契約で、見返りはありません。`;

export function SponsorCard({state,busy,onChange}) {
  const s=sponsorOf(state);
  return html`<section class="soft-card ops-qcard" aria-label="スポンサー"><h3 class="operations-heading"><span class="soft-icon"><${LineIcon} name="wallet"/></span> スポンサー</h3>
    ${s?html`<p><b>${sponsorName(s)}</b>（${SPONSOR_TIERS[s.tier]}）· 年額 <strong>${SPONSOR.amount[s.tier]}万円</strong> · ${s.status==='offer'?'打診が届いています':s.status==='accepted'?'今年度は契約中（予算に受け取り済み）':'今年度は断りました'}</p>
    ${s.status==='offer'?html`<button class="primary" disabled=${busy} onClick=${()=>onChange(x=>answerSponsor(x,true))}>受ける</button> <button disabled=${busy} onClick=${()=>onChange(x=>answerSponsor(x,false))}>断る</button>
      <p>受けると、すぐに年間予算へ加わります。返事は年度内ならいつでもできます。</p>`:null}`:html`<p>次の4月に打診が届きます。</p>`}
    <${Q} title="スポンサー"><p>${rule}</p><//></section>`;
}
export function SponsorReport({state,report,onAcknowledge,onPage}) {
  if(!validSponsorNotice(report))return html`<section class="period-report coach-report"><header><h2>スポンサーの打診</h2></header><p>お知らせの内容を読み込めません。</p><footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
  const p=report.params,now=sponsorOf(state),open=now?.year===p.year&&now.status==='offer';
  return html`<section class="period-report coach-report" aria-label="スポンサーの打診">
    <header><h2>${sponsorName(p)}から打診</h2><small>${dateLabel(report.day)}</small></header>
    <p>スポンサー（${SPONSOR_TIERS[p.tier]}）· 年額 <b>${SPONSOR.amount[p.tier]}万円</b> · 1年契約</p>
    <${GuideMessage}><p>${open?'受けるか断るかは、運営画面で決めてくださいね。':'この打診は、返事が済んだか、年度が替わっています。'}</p><//>
    <footer>${open?html`<button class="primary" onClick=${()=>{clubTab.next='運営';onPage('部');}}>運営画面で返事をする</button>`:null}
      <button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
}

import {GuideMessage} from './guide.js';
import {html} from './vendor/preact-htm.js';
import {SLOT_NAMES} from '../data/equipment-upgrades.js';
import {VENDORS} from '../data/vendors.js';
import {PLAN_NAMES} from '../sim/equipPlans.js';
import {vendorStatus,vendorLine,validVendorVisit} from '../sim/vendorVisit.js';
import {dateLabel} from '../sim/clock.js';
import {clubTab} from './club.js';

export function VendorVisitReport({state,report,onAcknowledge,onPage}) {
  const p=report.params;
  if(!validVendorVisit(report))return html`<section class="period-report coach-report"><header><h2>業者の売り込み</h2></header><p>お知らせの内容を読み込めません。</p><footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
  const st=vendorStatus(state,p),v=VENDORS[p.vendor];
  const note=st.old?'以前の提案です。用具はいま月額制です。':!st.open?'この提案は、すでに状況が変わっています（この段階以上を選択済み）。':`いまの年間予算 ${st.budget}万円。段階は運営画面で決めてくださいね（勝手には変わりません）。`;
  return html`<section class="period-report coach-report vendor-visit" aria-label="業者の売り込み">
    <header><h2>${v.name}が来ました</h2><small>${dateLabel(report.day)}</small></header>
    ${st.old?html`<p><b>${SLOT_NAMES[p.slot]}</b></p>`:html`<p>用具の段階を上げませんか：<b>${SLOT_NAMES[p.slot]}「${PLAN_NAMES[p.level]}」</b>　<b>月${p.price}万円</b></p>
    <p>「${vendorLine(p)}」</p>`}
    <${GuideMessage}><p>${note}</p><//>
    <footer>${st.open?html`<button class="primary" onClick=${()=>{clubTab.next='運営';onPage('部');}}>運営画面で見る</button>`:null}
      <button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
}

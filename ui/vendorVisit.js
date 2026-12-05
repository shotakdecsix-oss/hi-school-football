import {html} from './vendor/preact-htm.js';
import {SLOT_NAMES,ITEMS} from '../data/equipment-upgrades.js';
import {VENDORS} from '../data/vendors.js';
import {vendorStatus,vendorLine,validVendorVisit} from '../sim/vendorVisit.js';
import {dateLabel} from '../sim/clock.js';
import {clubTab} from './club.js';

const KIND={buy:'購入のご提案',upgrade:'強化のご提案',repair:'手入れ・整備のご提案'};
export function VendorVisitReport({state,report,onAcknowledge,onPage}) {
  const p=report.params;
  if(!validVendorVisit(report))return html`<section class="period-report coach-report"><header><h2>業者の売り込み</h2></header><p>お知らせの内容を読み込めません。</p><footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
  const st=vendorStatus(state,p),v=VENDORS[p.vendor],item=ITEMS[p.itemId];
  const note=!st.open?'この提案は、すでに状況が変わっています（導入・整備済み）。':st.affordable?`いまの年間予算 ${st.budget}万円。買うかどうかは運営画面で決められます（勝手には買いません）。`:`いまの年間予算 ${st.budget}万円では足りません（${st.price}万円）。`;
  return html`<section class="period-report coach-report vendor-visit" aria-label="業者の売り込み">
    <header><h2>${v.name}が来ました</h2><small>${dateLabel(report.day)}</small></header>
    <p>${KIND[p.kind]}：<b>${SLOT_NAMES[p.slot]}</b>${p.kind==='repair'?'':` ／ ${item.name}`}　<b>${st.price}万円</b></p>
    <p>「${vendorLine(p)}」</p>
    <p>${note}</p>
    <footer>${st.open?html`<button class="primary" onClick=${()=>{clubTab.next='運営';onPage('部');}}>運営画面で見る</button>`:null}
      <button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;
}

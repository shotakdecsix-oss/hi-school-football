import {calendar} from '../sim/clock.js';
import {html,useState} from './vendor/preact-htm.js';
import {FINANCE,groundGrowth,groundLabel,upgradeGround} from '../sim/finance.js';

export function Operations({state,busy,onChange}) {
  const [confirm,setConfirm]=useState(false),f=state.club.finance,school=state.schools[state.ownSchool];
  if(!f)return html`<p>運営情報を読み込めません。</p>`;
  const next=school.facility<2?2:school.facility===2?3:null,price=FINANCE.price[next],bonus=Math.round((groundGrowth(state)-1)*100);
  const cfg=FINANCE[school.kind]||FINANCE.public;
  const lastReward=state.archive.records[`goal:${calendar(state.clock.day).season-1}`]?.final?.reward,showReward=lastReward&&lastReward.amount>0;
  return html`<section class="operations"><h2>予算・グラウンド</h2><p>年間予算 <strong>${f.budget}万円</strong>　積立金 <strong>${f.savings}万円</strong></p>
    <p>学校予算 ${cfg.annual}万円／年・部費等 ${cfg.monthly}万円／月（仮設定）。年度末の予算残額は積立金へ移ります。</p>
    ${showReward?html`<p>年度目標の追加支給: 前年度 <strong>${lastReward.amount}万円</strong>（${lastReward.items.map(i=>i.what).join('・')}。年間上限 ${lastReward.cap}万円）。未達でも減点はありません。</p>`:null}
    <p>グラウンド: <strong>${groundLabel(school.facility)}</strong> ${f.active?'稼働中':'維持費不足で効果停止中'} · 維持費 ${FINANCE.maintenance[school.facility]}万円／年</p>
    <p>試合の会場表示は、専用・人工芝とも芝として描かれます。</p>
    <p>練習の成長ポイント +${bonus}%（仮設定）。日々の練習に反映します。</p>
    ${next?html`<p>${groundLabel(next)}へ整備: 積立金 ${price}万円 · 維持費 ${FINANCE.maintenance[next]}万円／年 · 稼働時の練習 +${Math.round((FINANCE.growth[next]-1)*100)}%</p><button class="primary" disabled=${busy||f.savings<price} onClick=${async()=>{if(!confirm){setConfirm(true);return;}if(await onChange(upgradeGround))setConfirm(false);}}>${confirm?'もう一度押して整備':'整備する'}</button>${confirm?html`<button disabled=${busy} onClick=${()=>setConfirm(false)}>取り消す</button>`:null}${f.savings<price?html`<p>積立金が不足しています。</p>`:null}`:html`<p>グラウンドは最高段階です。</p>`}
  </section>`;
}

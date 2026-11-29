import {calendar} from '../sim/clock.js';
import {html,useState} from './vendor/preact-htm.js';
import {FINANCE,groundGrowth,groundLabel,upgradeGround} from '../sim/finance.js';
import {EQUIP_SLOTS,EQUIP_CAP,ITEMS} from '../data/equipment.js';
import {slotOf,equipActions,buyEquipment,upgradeEquipment,repairEquipment,setStandardUse,dueSlots,repairCost,conditionLabel,durabilityLeft,slotBonus} from '../sim/equipment.js';
import {MENUS} from '../sim/training.js';

const SLOT_NAME={shoes:'スパイク・シューズ類',gear:'練習器具'};
const menuNames=it=>it.menus.length?it.menus.map(m=>MENUS[m].name).join('・'):'—';
// 部で共有する2枠の用具カード。重点・状態・次にできる操作と費用（支出後の残額つき）を一画面に。購入・修理は監督の行動枠を使わない。
export function EquipmentCard({state,busy,onChange}) {
  const [ask,setAsk]=useState(null),f=state.club.finance,due=dueSlots(state);
  const run=async(fn)=>{if(await onChange(fn))setAsk(null);};
  return html`<section class="equipment-card" aria-label="用具"><h3>用具 <small>練習の伸び 最大 +${Math.round(EQUIP_CAP*100)}%</small></h3>
    ${EQUIP_SLOTS.map(slot=>{const g=slotOf(state,slot),it=ITEMS[g.itemId],acts=equipActions(state,slot),bonus=Math.round(slotBonus(g)*100),left=durabilityLeft(g);
      return html`<div class=${`equip-slot cond-${g.condition}`} key=${slot}><div class="equip-head"><b>${SLOT_NAME[slot]}</b><span>${it.name}</span><em>${it.level===0?'標準':conditionLabel(g.condition)}${left!==null?` · 耐久${left}%`:''}</em></div>
        <p>${it.level===0?'標準品を使用中。購入しなくても練習は従来どおりです。':`重点: ${menuNames(it)} · 今の加点 +${bonus}%${g.std?'（標準品を使用中）':''}`}</p>
        <div class="equip-actions">${acts.filter(a=>a.kind!=='repair').map(a=>{const key=slot+a.itemId,open=ask===key;return html`<button key=${key} class=${open?'primary':''} disabled=${busy||!a.ok} onClick=${()=>open?run(s=>a.kind==='buy'?buyEquipment(s,slot,a.itemId):upgradeEquipment(s,slot,a.itemId)):setAsk(key)}>${open?'もう一度押して決定':a.label} ${a.price}万円（残り${a.after}万円）</button>`;})}
          ${it.level>0?html`<label class="equip-std"><input type="checkbox" checked=${!!g.std} disabled=${busy} onChange=${e=>onChange(s=>setStandardUse(s,slot,e.currentTarget.checked))}/> 標準品を使う</label>`:null}</div></div>`;})}
    ${due.length?html`<div class="equip-due"><b>整備時期の用具 ${due.length}枠</b><button class=${ask==='repair'?'primary':''} disabled=${busy||(f?.budget??0)<repairCost(state)} onClick=${()=>ask==='repair'?run(s=>repairEquipment(s)):setAsk('repair')}>${ask==='repair'?'もう一度押して整備':'まとめて整備'} ${repairCost(state)}万円（残り${(f?.budget??0)-repairCost(state)}万円）</button></div>`:EQUIP_SLOTS.some(s=>slotOf(state,s).level>0&&slotOf(state,s).usesSinceWear>0)?html`<div class="equip-due"><button disabled=${busy} onClick=${()=>run(s=>repairEquipment(s,EQUIP_SLOTS.filter(x=>slotOf(s,x).level>0)))}>手入れ ${repairCost(state,EQUIP_SLOTS.filter(x=>slotOf(state,x).level>0))}万円</button></div>`:null}
    ${ask?html`<button class="link" onClick=${()=>setAsk(null)}>取り消す</button>`:null}
    <p class="muted">年度予算から支払います。練習で使った分だけ月初に消耗へ反映され、整備時期になると加点が止まります（標準品と同じ）。毎日の手入れは要りません。</p></section>`;
}


export function Operations({state,busy,onChange}) {
  const [confirm,setConfirm]=useState(false),f=state.club.finance,school=state.schools[state.ownSchool];
  if(!f)return html`<p>運営情報を読み込めません。</p>`;
  const next=school.facility<2?2:school.facility===2?3:null,price=FINANCE.price[next],bonus=Math.round((groundGrowth(state)-1)*100);
  const cfg=FINANCE[school.kind]||FINANCE.public;
  const lastReward=state.archive.records[`goal:${calendar(state.clock.day).season-1}`]?.final?.reward,showReward=lastReward&&lastReward.amount>0;
  return html`<section class="operations"><h2>予算・グラウンド</h2><p>年間予算 <strong>${f.budget}万円</strong>　積立金 <strong>${f.savings}万円</strong></p>
    <p>学校予算 ${cfg.annual}万円／年・部費等 ${cfg.monthly}万円／月（仮設定）。年度末の予算残額は積立金へ移ります。</p>
    ${showReward?html`<p>年度目標の追加支給: 前年度 <strong>${lastReward.amount}万円</strong>（${lastReward.items.map(i=>i.what).join('・')}。年間上限 ${lastReward.cap}万円）。未達でも減点はありません。</p>`:null}
    <${EquipmentCard} state=${state} busy=${busy} onChange=${onChange}/>
    <p>グラウンド: <strong>${groundLabel(school.facility)}</strong> ${f.active?'稼働中':'維持費不足で効果停止中'} · 維持費 ${FINANCE.maintenance[school.facility]}万円／年</p>
    <p>試合の会場表示は、専用・人工芝とも芝として描かれます。</p>
    <p>練習の成長ポイント +${bonus}%（仮設定）。日々の練習に反映します。</p>
    ${next?html`<p>${groundLabel(next)}へ整備: 積立金 ${price}万円 · 維持費 ${FINANCE.maintenance[next]}万円／年 · 稼働時の練習 +${Math.round((FINANCE.growth[next]-1)*100)}%</p><button class="primary" disabled=${busy||f.savings<price} onClick=${async()=>{if(!confirm){setConfirm(true);return;}if(await onChange(upgradeGround))setConfirm(false);}}>${confirm?'もう一度押して整備':'整備する'}</button>${confirm?html`<button disabled=${busy} onClick=${()=>setConfirm(false)}>取り消す</button>`:null}${f.savings<price?html`<p>積立金が不足しています。</p>`:null}`:html`<p>グラウンドは最高段階です。</p>`}
  </section>`;
}

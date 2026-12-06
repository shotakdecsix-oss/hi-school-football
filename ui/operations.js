import {calendar,dateLabel} from '../sim/clock.js';
import {html,useState} from './vendor/preact-htm.js';
import {FINANCE,FMGR_MONTHLY,groundGrowth,groundLabel,nextGroundUpgrade,upgradeGround} from '../sim/finance.js';
import {EQUIP_SLOTS,EQUIP_CAP,ENV_CAP,ITEMS,SLOT_NAMES} from '../data/equipment-upgrades.js';
import {slotOf,equipActions,buyEquipment,upgradeEquipment,repairEquipment,setStandardUse,dueSlots,repairCost,conditionLabel,durabilityLeft,slotBonus} from '../sim/equipment.js';
import {MENUS} from '../sim/training.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {welcomeFemaleManager,dismissFemaleManager,femaleManagerCount} from '../sim/captain.js';
import {FMGR_MAX,fmgrBoost,fmgrBoostOf} from '../sim/playerMood.js';
import {ManagerPortrait} from './managerPortrait.js';
import {LineIcon} from './lineIcon.js';

const pct=value=>Number((value*100).toFixed(3));
const targetName=({menu,abilities})=>MENUS[menu].name+(abilities?`（${abilities.map(key=>ABILITY_LABELS[key]).join('・')}）`:'');
const itemTargets=item=>item.menus.map(menu=>targetName({menu,abilities:item.abilities})).join('・')+
  (item.keeper===true?' · GKのみ':item.keeper===false?' · 外野手のみ':'');

function EquipmentOffer({slot,offer,busy,ask,setAsk,run}) {
  const item=ITEMS[offer.itemId],key=slot+item.id,open=ask===key;
  const operate=offer.kind==='buy'?buyEquipment:upgradeEquipment;
  return html`<div class="equip-offer">
    <button class=${open?'primary':''} disabled=${busy||!offer.ok} onClick=${()=>open?run(s=>operate(s,slot,item.id)):setAsk(key)}>${open?'もう一度押して決定':offer.label} ${offer.price}万円（残り${offer.after}万円）</button>
    <small>${offer.kind==='buy'?itemTargets(item)+' · ':''}新品 +${pct(item.bonus)}% · 耐久 ${item.dur}コマ</small>
    ${offer.capped.length?html`<small class="equip-cap-note" role="note">現在の組み合わせでは上限のため加点は増えません（${offer.capped.map(targetName).join('・')}）。</small>`:null}
  </div>`;
}

export function EquipmentCard({state,busy,onChange}) {
  const [ask,setAsk]=useState(null),budget=state.club.finance?.budget??0,due=dueSlots(state);
  const run=async(fn)=>{if(await onChange(fn))setAsk(null);};
  const purchased=EQUIP_SLOTS.filter(slot=>slotOf(state,slot).level>0);
  const upkeep=repairCost(state,purchased),dueCost=repairCost(state);
  return html`<section class="equipment-card soft-card" aria-label="用具">
    <h3 class="operations-heading"><span class="soft-icon"><${LineIcon} name="kit"/></span> 用具 <small>用具 最大 +${pct(EQUIP_CAP)}% · グラウンド込み 最大 +${pct(ENV_CAP-1)}%</small></h3>
    <div class="equip-slots">${EQUIP_SLOTS.map(slot=>{
      const gear=slotOf(state,slot),item=ITEMS[gear.itemId],owned=item.level>0,left=durabilityLeft(gear);
      return html`<div class=${`equip-slot cond-${gear.condition}`} key=${slot}>
        <div class="equip-head"><b>${SLOT_NAMES[slot]}</b>${owned&&item.name!==SLOT_NAMES[slot]?html`<span>${item.name}</span>`:null}
          <em>${owned?conditionLabel(gear.condition):'標準品'}${left!==null?` · 耐久${left}%`:''}</em>
        </div>
        ${owned?html`<p>${itemTargets(item)} · 単体の加点 +${pct(slotBonus(gear))}%${gear.std?'（標準品を使用中）':''}</p>`:null}
        <div class="equip-actions">
          ${equipActions(state,slot).filter(offer=>offer.kind!=='repair').map(offer=>html`<${EquipmentOffer} key=${offer.itemId} slot=${slot} offer=${offer} busy=${busy} ask=${ask} setAsk=${setAsk} run=${run}/>`)}
          ${owned?html`<label class="equip-std"><input type="checkbox" checked=${!!gear.std} disabled=${busy} onChange=${e=>onChange(s=>setStandardUse(s,slot,e.currentTarget.checked))}/> 標準品を使う</label>`:null}
        </div>
      </div>`;
    })}</div>
    ${due.length?html`<div class="equip-due"><b>整備時期の用具 ${due.length}枠</b>
      <button class=${ask==='repair'?'primary':''} disabled=${busy||budget<dueCost} onClick=${()=>ask==='repair'?run(s=>repairEquipment(s)):setAsk('repair')}>${ask==='repair'?'もう一度押して整備':'まとめて整備'} ${dueCost}万円（残り${budget-dueCost}万円）</button>
    </div>`:upkeep?html`<div class="equip-due"><button disabled=${busy||budget<upkeep} onClick=${()=>run(s=>repairEquipment(s,purchased))}>手入れ ${upkeep}万円</button></div>`:null}
    ${ask?html`<button class="link" onClick=${()=>setAsk(null)}>取り消す</button>`:null}
    <p class="muted">用具は年度予算から支払います。使った分は月初に消耗へ反映され、整備時期になると加点が止まります。</p>
  </section>`;
}

function ManagerCard({state,busy,onChange}) {
  const [ask,setAsk]=useState(false),n=femaleManagerCount(state),full=n>=FMGR_MAX;
  const rule=`${FMGR_MAX}人まで・1人あたり毎月${FMGR_MONTHLY}万円・全部員のやる気が1人 +${fmgrBoost(1)}／2人 +${fmgrBoost(2)}／${FMGR_MAX}人 +${fmgrBoost(FMGR_MAX)}・年度が替わっても残ります`,stopped=n>0&&fmgrBoostOf(state)===0;
  return html`<section class="manager-card soft-card" aria-label="女性マネージャー"><h3 class="operations-heading"><span class="soft-icon"><${LineIcon} name="player"/></span> 女性マネージャー <small>${n}／${FMGR_MAX}人</small></h3>
    ${n?html`<div class="manager-portraits">${Array.from({length:n},(_,slot)=>html`<div class="manager-portrait" key=${slot}><${ManagerPortrait} slot=${slot}/></div>`)}</div>`:null}
    ${n?html`<p>在籍中（${dateLabel(state.club.fmgr.day)}から）。全部員のやる気が +${fmgrBoost(n)}（試合・練習に効きます。部員の気持ちの画面の表示にも含まれます）。毎月の費用 ${n*FMGR_MONTHLY}万円（運営費から）。${full?'':`あと1人迎えると +${fmgrBoost(n+1)}。`}${stopped?'費用が払えない月は、グラウンドと同じく効果が止まります（いま停止中）。':''}</p>`:html`<p>迎えると、全部員のやる気が +${fmgrBoost(1)} されます（${rule}）。費用が払えない月は効果が止まります。</p>`}
    ${full?null:html`<button disabled=${busy} onClick=${async()=>{if(!ask){setAsk(true);return;}if(await onChange(welcomeFemaleManager))setAsk(false);}}>${ask?'もう一度押して迎える':n?'もう1人迎える':'迎える'}</button>`}${ask&&!full?html` <button disabled=${busy} onClick=${()=>setAsk(false)}>取り消す</button>`:null}
    ${n?html` <button disabled=${busy} onClick=${()=>onChange(dismissFemaleManager)}>1人減らす</button>`:null}
  </section>`;
}
export function Operations({state,busy,onChange}) {
  const [confirm,setConfirm]=useState(false),f=state.club.finance,school=state.schools[state.ownSchool];
  if(!f)return html`<p>運営情報を読み込めません。</p>`;
  const work=nextGroundUpgrade(state),bonus=pct(groundGrowth(state)-1);
  const cfg=FINANCE[school.kind]||FINANCE.public;
  const lastReward=state.archive.records[`goal:${calendar(state.clock.day).season-1}`]?.final?.reward,showReward=lastReward&&lastReward.amount>0;
  return html`<section class="operations"><section class="soft-card">
    <h2 class="operations-heading"><span class="soft-icon"><${LineIcon} name="wallet"/></span> 予算・グラウンド</h2>
    <div class="operations-overview"><div>
    <p class="operations-money"><span>年間予算 <strong>${f.budget}万円</strong></span>　<span>積立金 <strong>${f.savings}万円</strong></span></p>
    <p>学校予算 ${cfg.annual}万円／年・部費等 ${cfg.monthly}万円／月。年度末の予算残額は積立金へ移ります。</p>
    ${showReward?html`<p>年度目標の追加支給: 前年度 <strong>${lastReward.amount}万円</strong>（${lastReward.items.map(i=>i.what).join('・')}。年間上限 ${lastReward.cap}万円）。未達でも減点はありません。</p>`:null}
    </div><div class="operations-ground">
    <p>グラウンド <strong>${groundLabel(school.facility)}</strong> · ${f.active?'稼働中':'維持費不足で効果停止中'} · 維持費 ${FINANCE.maintenance[school.facility]}万円／年</p>
    ${state.club.fmgr?html`<p>毎月の固定費 女性マネージャー ${state.club.fmgr.n}人 ${state.club.fmgr.n*FMGR_MONTHLY}万円（年間${state.club.fmgr.n*FMGR_MONTHLY*12}万円）</p>`:null}
    <p>現在の練習ポイント +${bonus}%</p>
    ${work?html`
      <p>${groundLabel(work.target)}へ改修 ${work.step}／${work.count} · ${work.price}万円 · 改修後の練習 +${pct(work.growth-1)}%（稼働時） · 維持費 ${work.maintenance}万円／年</p>
      <button class="primary" disabled=${busy||work.after<0} onClick=${async()=>{if(!confirm){setConfirm(true);return;}if(await onChange(upgradeGround))setConfirm(false);}}>${confirm?'もう一度押して改修':'改修する'}</button>
      ${confirm?html`<button disabled=${busy} onClick=${()=>setConfirm(false)}>取り消す</button>`:null}
      <p>${work.after<0?`積立金が ${-work.after}万円不足しています。`:`支払い後の積立金 ${work.after}万円`}</p>
    `:html`<p>グラウンドは最高段階です。</p>`}
    </div></div></section>
    <${EquipmentCard} state=${state} busy=${busy} onChange=${onChange}/>
    <${ManagerCard} state=${state} busy=${busy} onChange=${onChange}/>
  </section>`;
}

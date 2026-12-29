import {MANAGER_PERKS,activeManagers} from '../sim/managerPerks.js';
import {calendar,dateLabel} from '../sim/clock.js';
import {html,useState} from './vendor/preact-htm.js';
import {FINANCE,FMGR_MONTHLY,groundGrowth,groundLabel,nextGroundUpgrade,upgradeGround} from '../sim/finance.js';
import {EQUIP_CAP,ENV_CAP,SLOT_NAMES} from '../data/equipment-upgrades.js';
import {cappedTargets} from '../sim/equipment.js';
import {EQUIP_SLOTS,PLAN_NAMES,PLANS,FOCUSES,planItem,equipSubOf,planCost,setEquipPlan} from '../sim/equipPlans.js';
import {equipOutlook} from '../sim/equipOutlook.js';
import {MENUS} from '../sim/training.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {welcomeFemaleManager,dismissFemaleManager,femaleManagerCount} from '../sim/captain.js';
import {FMGR_MAX,fmgrBoost,fmgrBoostOf} from '../sim/playerMood.js';
import {INCOME} from '../sim/clubIncome.js';
import {SponsorCard} from './sponsor.js';
import {ManagerPortrait,GuidePortrait,HIRED_NAMES} from './managerPortrait.js';
import {GUIDE_NAME} from './guideRules.js';
import {LineIcon} from './lineIcon.js';
import {Q} from './dashboard.js';

const pct=value=>Number((value*100).toFixed(3));
const targetName=({menu,abilities})=>MENUS[menu].name+(abilities?`（${abilities.map(key=>ABILITY_LABELS[key]).join('・')}）`:'');
const itemTargets=item=>item.menus.map(menu=>targetName({menu,abilities:item.abilities})).join('・')+
  (item.keeper===true?' · GKのみ':item.keeper===false?' · フィールドプレーヤーのみ':'');

export function EquipmentCard({state,busy,onChange,annualIncome,annualCost,forecast}) {
  const sub=equipSubOf(state),now=planCost(sub.now),next=planCost(sub.next),outlook=equipOutlook(state);
  const changed=EQUIP_SLOTS.some(slot=>sub.now[slot]!==sub.next[slot])||sub.now.focus!==sub.next.focus;
  return html`<section class="equipment-card soft-card ops-qcard" aria-label="用具">
    <h3 class="operations-heading"><span class="soft-icon"><${LineIcon} name="kit"/></span> 用具（月額制）</h3>
    <div class="finance-summary" aria-label="年度の収支目安"><span>年間収入目安 <b>${annualIncome}万円</b></span><span>年間固定費目安 <b>−${annualCost}万円</b></span><span>年間収支目安 <b>${annualIncome-annualCost}万円</b></span><span>年度末残高見込み <b>${forecast}万円</b></span><${Q} title="収支の見込み"><p>現在の設備・予定器具と固定費が続く場合の目安です。今後の改修、追加支給、臨時収支は含みません。</p><//></div>
    <p class="operations-money"><span>今月の月額 <strong>${sub.stopped?0:now}万円</strong></span>${changed?html`<span>来月から <strong>${next}万円</strong></span>`:null}
      <span>見通し <strong>${!next?'支払いなし':outlook?`${outlook.months}か月`:'12か月以上'}</strong></span></p>
    ${sub.stopped?html`<p class="equip-stopped" role="alert">月額 ${now}万円が払えないため、今月は用具の効果が止まっています。段階は下がりません。</p>`:null}
    ${next&&outlook?html`<p class="equip-cap-note">このままだと${outlook.month}月に払えず、効果が止まります。</p>`:null}
    <div class="equip-slots">${EQUIP_SLOTS.map(slot=>{
      const level=sub.next[slot],item=planItem(slot,sub.next.focus),capped=cappedTargets(state,slot,level);
      return html`<div class="equip-slot" key=${slot}>
        <div class="equip-head"><b>${SLOT_NAMES[slot]}</b><em>${PLAN_NAMES[level]}${level!==sub.now[slot]?'（来月から）':''}</em></div>
        <div class="equip-levels" role="group" aria-label=${`${SLOT_NAMES[slot]}の段階`}>${PLAN_NAMES.map((name,i)=>html`<button key=${i} aria-pressed=${level===i} disabled=${busy} onClick=${()=>onChange(s=>setEquipPlan(s,slot,i))}>
          <b>${name}</b><small>${i?`月${PLANS[slot].price[i]}万`:'0円'}</small><small>+${pct(PLANS[slot].bonus[i])}%</small></button>`)}</div>
        ${slot==='gear'?html`<div class="equip-focus" role="group" aria-label="練習器具の重点">重点 ${Object.entries(FOCUSES).map(([key,name])=>html`<button key=${key} aria-pressed=${sub.next.focus===key} disabled=${busy} onClick=${()=>onChange(s=>setEquipPlan(s,'gear',equipSubOf(s).next.gear,key))}>${name}</button>`)}</div>`:null}
        <p>${itemTargets(item)}</p>
        ${capped.length?html`<small class="equip-cap-note" role="note">1つ下の段階と加点が同じ練習があります（上限のため）: ${capped.map(targetName).join('・')}</small>`:null}
      </div>`;
    })}</div>
    <${Q} title="用具"><p>月額は毎月はじめに年度予算から払います（積立金は使いません）。段階の変更は翌月から。払えない月は用具の効果だけが止まります。</p><p>用具 最大 +${pct(EQUIP_CAP)}% · グラウンド込み 最大 +${pct(ENV_CAP-1)}%</p><//>
  </section>`;
}

function ManagerCard({state,busy,onChange}) {
  const [ask,setAsk]=useState(false),n=femaleManagerCount(state),full=n>=FMGR_MAX;
  const rule=`${FMGR_MAX}人まで・1人あたり毎月${FMGR_MONTHLY}万円・全部員のやる気が1人 +${fmgrBoost(1)}／2人 +${fmgrBoost(2)}／${FMGR_MAX}人 +${fmgrBoost(FMGR_MAX)}・年度が替わっても残ります`,stopped=n>0&&fmgrBoostOf(state)===0;
  return html`<section class="manager-card soft-card ops-qcard" aria-label="女性マネージャー"><h3 class="operations-heading"><span class="soft-icon"><${LineIcon} name="player"/></span> 女性マネージャー <small>雇用 ${n}／${FMGR_MAX}人</small></h3>
    <div class="manager-body"><div class="manager-portraits">
      <figure class="manager-guide"><div class="manager-portrait"><${GuidePortrait}/></div><figcaption><b>${GUIDE_NAME}</b><small>案内役・費用なし</small></figcaption></figure>
      ${Array.from({length:n},(_,slot)=>html`<figure key=${slot}><div class="manager-portrait"><${ManagerPortrait} slot=${slot}/></div><figcaption><b>${HIRED_NAMES[slot]}</b><small>雇用 ${slot+1}人目</small></figcaption></figure>`)}
    </div><div class="manager-info">
    ${n?html`<p><span class="ops-chip"><${LineIcon} name="mind"/>やる気 <strong>+${fmgrBoost(n)}</strong></span><span class="ops-chip"><${LineIcon} name="wallet"/>毎月 ${n*FMGR_MONTHLY}万円</span>${full?null:html`<span class="ops-chip"><${LineIcon} name="plus"/>あと1人 +${fmgrBoost(n+1)}</span>`}${stopped?html`<span class="ops-chip stop"><${LineIcon} name="lock"/>停止中</span>`:null}</p>`:html`<p class="ops-chip"><${LineIcon} name="mind"/>やる気 <strong>+${fmgrBoost(1)}</strong> · 月${FMGR_MONTHLY}万円</p>`}
    <ul class="manager-perks">${MANAGER_PERKS.map((t,i)=>html`<li key=${i} style=${activeManagers(state)>i?'':'opacity:.5'}><strong>${i+1}人</strong> ${activeManagers(state)>i?'✓ ':''}${t}</li>`)}</ul>
    </div></div>
    <${Q} title="女性マネージャー"><p>${GUIDE_NAME}は画面の案内役で、はじめから居ます（人数・費用・効果には数えません）。</p><p>雇えるのは${rule}。</p>${n?html`<p>在籍中（${dateLabel(state.club.fmgr.day)}から）。やる気は試合・練習に効きます（部員の気持ちの画面の表示にも含まれます）。費用は運営費から。</p>`:null}<p>費用が払えない月は、グラウンドと同じく効果が止まります。</p><//>
    ${full?null:html`<button disabled=${busy} onClick=${async()=>{if(!ask){setAsk(true);return;}if(await onChange(welcomeFemaleManager))setAsk(false);}}>${ask?`もう一度押して${HIRED_NAMES[n]}を迎える`:`${HIRED_NAMES[n]}を迎える`}</button>`}${ask&&!full?html` <button disabled=${busy} onClick=${()=>setAsk(false)}>取り消す</button>`:null}
    ${n?html` <button disabled=${busy} onClick=${()=>onChange(dismissFemaleManager)}>${HIRED_NAMES[n-1]}を減らす</button>`:null}
  </section>`;
}
// 運営（B113）: 常設の説明文をやめ、数字とゲージにする。計算式は「？」へ。改修は積立金が足りなければ押せず、不足額を添える
const GROWTH_MAX=FINANCE.growth[3]-1;
function Bar({label,value,max,mark,word}) {
  const w=v=>`${Math.max(0,Math.min(100,v/max*100))}%`;
  return html`<span class="ops-bar"><i role="meter" aria-label=${label} aria-valuemin="0" aria-valuemax=${pct(max)} aria-valuenow=${pct(value)} aria-valuetext=${word}><b style=${{width:w(value)}}></b>${mark!==undefined?html`<em style=${{left:w(mark)}}></em>`:null}</i></span>`;
}
function Pips({step,count,label}) {
  return html`<span class="ops-pips" role="img" aria-label=${`${label} ${step-1}／${count}段まで済み`}>${Array.from({length:count},(_,i)=>html`<b key=${i} class=${i<step-1?'done':i===step-1?'next':''}></b>`)}</span>`;
}
export function Operations({state,busy,onChange}) {
  const [confirm,setConfirm]=useState(false),f=state.club.finance,school=state.schools[state.ownSchool];
  if(!f)return html`<p>運営情報を読み込めません。</p>`;
  const work=nextGroundUpgrade(state),growth=groundGrowth(state)-1,bonus=pct(growth);
  const cfg=FINANCE[school.kind]||FINANCE.public,maint=FINANCE.maintenance[school.facility];
  const lastReward=state.archive.records[`goal:${calendar(state.clock.day).season-1}`]?.final?.reward,showReward=lastReward&&lastReward.amount>0;
  const income=state.archive.records[`income:${calendar(state.clock.day).season-1}`];
  const parts=income?[['評判',income.standing,'star'],['後援会',income.support,'cups'],['OB',income.alumni,'player']]:[];
  const short=work&&work.after<0?-work.after:0,fixed=state.club.fmgr?state.club.fmgr.n*FMGR_MONTHLY:0;
  const c=calendar(state.clock.day),remaining=(3-c.month+12)%12,gear=planCost(equipSubOf(state).next);
  let expenses=0;for(let i=1;i<=remaining;i++){const month=(c.month+i-1)%12+1,index=(month+8)%12;expenses+=Math.floor(maint*(index+1)/12)-Math.floor(maint*index/12)+fixed+gear;}
  const forecast=f.budget+f.savings+remaining*cfg.monthly-expenses,annualIncome=cfg.annual+cfg.monthly*12+(income?.total||0),annualCost=maint+fixed*12+gear*12;
  return html`<section class="operations"><section class="soft-card ops-main">
    <h2 class="operations-heading"><span class="soft-icon"><${LineIcon} name="wallet"/></span> 予算・グラウンド</h2>
    <${Q} title="予算・グラウンド">
      <p>年間予算: 学校予算 ${cfg.annual}万円／年・部費等 ${cfg.monthly}万円／月。年度末の予算残額は積立金へ移ります。</p>
      <p>部費の増額（毎年4月に予算へ）: 評判（学校の格×${INCOME.standing}）・後援会（カップ1勝${INCOME.win}万円、優勝は+${INCOME.champion}万円、リーグ昇格+${INCOME.promotion}万円）・OB寄付（卒業生の活躍に応じて、上限${INCOME.alumniCap}万円）。</p>
      ${showReward?html`<p>年度目標の追加支給: 前年度 ${lastReward.amount}万円（${lastReward.items.map(i=>i.what).join('・')}。年間上限 ${lastReward.cap}万円）。未達でも減点はありません。</p>`:null}
      <p>グラウンドの維持費と女性マネージャーの費用は毎月、予算から（足りない分は積立金から）払います。払えない月は効果が止まります。練習ポイントの上乗せは 土 +0%・専用 +${pct(FINANCE.growth[2]-1)}%・人工芝 +${pct(GROWTH_MAX)}%（稼働時。改修は段ごとに少しずつ上がる）。</p>
      ${work?html`<p>改修: ${groundLabel(work.target)}まで ${work.count}段・1段 ${work.price}万円（積立金から）。この段のあとの維持費 ${work.maintenance}万円／年。</p>`:null}
      ${fixed?html`<p>女性マネージャーの固定費 毎月${fixed}万円（年間${fixed*12}万円）。</p>`:null}
    <//>
    <div class="operations-overview"><div>
    <p class="operations-money"><span><${LineIcon} name="wallet"/>年間予算 <strong>${f.budget}万円</strong></span><span><${LineIcon} name="save"/>積立金 <strong>${f.savings}万円</strong></span></p>
    ${income?html`<div class="ops-income"><span class="ops-label">今年度の増額 <strong>+${income.total}万円</strong></span>
      <span class="ops-stack" role="img" aria-label=${parts.map(([n,v])=>`${n} ${v}万円`).join('・')}>${parts.map(([n,v],i)=>v>0?html`<b key=${n} class=${`p${i}`} style=${{flexGrow:v}}></b>`:null)}</span>
      <span class="ops-legend">${parts.map(([n,v,icon],i)=>html`<span key=${n} class=${`p${i}`}><${LineIcon} name=${icon}/>${n} ${v}</span>`)}</span></div>`:html`<p class="ops-label"><${LineIcon} name="week"/>増額は毎年4月</p>`}
    ${showReward?html`<p class="ops-chip"><${LineIcon} name="medal"/>目標の追加 <strong>+${lastReward.amount}万円</strong></p>`:null}
    ${fixed?html`<p class="ops-chip"><${LineIcon} name="player"/>毎月 <strong>−${fixed}万円</strong></p>`:null}
    ${work?html`<div class="ops-row ops-save"><span class="ops-label"><${LineIcon} name="save"/>改修まで</span><${Bar} label="積立金と改修の費用" value=${Math.min(f.savings,work.price)} max=${work.price} word=${`${f.savings}／${work.price}万円`}/><strong>${Math.min(100,Math.floor(f.savings/work.price*100))}%</strong></div>`:null}
    </div><div class="operations-ground">
    <p class="ops-ground-head"><span class="ops-chip"><${LineIcon} name="flag"/>グラウンド <strong>${groundLabel(school.facility)}</strong></span>
      <span class=${`ops-chip ${f.active?'ok':'stop'}`}><${LineIcon} name=${f.active?'check':'lock'}/>${f.active?'稼働':'停止'}</span><span class="ops-chip">維持 ${maint}万/年</span></p>
    <div class="ops-row"><span class="ops-label"><${LineIcon} name="train"/>練習</span><${Bar} label="練習ポイントの上乗せ" value=${growth} max=${GROWTH_MAX} mark=${work?work.growth-1:undefined} word=${`+${bonus}%`}/><strong>+${bonus}%</strong></div>
    ${work?html`
      <div class="ops-row"><span class="ops-label"><${LineIcon} name="stairs"/>${groundLabel(work.target)}へ</span><${Pips} step=${work.step} count=${work.count} label=${`${groundLabel(work.target)}への改修`}/><strong>${work.step}／${work.count}</strong></div>
      <div class="ops-work"><span>${work.price}万円 → 練習 <strong>+${pct(work.growth-1)}%</strong></span>
      ${short?html`<button class="primary" disabled aria-describedby="ops-short">改修する</button><span id="ops-short" class="ops-short" role="note"><${LineIcon} name="lock"/>あと <strong>${short}万円</strong></span>`:html`
      <button class="primary" disabled=${busy} onClick=${async()=>{if(!confirm){setConfirm(true);return;}if(await onChange(upgradeGround))setConfirm(false);}}>${confirm?'もう一度押して改修':'改修する'}</button>
      ${confirm?html`<button disabled=${busy} onClick=${()=>setConfirm(false)}>取り消す</button>`:html`<span class="ops-after">払った後の積立金 ${work.after}万円</span>`}`}</div>
    `:html`<p class="ops-chip"><${LineIcon} name="check"/>最高段階</p>`}
    </div></div></section>
    <${SponsorCard} state=${state} busy=${busy} onChange=${onChange}/>
    <${EquipmentCard} state=${state} busy=${busy} onChange=${onChange} annualIncome=${annualIncome} annualCost=${annualCost} forecast=${forecast}/>
    <${ManagerCard} state=${state} busy=${busy} onChange=${onChange}/>
  </section>`;
}

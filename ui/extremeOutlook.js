// スタメンの連携の見込み（SHO 2026-12-10）。戦術のスタメン・試合前のスタメンの両方で LineupEditor が出す。
// 計算は sim/extremeOutlook.js の lineupOutlook だけ（2画面で同じ）。数字・基準・組名は「？」の中。起こりやすさは出さない。
import {html,useRef} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {traitIcons} from './playerLabel.js';
import {OUTLOOK_TIERS} from '../sim/extremeOutlook.js';
import {AB_ANCHOR} from '../engine/abil.js';

const traitOf=id=>traitIcons({traits:[id]})[0];
const pct=v=>`${Math.round(v*100)}%`;
const T_WORD=['なし','低','中','高'];
const MAX_ICONS=3;
export function ComboPairIcon({a,b}){
  return html`<span class="combo-pair" aria-hidden="true"><span>${traitOf(a)?.icon??'◆'}</span><span>${traitOf(b)?.icon??'◆'}</span></span>`;
}
const abilTxt=v=>v.toFixed(1);
// 「？」の T の基準の行（高→低）。XT_TIERS から毎回作る（境目は仮の値で変わるため、数字を書き写さない）
// 能力の目盛りの説明。基準値（engine の AB_ANCHOR）と一番上の段の境目から作る（数字を書き写さない）
export const abilScaleLine=()=>`能力の目盛りはエンジンの基準値が ${abilTxt(AB_ANCHOR)} で、ゲーム内の強いチームでも ${abilTxt(OUTLOOK_TIERS[OUTLOOK_TIERS.length-1].abil)} 前後です。`;
export const tierRuleLines=()=>OUTLOOK_TIERS.map((t,i)=>`${T_WORD[i+1]}：連携 ${pct(t.link)}・能力 ${abilTxt(t.abil)} 以上`).reverse();
// 次の段（いま届いている段の1つ上）。境目は XT_TIERS（OUTLOOK_TIERS）から読む。書き写さない
const reached=(o,t)=>o.link>=t.link-1e-9&&o.abil>=t.abil-1e-9;
export function nextTierNeed(outlook){
  if(!outlook.full||outlook.tier==='locked')return null;
  const n=OUTLOOK_TIERS.findIndex(t=>!reached(outlook,t));
  if(n<0)return {top:true};
  const t=OUTLOOK_TIERS[n],lo=OUTLOOK_TIERS[n-1];
  // ゲージの埋まり: 1つ下の境目から次の境目までの割合。段階1は 連携0 から、能力は「段階1の境目 − 段階1〜2の間隔×2」から（境目は XT_TIERS から読む）
  const fill=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a||1)));
  return {top:false,tier:n+1,link:{ok:outlook.link>=t.link-1e-9,fill:fill(outlook.link,lo?lo.link:0,t.link),need:t.link},abil:{ok:outlook.abil>=t.abil-1e-9,fill:fill(outlook.abil,lo?lo.abil:t.abil-2*(OUTLOOK_TIERS[1].abil-OUTLOOK_TIERS[0].abil||1),t.abil),need:t.abil}};
}
// 連携・能力の小さなゲージ（次の段までの近さ）。届いていれば チェック、足りなければ 破線の枠と「不足」の語
function NeedGauge({label,part,top}){
  const ok=top||part.ok;
  return html`<span class=${`xo-need${ok?' ok':' lack'}`} data-need=${label}><small>${label}</small><span class="xo-bar"><i style=${{width:`${Math.round((top?1:part.fill)*100)}%`}}></i></span>${ok?html`<${LineIcon} name="check"/>`:html`<small class="xo-lack">不足</small>`}</span>`;
}
// T のゲージ（目盛り3つ）。色だけに頼らず、埋まった数と語で示す
function TierGauge({tier}){
  const n=tier==='locked'?0:tier;
  return html`<span class=${`xo-gauge${tier==='locked'?' locked':''}`} aria-hidden="true">${[1,2,3].map(i=>html`<i key=${i} class=${i<=n?`on t${n}`:''}></i>`)}</span>`;
}
export function ExtremeOutlook({state,outlook}){
  const dialog=useRef(null);
  const {combos,tier}=outlook;
  // B136: まだ使えない機能の用語は見せない。T は解禁（2年目の10月）まで出さず、C も組が無いうちは行ごと隠す
  const locked=tier==='locked';
  if(locked&&!combos.length)return null;
  const name=id=>state.persons[id]?.name?.join(' ')??'';
  const cLabel=combos.length?`コンビ 可 ${combos.length}組`:'コンビ 不可';
  const tLabel=tier==='locked'?'チームエクストリーム まだ（2年目の10月から）':`チームエクストリーム ${T_WORD[tier]}`;
  const need=nextTierNeed(outlook);
  const needLabel=!need?'':need.top?'連携・能力とも最高の段':`次の段（${T_WORD[need.tier]}）まで 連携${need.link.ok?'届いた':'不足'}・能力${need.abil.ok?'届いた':'不足'}`;
  return html`<div class="xo-row" role="group" aria-label=${`エクストリームの見込み ${cLabel}${locked?'':`・${tLabel}`}`}>
    <strong class="xo-label">エクストリーム</strong>
    <span class=${`xo-c${combos.length?' on':''}`} title=${cLabel}><b>C</b>${combos.length
      ?html`${combos.slice(0,MAX_ICONS).map(c=>html`<${ComboPairIcon} key=${c.id} a=${c.a} b=${c.b}/>`)}${combos.length>MAX_ICONS?html`<small>+${combos.length-MAX_ICONS}</small>`:null}`
      :html`<small>不可</small>`}</span>
    ${locked?null:html`<span class="xo-t" title=${tLabel}><small>現在</small><b>T${T_WORD[tier]}</b><${TierGauge} tier=${tier}/></span>`}
    ${need?html`<button type="button" class="xo-needs" title=${needLabel} aria-label=${`${needLabel}。説明を開く`} onClick=${()=>dialog.current?.showModal()}>${need.top?html`<small>最高段階</small>`:html`<small>T${T_WORD[need.tier]}までに必要</small><${NeedGauge} label="連携" part=${need.link}/><${NeedGauge} label="能力" part=${need.abil}/>`}</button>`:null}
    <button type="button" class="xo-help" aria-label="エクストリームの見込みの説明" onClick=${()=>dialog.current?.showModal()}>？</button>
    <dialog ref=${dialog} class="coach-help-dialog xo-dialog" aria-label="エクストリームの見込み">
      <div class="dialog-heading"><h2>エクストリームの見込み</h2><button type="button" onClick=${()=>dialog.current.close()}>閉じる</button></div>
      <div class="coach-help-body">
        <h3>C コンビ（スキルの組）</h3>
        <p>組になるスキルを持つ2人が、両方スタメンにいれば「可」。試合で同じ崩しに2人とも関わると発動することがあります。1人が両方のスキルを持っていても成立しません。図では2人を曲線で結びます。</p>
        ${combos.length?html`<ul>${combos.map(c=>html`<li key=${c.id}><${ComboPairIcon} a=${c.a} b=${c.b}/> ${traitOf(c.a)?.name} × ${traitOf(c.b)?.name}：${c.pairs.map(([i,j])=>`${name(outlook.ids[i])}・${name(outlook.ids[j])}`).join(' / ')}</li>`)}</ul>`:html`<p>いまのスタメンでは、そろう組はありません。</p>`}
        ${locked?null:html`<h3>T チームエクストリーム</h3>
        <p>スタメン11人の連携の平均と、能力（11人の能力の平均）で決まります。${abilScaleLine()}両方が基準に届いた段階が出ます。戦術理解は関係しません。</p>
        <ul>${tierRuleLines().map((l,i)=>html`<li key=${i}>${l}</li>`)}<li>どちらかが「低」の基準に届かない・11人そろわない：なし</li></ul>
        ${outlook.full?html`<p>いまの11人：連携 ${pct(outlook.link)}・能力 ${abilTxt(outlook.abil)}</p><p>T の横の2本のゲージは、次の段までの近さです。届いたものにチェック、足りないものに「不足」が付きます。能力は調子・疲れ・ポジションの向き不向きでも上下します。</p>${outlook.fam!=null?html`<p class="xo-ref">参考（T には関係しない）：戦術理解 ${pct(outlook.fam)}</p>`:null}`:html`<p>スタメンが11人そろうと計算します。</p>`}`}
      </div>
    </dialog>
  </div>`;
}
// 図の連携線（C が可の組の2人）。押せない（pointer-events なし）。同じ2人に組が重なるときは曲がり方を変える
export function ComboLines({points,combos}){
  const seen=new Map(),lines=[],marks=[];
  for(const c of combos)c.pairs.forEach(([i,j],q)=>{
    if(!points[i]||!points[j])return;
    const key=i<j?`${i}:${j}`:`${j}:${i}`,k=seen.get(key)||0;seen.set(key,k+1);
    const [x1,y1]=points[i],[x2,y2]=points[j],dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1;
    const bend=(k%2?-1:1)*(6+4*Math.floor(k/2)),cx=(x1+x2)/2-dy/len*bend,cy=(y1+y2)/2+dx/len*bend;
    lines.push(html`<path key=${`${c.id}:${q}`} class="combo-link" data-combo=${c.id} data-slots=${`${i}:${j}`} d=${`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`} vector-effect="non-scaling-stroke"/>`);
    if(q===0)marks.push(html`<span key=${c.id} class="combo-mark" style=${{left:`${(x1+2*cx+x2)/4}%`,top:`${(y1+2*cy+y2)/4}%`}}><${ComboPairIcon} a=${c.a} b=${c.b}/></span>`);
  });
  if(!lines.length)return null;
  return html`<svg class="lineup-links combo-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${marks}`;
}

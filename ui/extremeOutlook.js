// スタメンの連携の見込み（SHO 2026-12-10）。戦術のスタメン・試合前のスタメンの両方で LineupEditor が出す。
// 計算は sim/extremeOutlook.js の lineupOutlook だけ（2画面で同じ）。数字・基準・組名は「？」の中。起こりやすさは出さない。
import {html,useRef} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {traitIcons} from './playerLabel.js';
import {OUTLOOK_TIERS} from '../sim/extremeOutlook.js';

const traitOf=id=>traitIcons({traits:[id]})[0];
const pct=v=>`${Math.round(v*100)}%`;
const T_WORD=['なし','低','中','高'];
const MAX_ICONS=3;
export function ComboPairIcon({a,b}){
  return html`<span class="combo-pair" aria-hidden="true"><span>${traitOf(a)?.icon??'◆'}</span><span>${traitOf(b)?.icon??'◆'}</span></span>`;
}
// T のゲージ（目盛り3つ）。色だけに頼らず、埋まった数と語で示す
function TierGauge({tier}){
  const n=tier==='locked'?0:tier;
  return html`<span class=${`xo-gauge${tier==='locked'?' locked':''}`} aria-hidden="true">${[1,2,3].map(i=>html`<i key=${i} class=${i<=n?`on t${n}`:''}></i>`)}</span>`;
}
export function ExtremeOutlook({state,outlook}){
  const dialog=useRef(null);
  const {combos,tier}=outlook;
  const name=id=>state.persons[id]?.name?.join(' ')??'';
  const cLabel=combos.length?`コンビ 可 ${combos.length}組`:'コンビ 不可';
  const tLabel=tier==='locked'?'チーム連携 まだ（2年目の10月から）':`チーム連携 ${T_WORD[tier]}`;
  return html`<div class="xo-row" role="group" aria-label=${`連携の見込み ${cLabel}・${tLabel}`}>
    <span class=${`xo-c${combos.length?' on':''}`} title=${cLabel}><b>C</b>${combos.length
      ?html`${combos.slice(0,MAX_ICONS).map(c=>html`<${ComboPairIcon} key=${c.id} a=${c.a} b=${c.b}/>`)}${combos.length>MAX_ICONS?html`<small>+${combos.length-MAX_ICONS}</small>`:null}`
      :html`<small>不可</small>`}</span>
    <span class="xo-t" title=${tLabel}><b>T</b><${TierGauge} tier=${tier}/>${tier==='locked'?html`<${LineIcon} name="lock"/><small>まだ</small>`:html`<small>${T_WORD[tier]}</small>`}</span>
    <button type="button" class="xo-help" aria-label="連携の見込みの説明" onClick=${()=>dialog.current?.showModal()}>？</button>
    <dialog ref=${dialog} class="coach-help-dialog xo-dialog" aria-label="連携の見込み">
      <div class="dialog-heading"><h2>連携の見込み</h2><button type="button" onClick=${()=>dialog.current.close()}>閉じる</button></div>
      <div class="coach-help-body">
        <h3>C コンビ（特性の組）</h3>
        <p>組になる特性を持つ2人が、両方スタメンにいれば「可」。試合で同じ崩しに2人とも関わると発動することがあります。1人が両方の特性を持っていても成立しません。図では2人を曲線で結びます。</p>
        ${combos.length?html`<ul>${combos.map(c=>html`<li key=${c.id}><${ComboPairIcon} a=${c.a} b=${c.b}/> ${traitOf(c.a)?.name} × ${traitOf(c.b)?.name}：${c.pairs.map(([i,j])=>`${name(outlook.ids[i])}・${name(outlook.ids[j])}`).join(' / ')}</li>`)}</ul>`:html`<p>いまのスタメンでは、そろう組はありません。</p>`}
        <h3>T チーム連携</h3>
        <p>スタメン11人の戦術理解の平均と、連携の平均で決まります。両方が基準に届いた段階が出ます。</p>
        <ul>${OUTLOOK_TIERS.map((t,i)=>html`<li key=${i}>${T_WORD[i+1]}：理解 ${pct(t.fam)}・連携 ${pct(t.link)} 以上</li>`).reverse()}<li>どちらかが「低」の基準に届かない・11人そろわない：なし</li></ul>
        ${outlook.full?html`<p>いまの11人：理解 ${pct(outlook.fam)}・連携 ${pct(outlook.link)}</p>`:html`<p>スタメンが11人そろうと計算します。</p>`}
        <p>チーム連携は2年目の10月から出ます。それまでは「まだ」と表示し、C だけが起こります。</p>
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

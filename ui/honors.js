// B81: 部の「実績」タブ。実績の棚（絵のタイル）と、世代の名前・歴代（主将・10番・得点王の顔）。
// 数えるのは sim/honors.js（記録から毎回計算。保存は増やさない）。文字は短く、説明は「？」へ。
import {html,useState} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {Portrait} from './portrait.js';
import {achievements,generations,yearHonors} from '../sim/honors.js';
import {comboDex} from '../sim/comboDex.js';
import {traitIcons} from './playerLabel.js';
import {dateLabel} from '../sim/clock.js';

function Q({title,children}){
  return html`<details class="home-q"><summary aria-label=${`${title}の説明`}><span aria-hidden="true">？</span></summary><div class="home-q-body">${children}</div></details>`;
}
const surname=(state,id)=>state.persons[id]?.name[0]??'';
// 顔＋姓＋役の絵。role: 'band'（主将）・'ball'（得点王）・'no10'（10番）
function Who({state,id,role,extra,no=10}){
  const p=id&&state.persons[id];
  if(!p)return html`<span class="honor-who none" aria-label="なし">－</span>`;
  return html`<span class="honor-who"><${Portrait} player=${p} size=${28}/><span class="honor-role" aria-hidden="true">${role==='no10'?html`<b>${no}</b>`:html`<${LineIcon} name=${role}/>`}</span><small>${surname(state,id)}${extra??''}</small></span>`;
}
function Detail({state,a}){
  const rows=a.persons.length?a.persons.slice(-4).reverse().map(id=>({id,years:null})):a.years.slice(-4).reverse().map(y=>({year:y,h:yearHonors(state,y)}));
  return html`<div class="honor-detail" role="region" aria-label=${a.label}>
    <p class="honor-head"><${LineIcon} name=${a.icon}/><b>${a.label}</b><span>${a.years.length}回</span></p>
    ${rows.length?html`<ul>${rows.map(r=>r.id?html`<li key=${r.id}><${Who} state=${state} id=${r.id} role="star"/></li>`
      :html`<li key=${r.year}><time>${r.year}</time><${Who} state=${state} id=${r.h?.captain} role="band"/><${Who} state=${state} id=${r.h?.scorer?.id} role="ball" extra=${r.h?.scorer?` ${r.h.scorer.g}`:''}/></li>`)}</ul>`
      :html`<p class="home-none">まだありません</p>`}</div>`;
}
// B83: 連携コンビの図鑑（15組）。取った組はスキルの絵2つと回数、未取得は伏せる（「？」の絵だけ）
const traitOf=id=>traitIcons({traits:[id]})[0];
function ComboPair({a,b}){
  const x=traitOf(a),y=traitOf(b);
  return html`<span class="combo-pair" aria-hidden="true"><span>${x?.icon??'◆'}</span><span>${y?.icon??'◆'}</span></span>`;
}
function ComboDetail({state,r}){
  const x=traitOf(r.a),y=traitOf(r.b),pairs=r.pairs.filter(p=>state.persons[p.a]&&state.persons[p.b]).slice(0,3);
  return html`<div class="honor-detail" role="region" aria-label=${`${x?.name}と${y?.name}`}>
    <p class="honor-head"><${ComboPair} a=${r.a} b=${r.b}/><b class="combo-names"><span>${x?.name}</span> × <span>${y?.name}</span></b><span class="combo-count">${r.n}回${r.goals?html` <${LineIcon} name="ball"/>${r.goals}`:''}</span></p>
    ${!r.done?html`<p>未発動 · ${x?.desc} ／ ${y?.desc}</p>`:null}
    ${r.first?html`<p class="combo-first"><${LineIcon} name="flag"/><time>${dateLabel(r.first.day)}</time></p>`:null}
    ${pairs.length?html`<ul>${pairs.map(p=>html`<li key=${p.a+p.b}><${Who} state=${state} id=${p.a} role="star"/><${Who} state=${state} id=${p.b} role="star"/><span class="combo-n">${p.n}</span></li>`)}</ul>`:null}</div>`;
}
function ComboShelf({state}){
  const dex=comboDex(state),[sel,setSel]=useState(null),cur=dex.find(r=>r.id===sel),got=dex.filter(r=>r.done).length;
  return html`<section class="honor-combos" aria-label="エクストリームコンビ">
    <header><span class="home-eyebrow"><${LineIcon} name="team"/>エクストリーム ${got}/${dex.length}</span>
      <${Q} title="エクストリームコンビ"><p>試合で発動した「スキルの組」を集めます。絵＝2人のスキル、数字＝回数、ボール＝得点につながった回数、旗＝初めての日。押すと、組んだ2人が見えます（2人が決まった場面だけ）。</p><p>自校の公式戦・練習試合の記録から毎回数えます。2026年12月より前の記録・他校どうし・サクセス・プロモードの試合は載りません。</p><//></header>
    <div class="honor-tiles combo-tiles">${dex.map(r=>{const x=traitOf(r.a),y=traitOf(r.b);return html`<button key=${r.id} class=${`honor-tile${r.done?' done':''}`} aria-pressed=${sel===r.id} aria-label=${`${x?.name}と${y?.name} ${r.n}回`} onClick=${()=>setSel(sel===r.id?null:r.id)}>
      <${ComboPair} a=${r.a} b=${r.b}/><small>${x?.name} × ${y?.name}</small>${r.done?html`<b>${r.n}</b>`:html`<i class="honor-pending" role="img" aria-label="未発動" title="未発動"><${LineIcon} name="lock"/></i>`}</button>`;})}</div>
    ${cur?html`<${ComboDetail} state=${state} r=${cur}/>`:null}
  </section>`;
}
export function HonorsTab({state}){
  const list=achievements(state),[sel,setSel]=useState(null),cur=list.find(a=>a.id===sel),gens=generations(state);
  return html`<div class="honors">
    <section class="honor-shelf" aria-label="実績の棚">
      <header><span class="home-eyebrow"><${LineIcon} name="cups"/>実績</span>
        <${Q} title="実績"><p>達成した実績を、記録から毎回数えています（新しく残すものはありません）。</p><p>県三冠＝同じ年度に県リーグ1位・総体県予選優勝・選手権県予選優勝。全国出場・全国制覇は全国選手権と全国総体のどちらでも数えます。</p><p>押すと、その年度の主将と得点王が見えます。</p><//></header>
      <div class="honor-tiles">${list.map(a=>html`<button key=${a.id} class=${`honor-tile${a.done?' done':''}${a.gold&&a.done?' gold':''}`} aria-pressed=${sel===a.id} aria-label=${`${a.label} ${a.done?a.years.length+'回':'まだ'}`} onClick=${()=>setSel(sel===a.id?null:a.id)}>
        <${LineIcon} name=${a.icon}/><small>${a.label}</small>${a.done?html`<b>${a.years.length}</b>`:html`<i class="honor-pending" role="img" aria-label="未達成" title="未達成"><${LineIcon} name="lock"/></i>`}</button>`)}</div>
      ${cur?html`<${Detail} state=${state} a=${cur}/>`:null}
    </section>
    <${ComboShelf} state=${state}/>
    <section class="honor-gens" aria-label="歴代">
      <header><span class="home-eyebrow"><${LineIcon} name="player"/>歴代</span>
        <${Q} title="歴代"><p>世代の名前は、その年度の得点王（いなければ主将、特別な番号）の姓です。得点王は公式戦の得点の記録から数えます。</p><p>旗＝主将、数字＝特別な番号（引退時の背番号）、ボール＝得点王（得点数）。</p><//></header>
      ${gens.length?html`<ol>${gens.map(g=>html`<li key=${g.year}><time>${g.year}</time><b class="honor-gen">${g.name??'－'}</b>
        <${Who} state=${state} id=${g.captain} role="band"/><${Who} state=${state} id=${g.no10} role="no10" no=${g.aceNo??10}/><${Who} state=${state} id=${g.scorer?.id} role="ball" extra=${g.scorer?` ${g.scorer.g}`:''}/></li>`)}</ol>`
        :html`<p class="home-none">年度を終えると残ります</p>`}
    </section></div>`;
}

// B81: 部の「実績」タブ。実績の棚（絵のタイル）と、世代の名前・歴代（主将・10番・得点王の顔）。
// 数えるのは sim/honors.js（記録から毎回計算。保存は増やさない）。文字は短く、説明は「？」へ。
import {html,useState} from './vendor/preact-htm.js';
import {LineIcon} from './lineIcon.js';
import {Portrait} from './portrait.js';
import {achievements,generations,yearHonors} from '../sim/honors.js';

function Q({title,children}){
  return html`<details class="home-q"><summary aria-label=${`${title}の説明`}><span aria-hidden="true">？</span></summary><div class="home-q-body">${children}</div></details>`;
}
const surname=(state,id)=>state.persons[id]?.name[0]??'';
// 顔＋姓＋役の絵。role: 'band'（主将）・'ball'（得点王）・'no10'（10番）
function Who({state,id,role,extra}){
  const p=id&&state.persons[id];
  if(!p)return html`<span class="honor-who none" aria-label="なし">－</span>`;
  return html`<span class="honor-who"><${Portrait} player=${p} size=${28}/><span class="honor-role" aria-hidden="true">${role==='no10'?html`<b>10</b>`:html`<${LineIcon} name=${role}/>`}</span><small>${surname(state,id)}${extra??''}</small></span>`;
}
function Detail({state,a}){
  const rows=a.persons.length?a.persons.slice(-4).reverse().map(id=>({id,years:null})):a.years.slice(-4).reverse().map(y=>({year:y,h:yearHonors(state,y)}));
  return html`<div class="honor-detail" role="region" aria-label=${a.label}>
    <p class="honor-head"><${LineIcon} name=${a.icon}/><b>${a.label}</b><span>${a.years.length}回</span></p>
    ${rows.length?html`<ul>${rows.map(r=>r.id?html`<li key=${r.id}><${Who} state=${state} id=${r.id} role="star"/></li>`
      :html`<li key=${r.year}><time>${r.year}</time><${Who} state=${state} id=${r.h?.captain} role="band"/><${Who} state=${state} id=${r.h?.scorer?.id} role="ball" extra=${r.h?.scorer?` ${r.h.scorer.g}`:''}/></li>`)}</ul>`
      :html`<p class="home-none">まだありません</p>`}</div>`;
}
export function HonorsTab({state}){
  const list=achievements(state),[sel,setSel]=useState(null),cur=list.find(a=>a.id===sel),gens=generations(state);
  return html`<div class="honors">
    <section class="honor-shelf" aria-label="実績の棚">
      <header><span class="home-eyebrow"><${LineIcon} name="cups"/>実績</span>
        <${Q} title="実績"><p>達成した実績を、記録から毎回数えています（新しく残すものはありません）。</p><p>県三冠＝同じ年度に県リーグ1位・総体県予選優勝・選手権県予選優勝。全国出場・全国制覇は全国選手権と全国総体のどちらでも数えます。</p><p>押すと、その年度の主将と得点王が見えます。</p><//></header>
      <div class="honor-tiles">${list.map(a=>html`<button key=${a.id} class=${`honor-tile${a.done?' done':''}${a.gold&&a.done?' gold':''}`} aria-pressed=${sel===a.id} aria-label=${`${a.label} ${a.done?a.years.length+'回':'まだ'}`} onClick=${()=>setSel(sel===a.id?null:a.id)}>
        <${LineIcon} name=${a.icon}/>${a.done?html`<b>${a.years.length}</b>`:html`<i aria-hidden="true">－</i>`}</button>`)}</div>
      ${cur?html`<${Detail} state=${state} a=${cur}/>`:null}
    </section>
    <section class="honor-gens" aria-label="歴代">
      <header><span class="home-eyebrow"><${LineIcon} name="player"/>歴代</span>
        <${Q} title="歴代"><p>世代の名前は、その年度の得点王（いなければ主将、10番）の姓です。得点王は公式戦の得点の記録から数えます。</p><p>旗＝主将、10＝10番、ボール＝得点王（得点数）。</p><//></header>
      ${gens.length?html`<ol>${gens.map(g=>html`<li key=${g.year}><time>${g.year}</time><b class="honor-gen">${g.name??'－'}</b>
        <${Who} state=${state} id=${g.captain} role="band"/><${Who} state=${state} id=${g.no10} role="no10"/><${Who} state=${state} id=${g.scorer?.id} role="ball" extra=${g.scorer?` ${g.scorer.g}`:''}/></li>`)}</ol>`
        :html`<p class="home-none">年度を終えると残ります</p>`}
    </section></div>`;
}

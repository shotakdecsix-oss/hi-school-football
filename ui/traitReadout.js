import {PlayerLabel,traitDescription} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {TRAITS} from '../data/traits.js';
import {TRAIT_REASONS,NEGATIVE_TRAITS,isNewTrait,futureWeaponTraits,traitOutlook} from '../sim/traits.js';
import {isActivePlayer} from '../sim/players.js';
import {dateLabel} from '../sim/clock.js';
import {Portrait} from './portrait.js';
import {arcTraitSource} from '../sim/arcView.js';
import {MENUS} from '../sim/training.js';

// B79-A4: 続きもので得たスキルは、記録から種類（先輩と後輩／壁を越える）を引く（表示は通常のスキルと同じ＝案A）
const gainReason = (e, state, id) => e.reason === 'arc' ? arcTraitSource(state, id, e.day) : TRAIT_REASONS[e.reason] + (isNewTrait(e.trait) && e.reason !== 'admission' ? '・試合出場' : '');

// 覚える候補（上から6つ）。累計は対応する練習のコマ数
function TraitOutlook({player}) {
  const rows=traitOutlook(player).slice(0,6);
  if(!rows.length)return null;
  const min=Math.floor((player.play.traitProgress?.matchTicks||0)/1200);
  return html`<section class="trait-outlook"><h4>覚える候補</h4>
    <ul>${rows.map(r=>{
      const minutes=r.id==='captain'?360:90,old=!isNewTrait(r.id);
      return html`<li key=${r.id} class=${r.ready?'ready':''}><details><summary><b>${TRAITS.find(t=>t.id===r.id).name}</b><span>${Math.min(r.count,24)}/24コマ · ${Math.min(min,minutes)}/${minutes}分 ${r.ready?html`<span aria-label="抽選の対象">✓</span>`:null}</span><meter min=${0} max=${24} value=${Math.min(r.count,24)} aria-label=${`練習 ${r.count}/24コマ`}/><meter min=${0} max=${minutes} value=${Math.min(min,minutes)} aria-label=${`試合出場 ${min}/${minutes}分`}/></summary><small>対象練習: ${r.menus.map(m=>MENUS[m]?.name??m).join('・')}。累計 ${r.count}コマ、出場 ${min}分。${old?`出場が足りなくても練習80コマで対象になります（${r.count}/80）。`:''}</small></details></li>`;
    })}</ul></section>`;
}
export function TraitDetails({player,state=null,source=true}) {
  const ids=player.play.traits||[],history=player.play.traitProgress?.history||[];
  const future=isActivePlayer(player)?futureWeaponTraits(player):[];
  return html`<section class="trait-details">${source?html`<h3>プレースキル ${ids.length}/4</h3>`:null}
    ${ids.length?ids.map(id=>{const t=TRAITS.find(t=>t.id===id),entry=history.find(e=>e.trait===id);if(!t)return null;return html`<article class=${NEGATIVE_TRAITS.includes(id)?'trait-negative':''}><h4>${NEGATIVE_TRAITS.includes(id)?'短所 · ':''}${t.name}</h4><p title=${source?null:traitDescription(t)}>${source?traitDescription(t):traitDescription(t).replace(/（[^）]*）/g,'')}</p>${source?html`<small>${entry?`${dateLabel(entry.day)} · ${gainReason(entry,state,player.id)}`:'もともとの持ち味'}</small>`:null}</article>`;}):html`<p>まだなし</p>`}
    ${source&&isActivePlayer(player)?html`<${TraitOutlook} player=${player}/>`:null}
    ${future.length?html`<p class="future-weapon"><b>${future.map(id=>`未来の${TRAITS.find(t=>t.id===id).name}`).join(' ／ ')}</b><br/><small>発現に必要な能力に近づいています。</small></p>`:null}
  </section>`;
}
export function TraitGains({state,gains}) {
  return html`<section class="trait-gains"><h3>スキルの記録</h3>${gains.map(e=>{const t=TRAITS.find(t=>t.id===e.trait),p=state.persons[e.id];return html`<article class=${NEGATIVE_TRAITS.includes(e.trait)?'trait-negative':''}><header><${Portrait} player=${p} mood=${NEGATIVE_TRAITS.includes(e.trait)?0:2}/><b><${PlayerLabel} player=${p} grade=${true}/> · ${NEGATIVE_TRAITS.includes(e.trait)?'短所 · ':''}${t.name}</b></header><p title=${traitDescription(t)}>${traitDescription(t)}</p><small>${gainReason(e,state,e.id)}</small></article>`;})}</section>`;
}

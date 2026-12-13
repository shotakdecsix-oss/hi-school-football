import {PlayerLabel,traitDescription} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {TRAITS} from '../data/traits.js';
import {TRAIT_REASONS,NEGATIVE_TRAITS,isNewTrait,futureWeaponTraits} from '../sim/traits.js';
import {isActivePlayer} from '../sim/players.js';
import {dateLabel} from '../sim/clock.js';
import {Portrait} from './portrait.js';
import {arcTraitSource} from '../sim/arcView.js';

// B79-A4: 続きもので得た特性は、記録から種類（先輩と後輩／壁を越える）を引く（表示は通常の特性と同じ＝案A）
const gainReason = (e, state, id) => e.reason === 'arc' ? arcTraitSource(state, id, e.day) : TRAIT_REASONS[e.reason] + (isNewTrait(e.trait) && e.reason !== 'admission' ? '・試合出場' : '');

export function TraitDetails({player,state=null,source=true}) {
  const ids=player.play.traits||[],history=player.play.traitProgress?.history||[];
  const future=isActivePlayer(player)?futureWeaponTraits(player):[];
  return html`<section class="trait-details">${source?html`<h3>プレー特性 ${ids.length}/4</h3>`:null}
    ${ids.length?ids.map(id=>{const t=TRAITS.find(t=>t.id===id),entry=history.find(e=>e.trait===id);if(!t)return null;return html`<article class=${NEGATIVE_TRAITS.includes(id)?'trait-negative':''}><h4>${NEGATIVE_TRAITS.includes(id)?'短所 · ':''}${t.name}</h4><p title=${source?null:traitDescription(t)}>${source?traitDescription(t):traitDescription(t).replace(/（[^）]*）/g,'')}</p>${source?html`<small>${entry?`${dateLabel(entry.day)} · ${gainReason(entry,state,player.id)}`:'もともとの持ち味'}</small>`:null}</article>`;}):html`<p>現在、特性はありません。関連する練習や出場の経験から表れることがあります。</p>`}
    ${future.length?html`<p class="future-weapon"><b>${future.map(id=>`未来の${TRAITS.find(t=>t.id===id).name}`).join(' ／ ')}</b><br/><small>発現に必要な能力に近づいています。</small></p>`:null}
  </section>`;
}
export function TraitGains({state,gains}) {
  return html`<section class="trait-gains"><h3>特性の記録</h3>${gains.map(e=>{const t=TRAITS.find(t=>t.id===e.trait),p=state.persons[e.id];return html`<article class=${NEGATIVE_TRAITS.includes(e.trait)?'trait-negative':''}><header><${Portrait} player=${p}/><b><${PlayerLabel} player=${p} grade=${true}/> · ${NEGATIVE_TRAITS.includes(e.trait)?'短所 · ':''}${t.name}</b></header><p title=${source?null:traitDescription(t)}>${source?traitDescription(t):traitDescription(t).replace(/（[^）]*）/g,'')}</p><small>${gainReason(e)}</small></article>`;})}</section>`;
}

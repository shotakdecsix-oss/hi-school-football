import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {TRAITS} from '../data/traits.js';
import {TRAIT_REASONS,NEGATIVE_TRAITS} from '../sim/traits.js';
import {dateLabel} from '../sim/clock.js';
import {Portrait} from './portrait.js';

export function TraitDetails({player}) {
  const ids=player.play.traits||[],history=player.play.traitProgress?.history||[];
  return html`<section class="trait-details"><h3>プレー特性 ${ids.length}/4</h3><p class="muted">特性はプレーの選択や動きに反映されます。長所だけでなく短所もあります。</p>
    ${ids.length?ids.map(id=>{const t=TRAITS.find(t=>t.id===id),entry=history.find(e=>e.trait===id);if(!t)return null;return html`<article class=${NEGATIVE_TRAITS.includes(id)?'trait-negative':''}><h4>${NEGATIVE_TRAITS.includes(id)?'短所 · ':''}${t.name}</h4><p>${t.desc}</p><small>${entry?`${dateLabel(entry.day)}に発現 · ${TRAIT_REASONS[entry.reason]}`:'もともとの持ち味'}</small></article>`;}):html`<p>現在、特性はありません。関連する練習や出場の経験から表れることがあります。</p>`}
  </section>`;
}
export function TraitGains({state,gains}) {
  return html`<section class="trait-gains"><h3>特性が表れました</h3><p>練習や出場の積み重ねから、プレーの傾向や武器が表れています。</p>${gains.map(e=>{const t=TRAITS.find(t=>t.id===e.trait),p=state.persons[e.id];return html`<article class=${NEGATIVE_TRAITS.includes(e.trait)?'trait-negative':''}><header><${Portrait} player=${p}/><b><${PlayerLabel} player=${p} grade=${true}/> · ${NEGATIVE_TRAITS.includes(e.trait)?'短所 · ':''}${t.name}</b></header><p>${t.desc}</p><small>${TRAIT_REASONS[e.reason]}</small></article>`;})}</section>`;
}

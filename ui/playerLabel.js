import {createContext,html,useContext} from './vendor/preact-htm.js';
import {formPercent as condPercent} from '../sim/condition.js';
import {playerType} from '../sim/playerPresentation.js';
import {TRAITS} from '../data/traits.js';
import {isNewTrait} from '../sim/traits.js';

export const PlayerTypeContext = createContext(null);
export const usePlayerTypeReference = () => useContext(PlayerTypeContext);

// 調子は -3〜3。5種類の矢印にまとめ、実際の値は別にそのまま表示する。
const arrowForForm = n => !Number.isFinite(n)?'':n>=2?'⬆️':n===1?'↗️':n===0?'➡️':n===-1?'↘️':'⬇️';
export const formArrow = p => arrowForForm(p?.play?.cond?.form);
export const formPercent = p => condPercent(p?.play?.cond?.form);
const ICONS={run_behind:'🏃',long_shot:'🎯',one_touch:'⚡',hold_ball:'🌀',cut_in:'↪️',long_feed:'🚀',free_kick:'🦵',pk_master:'🥅',long_throw:'🤾',clutch:'🔥',late_hero:'⏱️',big_stage:'🌟',big_stage_weak:'💧',inspire:'📣',body_block:'🛡️',
  playmaker:'🎼',link_up:'🤝',target_man:'🧱',finisher:'👟',overlap:'🔁',switch_play:'↔️',press_resist:'🧲',second_ball:'🔎',captain:'🚩'};
export function traitDescription(t) {
  if(!isNewTrait(t.id))return t.desc;
  if(t.id==='captain')return '統率と協調性を表す記録用の特性。試合中の能力効果・連携の組はありません。';
  return `${t.desc}。試合中の能力効果はありません。`;
}
// ピッチ上の小さなカード用の略称。例: 攻撃的スピード系 LW → 攻スピLW。意味は設定の「選手のアイコンと調子の見方」（PlayerLabelLegend）に書く。
const TYPE_ABBR={'スピード系':'スピ','パワー系':'パワ','スタミナ系':'スタ','テクニック系':'テク','頭脳系':'頭脳','バランス型':'バ'};
export function playerTypeShort(player, reference) {
  const p=player?.play;if(!p?.ab||!p?.pos)return '';
  const [kind,pos]=playerType(player, reference).split(' '),dir=kind.startsWith('攻撃的')?'攻':kind.startsWith('守備的')?'守':'',strength=kind.replace(/^(攻撃的|守備的)/,'');
  return `${dir}${TYPE_ABBR[strength]||strength}${pos||''}`;
}
export function traitIcons(player) {
  return (player?.play?.traits||player?.traits||[]).map(id=>TRAITS.find(t=>t.id===id)).filter(Boolean).map(t=>({id:t.id,name:t.name,kind:t.kind,icon:ICONS[t.id]||'◆',desc:traitDescription(t)}));
}
export function playerLabelText(player, reference) {
  if(!player)return '選手情報なし';
  const name=Array.isArray(player.name)?player.name.join(' '):player.name||'',p=player.play;
  const type=p?.ab&&p?.pos?playerType(player, reference):'',traits=(p?.traits||player.traits||[]).filter(id=>ICONS[id]).map(id=>ICONS[id]).join('');
  const form=formPercent(player);
  return [name,type,traits,form===null?'':`${formArrow(player)}${form}%`].filter(Boolean).join(' ');
}
export function PlayerLabel({player,name,number=false,short=false,limited=false,noForm=false,grade=false,snapshot}) {
  const reference = usePlayerTypeReference();
  if(!player)return html`<span>${name||'選手情報なし'}</span>`;
  const display=name??(Array.isArray(player.name)?player.name.join(' '):player.name||''),p=player.play;
  if(limited)return html`<span class="player-label"><span class="player-label-name">${display}</span></span>`;
  const type=p?.ab&&p?.pos?playerType(player, reference):'',traits=(p?.traits||player.traits||[]).map(id=>TRAITS.find(t=>t.id===id)).filter(Boolean);
  const schoolGrade=snapshot?.grade??player.grade,form=snapshot?.form??p?.cond?.form,arrow=arrowForForm(form),percent=condPercent(form);
  return html`<span class=${`player-label${short?' player-label-short':''}`}><span class="player-label-name">${number&&p?.no!=null?`${p.no} `:''}${display}${grade&&schoolGrade?html` <small class="player-label-grade">${schoolGrade}年</small>`:''}</span>${type?html`<span class="player-label-type">${type}</span>`:null}<span class="player-label-marks">${traits.map(t=>html`<span class="player-label-icon" role="img" aria-label=${`${t.kind==='weapon'?'武器':'特性'} ${t.name}`} title=${`${t.name}：${traitDescription(t)}`}>${ICONS[t.id]||'◆'}</span>`)}${!noForm&&arrow?html`<span class="player-label-form" title=${`調子による試合能力の倍率 ${percent}%`} aria-label=${`調子 ${percent}%`}>${arrow}<small>${percent}%</small></span>`:null}</span></span>`;
}
export const LABEL_HELP_EVENT='open-label-help';
// 見方の本体は設定ダイアログの1か所だけ。各画面は小さな「?」で開く（app.js が LABEL_HELP_EVENT を受ける）。
export function LabelHelpLink(){return html`<button type="button" class="label-help-link" aria-label="選手のアイコンと調子の見方（設定を開く）" title="選手のアイコンと調子の見方" onClick=${e=>{e.stopPropagation();window.dispatchEvent(new CustomEvent(LABEL_HELP_EVENT));}}>?</button>`;}
export function PlayerLabelLegend(){return html`<section class="player-label-legend" id="player-label-help" aria-label="選手のアイコンと調子の見方"><h3>選手のアイコンと調子の見方</h3><p>矢印は調子の5段階で、能力が80〜120%で試合に出ます。当時の記録がある週報では学年と調子を発行時の値で表示します。選手評と特性は現在の情報です。</p><p class="player-label-abbr">ピッチ上の略称: 先頭の「攻」「守」は攻撃的・守備的、続く「スピ・パワ・スタ・テク・頭脳」は得意な系統（スピード・パワー・スタミナ・テクニック・頭脳）、「バ」はバランス型、末尾は本職ポジションです。例: 攻スピLW＝攻撃的なスピード系のLW。</p><ul>${TRAITS.map(t=>html`<li><span role="img" aria-label=${t.name}>${ICONS[t.id]}</span> ${t.kind==='weapon'?'武器':'特性'}：${t.name} — ${traitDescription(t)}</li>`)}</ul></section>`;}

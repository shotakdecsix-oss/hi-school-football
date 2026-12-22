import {createContext,html,useContext,useRef} from './vendor/preact-htm.js';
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
// B90: 試合の動きにまだ効かない新スキル（v61 で全部効くようになった。今後足すときはここへ）
const NO_EFFECT=new Set([]);
export function traitDescription(t) {
  if(!isNewTrait(t.id)||(t.id!=='captain'&&!NO_EFFECT.has(t.id)))return t.desc;
  if(t.id==='captain')return '統率と協調性を表す記録用のスキル。試合中の能力効果・エクストリームの組はありません。';
  return `${t.desc}。試合中の能力効果はありません。`;
}
// ピッチ上の小さなカード用の略称。例: 裏抜け系 FW → 裏抜けFW。特別タイプはそのまま（ファンタジスタだけ短くする）。
const TYPE_ABBR={'ポスト系':'ポスト','裏抜け系':'裏抜け','点取り屋系':'点取り','ドリブラー系':'ドリブ','司令塔系':'司令塔','チャンスメーカー系':'チャンス','突破系':'突破','シャドー系':'シャドー',
  '潰し屋系':'潰し屋','アンカー系':'アンカー','ダイナモ系':'ダイナモ','展開系':'展開','攻撃参加系':'攻参加','守備専念系':'守専念','壁系':'壁','カバーリング系':'カバー','ビルドアップ系':'ビルド',
  'シュートストッパー系':'ストッパ','飛び出し系':'飛出し','足元系':'足元','ファンタジスタ':'ファンタ'};
export function playerTypeShort(player, reference) {
  const p=player?.play;if(!p?.ab||!p?.pos)return '';
  const [kind,pos]=playerType(player, reference).split(' ');
  return `${TYPE_ABBR[kind]||kind}${pos||''}`;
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
  return html`<span class=${`player-label${short?' player-label-short':''}`}><span class="player-label-name">${number&&p?.no!=null?`${p.no} `:''}${display}${grade&&schoolGrade?html` <small class="player-label-grade">${schoolGrade}年</small>`:''}</span>${type?html`<span class="player-label-type">${type}</span>`:null}<span class="player-label-marks">${traits.map(t=>html`<span class="player-label-icon" role="img" aria-label=${`${t.kind==='weapon'?'武器':'スキル'} ${t.name}`} title=${`${t.name}：${traitDescription(t)}`}>${ICONS[t.id]||'◆'}</span>`)}${!noForm&&arrow?html`<span class="player-label-form" title=${`調子による試合能力の倍率 ${percent}%`} aria-label=${`調子 ${percent}%`}>${arrow}<small>${percent}%</small></span>`:null}</span></span>`;
}
export function LabelHelpLink({note}={}){
  const dialog=useRef(null);
  return html`<span class="label-help-wrap"><button type="button" class="label-help-link" aria-label="選手のアイコンと調子の見方" title="選手のアイコンと調子の見方" onClick=${e=>{e.stopPropagation();dialog.current.showModal();}}>?</button>
    <dialog ref=${dialog} aria-label="選手の見方"><div class="dialog-heading"><h2>選手の見方</h2><button onClick=${()=>dialog.current.close()}>閉じる</button></div>${note?html`<p>${note}</p>`:null}<${PlayerLabelLegend}/></dialog></span>`;
}
export function PlayerLabelLegend(){return html`<section class="player-label-legend" aria-label="選手のアイコンと調子の見方"><h3>選手のアイコンと調子の見方</h3><p>矢印は調子の5段階で、能力が80〜120%で試合に出ます。当時の記録がある週報では学年と調子を発行時の値で表示します。選手評とスキルは現在の情報です。</p><p class="player-label-abbr">呼び名は能力とスキルから決まる持ち味の系統（例: 裏抜け系）です。まれに特別タイプ（クラッキ・守護神・怪物・ファンタジスタ・闘将）になると、系統より優先して表示します。ピッチ上は「系」を省いた略称に本職ポジションを付けます（例: 裏抜けFW。ストッパ＝シュートストッパー系、ファンタ＝ファンタジスタ）。</p><ul>${TRAITS.map(t=>html`<li><span role="img" aria-label=${t.name}>${ICONS[t.id]}</span> ${t.kind==='weapon'?'武器':'スキル'}：${t.name} — ${traitDescription(t)}</li>`)}</ul></section>`;}

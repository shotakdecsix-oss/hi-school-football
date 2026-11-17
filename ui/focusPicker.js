import {html,useState} from './vendor/preact-htm.js';
import {focusOptions,adaptiveFocus,setPlayerFocus,setTeamFocus} from '../sim/trainingFocus.js';
import {FIELD_AXES,GK_AXES} from '../sim/playerPresentation.js';
import {ABILITY_LABELS} from './abilityLabels.js';

const categories=player=>player?focusOptions(player):[
  ...FIELD_AXES.map(([label],i)=>({id:'field:'+i,label:label==='攻撃'?'攻撃全般':label})),
  ...GK_AXES.map(([label],i)=>({id:'gk:'+i,label:'GK・'+label}))
];
function FocusOptions({player}) {
  const options=categories(player),current=player?.play.focus;
  if(current?.match(/^(field|gk):/)&&!options.some(o=>o.id===current)){
    const [type,i]=current.split(':');
    options.push({id:current,label:(type==='gk'?GK_AXES:FIELD_AXES)[i][0]});
  }
  return html`<option value="">設定なし</option>
    ${Object.entries(adaptiveFocus).map(([id,label])=>html`<option value=${id}>${label}</option>`)}
    <optgroup label="能力カテゴリ">${options.map(o=>html`<option value=${o.id}>${o.label}</option>`)}</optgroup>
    <optgroup label="個別能力">${Object.entries(ABILITY_LABELS).map(([key,label])=>html`<option value=${'ability:'+key}>${label}</option>`)}</optgroup>`;
}
export function FocusPicker({player,busy,onChange}) {
  return html`<section class="individual-rest-settings"><label>個人の重点テーマ <select aria-label="個人の重点テーマ" value=${player.play.focus||''} disabled=${busy} onChange=${e=>{
    const value=e.currentTarget.value||null;
    onChange(s=>setPlayerFocus(s,player.id,value));
  }}><${FocusOptions} player=${player}/></select></label><small>通常練習に参加すると、選んだ能力が伸びやすくなります。</small></section>`;
}
export function TeamFocusPicker({busy,onChange}) {
  const [theme,setTheme]=useState(null);
  const [confirmed,setConfirmed]=useState(false);
  return html`<section class="individual-rest-settings"><label>全選手の重点テーマ <select value=${theme??'?'} disabled=${busy} onChange=${e=>{setTheme(e.currentTarget.value);setConfirmed(false);}}>
    <option value="?" disabled>テーマを選択</option><${FocusOptions}/>
  </select></label><button disabled=${busy||theme===null} onClick=${async()=>{if(await onChange(s=>setTeamFocus(s,theme||null)))setConfirmed(true);}}>全員に適用</button><small>${confirmed?'現役選手全員に適用しました。':'現役選手全員の個別設定を更新します。'}</small></section>`;
}

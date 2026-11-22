import {html} from './vendor/preact-htm.js';
import {slotPositions} from '../sim/friendly.js';
import {AB} from '../engine/abil.js';

export function SetPieces({state,setup,onChange,busy}) {
  const sp=setup.setp||{},positions=slotPositions(setup.formation);
  const set=(key,value)=>onChange({...setup,setp:{...sp,[key]:value}});
  const styles=[['auto','自動'],['short','ショート'],['cross','クロス'],['shoot','直接狙う']];
  return html`<section class="match-plans"><h3>セットプレー</h3><p>キッカーは背番号ではなく持ち場に指定します。交代した選手が引き継ぎ、退場時は自動で選びます。</p>
    <div class="setpiece-grid">${[['ck','コーナー'],['fk','フリーキック'],['pk','PK']].map(([key,label])=>html`<fieldset><legend>${label}</legend><label>キッカー<select aria-label=${label+'のキッカー'} disabled=${busy} value=${sp[key]??0} onChange=${e=>set(key,+e.currentTarget.value)}><option value="0">自動</option>${positions.slice(1).map((pos,i)=>{const p=state.persons[setup.selection[i+1]];return html`<option value=${i+1}>持ち場${i+1} · ${pos} · ${p?`${p.play.no} ${p.name.join(' ')}（${key==='pk'?'シュート':'セットプレー'} ${(p.play.ab[AB[key==='pk'?'SHT':'SET']]/10).toFixed(1)}）`:'空き枠'}</option>`;})}</select></label>${key==='pk'?html`<small>試合中のPKの指定。PK戦の順番はエンジンが自動で決めます。</small>`:html`<label>やり方<select aria-label=${label+'のやり方'} disabled=${busy} value=${sp[key+'Style']??'auto'} onChange=${e=>set(key+'Style',e.currentTarget.value)}>${styles.filter(([s])=>key==='fk'||s!=='shoot').map(([s,n])=>html`<option value=${s}>${n}</option>`)}</select></label>`}</fieldset>`)}</div><p class="muted">ショートは地面のパス、クロスは浮き球。「直接狙う」でも撃てない位置では他の手を選びます。</p><button disabled=${busy} onClick=${()=>onChange({...setup,setp:undefined})}>セットプレーを全て自動に</button></section>`;
}

import {playerLabelText,usePlayerTypeReference} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {slotPositions} from '../sim/friendly.js';
import {AB} from '../engine/abil.js';

export function SetPieces({state,setup,onChange,busy}) {
  const typeReference = usePlayerTypeReference();
  const sp=setup.setp||{},starters=setup.selection.slice(1,11).filter(Boolean);
  const set=(key,value)=>onChange({...setup,setp:{...sp,[key]:value}});
  const styles=[['auto','自動'],['short','ショート'],['cross','クロス'],['shoot','直接狙う']];
  const stat=(key,p)=>(p.play.ab[AB[key==='pk'?'SHT':'SET']]/10).toFixed(1);
  const setPri=(key,rank,id)=>{
    const cur=[...(sp[key+'Pri']||[])];
    cur[rank]=id||undefined;
    const next=cur.filter((x,i)=>x&&cur.indexOf(x)===i);
    onChange({...setup,setp:{...sp,[key]:undefined,[key+'Pri']:next.length?next:undefined}});
  };
  return html`<section class="match-plans"><h3>セットプレー</h3><p>キッカーは選手に優先順で設定します。優先順位が高い順に、先発にいる最初の選手が蹴ります。誰もいなければ自動です。</p>
    <div class="setpiece-grid">${[['ck','コーナー'],['fk','フリーキック'],['pk','PK']].map(([key,label])=>{const pri=sp[key+'Pri']||[];return html`<fieldset><legend>${label}</legend>${[0,1,2].map(r=>html`<label>${r+1}番手<select aria-label=${`${label}の${r+1}番手`} disabled=${busy||(r>0&&!pri[r-1])} value=${pri[r]||''} onChange=${e=>setPri(key,r,e.currentTarget.value)}><option value="">${r===0?'自動':'なし'}</option>${starters.map(id=>{const p=state.persons[id];return html`<option value=${id} disabled=${pri.includes(id)&&pri[r]!==id}>${p.play.no} ${playerLabelText(p, typeReference)}（${key==='pk'?'シュート':'セットプレー'} ${stat(key,p)}）</option>`;})}</select></label>`)}${key==='pk'?html`<small>試合中のPKの指定。PK戦の順番はエンジンが自動で決めます。</small>`:html`<label>やり方<select aria-label=${label+'のやり方'} disabled=${busy} value=${sp[key+'Style']??'auto'} onChange=${e=>set(key+'Style',e.currentTarget.value)}>${styles.filter(([s])=>key==='fk'||s!=='shoot').map(([s,n])=>html`<option value=${s}>${n}</option>`)}</select></label>`}</fieldset>`;})}</div><p class="muted">ショートは地面のパス、クロスは浮き球。「直接狙う」でも撃てない位置では他の手を選びます。</p><button disabled=${busy} onClick=${()=>onChange({...setup,setp:undefined})}>セットプレーを全て自動に</button></section>`;
}

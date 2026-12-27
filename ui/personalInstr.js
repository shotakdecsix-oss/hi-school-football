import {PlayerLabel,traitDescription} from './playerLabel.js';
import {NEGATIVE_TRAITS} from '../sim/traits.js';
import {html,useState} from './vendor/preact-htm.js';
import {TRAITS} from '../data/traits.js';
import {Portrait} from './portrait.js';
import {slotPositions,playerTraits,normInstr} from '../sim/friendly.js';
import {ownPlayers,isActivePlayer} from '../sim/players.js';
import {Radar} from './players.js';

const KINDS={act:'行動',weapon:'武器',mind:'気質'};
export const traitName=id=>TRAITS.find(t=>t.id===id)?.name??id;
// 選手のスキルの表示（0個なら「なし」）
export function TraitChips({player}) {
  const ids=playerTraits(player);
  return ids.length?html`<span class="trait-chips">${ids.map(id=>{const t=TRAITS.find(x=>x.id===id);return html`<small class=${`trait-chip trait-${t.kind}${NEGATIVE_TRAITS.includes(id)?' trait-negative':''}`} title=${traitDescription(t)}>${NEGATIVE_TRAITS.includes(id)?'短所':KINDS[t.kind]}｜${t.name}</small>`;})}</span>`:html`<small>スキル なし</small>`;
}
const SCALES={
  stay:['後ろに残る','前に残る'],shoot:['つなぐ','撃つ'],free:['位置を守る','自由に動く']
};
const NAMES={stay:'上がり',shoot:'シュート',free:'動き'};
// 個人指示（基本設定、または当日だけ）。選手個人に付く（スタメンから外れても残る）。setup.instr = {選手id: {stay, shoot, free, mark}}
export function PersonalInstructions({state,setup,onChange,disabled,base,roster}) {
  const positions=slotPositions(setup.formation,setup.shape),starters=setup.selection.slice(0,11).filter(Boolean),subs=setup.selection.slice(11).filter(Boolean);
  const others=(roster ?? ownPlayers(state).filter(isActivePlayer)).filter(p=>!setup.selection.includes(p.id)).sort((a,b)=>b.grade-a.grade||a.play.no-b.play.no).map(p=>p.id);
  const set=(id,patch)=>{
    const next={...(setup.instr||{})},v=normInstr({...next[id],...patch});
    if(v)next[id]=v;else delete next[id];
    const {instr,...rest}=setup;onChange(Object.keys(next).length?{...rest,instr:next}:rest);
  };
  const card=(id,label,gk)=>{const p=state.persons[id];if(!p)return null;const cur=setup.instr?.[id]||{};
    const ids=playerTraits(p);
    return html`<article class="personal-card"><header><${Portrait} player=${p} size=${28}/><b><${PlayerLabel,traitDescription} player=${p} number=${true} grade=${true}/></b><small>${label}</small></header>
      <div class="personal-body"><div class="personal-radar"><${Radar} player=${p} compact=${true}/></div><div class="personal-side"><${TraitChips} player=${p}/>${ids.map(id=>{const t=TRAITS.find(x=>x.id===id);return html`<small class="trait-desc">${t.name}：${traitDescription(t)}</small>`;})}
      <div class="instruction-grid">${['stay','shoot','free'].map(k=>html`<label><span>${NAMES[k]}</span><select aria-label=${`${p.name[0]} ${NAMES[k]}`} disabled=${disabled} value=${cur[k]||0} onChange=${e=>set(id,{[k]:+e.currentTarget.value})}>${[-1,-.5,0,.5,1].map(v=>html`<option value=${v}>${v===0?'標準':`${SCALES[k][v<0?0:1]}${Math.abs(v)===.5?'・少し':''}`}</option>`)}</select></label>`)}
        <label><span>マーク</span><select aria-label=${`${p.name[0]} マーク`} disabled=${disabled||gk} value=${cur.mark||0} onChange=${e=>set(id,{mark:+e.currentTarget.value})}><option value=${0}>指定なし</option>${Array.from({length:10},(_,n)=>html`<option value=${n+1}>相手${n+1}番（${positions[n+1]}）</option>`)}</select></label></div></div></div></article>`;};
  // 先に選手を選ぶ（スタメン・控え・メンバー外のグループ → 選手）。最後の選手へも2タップで着く。
  const groups=[['スタメン',starters.map(id=>[id,positions[setup.selection.indexOf(id)],setup.selection.indexOf(id)===0])],['控え',subs.map(id=>[id,'控え',false])],['メンバー外',others.map(id=>[id,'メンバー外',false])]].filter(g=>g[1].length);
  const [group,setGroup]=useState(groups[0]?.[0]),[picked,setPicked]=useState(null);
  const cur=groups.find(g=>g[0]===group)||groups[0],sel=cur&&(cur[1].find(x=>x[0]===picked)||cur[1][0]);
  const marked=id=>!!setup.instr?.[id];
  return html`<section class="personal-instr"><small>${base?'選手個人に付く指示です。基本設定に保存され、スタメンから外れても残ります。試合準備ではここから始まります（その試合だけの変更もできます）。':'この試合だけの指示です（基本設定は変わりません）。'}マークは相手の持ち場番号（1〜10）で選びます。指示は出場したときだけ効きます。</small>
    <div class="personal-groups" role="tablist">${groups.map(g=>html`<button role="tab" aria-pressed=${g[0]===cur[0]} onClick=${()=>{setGroup(g[0]);setPicked(null);}}>${g[0]} ${g[1].length}</button>`)}</div>
    <div class="personal-picker" role="listbox" aria-label="対象の選手">${cur[1].map(([id,label])=>{const p=state.persons[id];return p?html`<button role="option" aria-selected=${sel&&sel[0]===id} class=${marked(id)?'has-instr':''} onClick=${()=>setPicked(id)}><small>${p.play.no}</small> ${p.name[0]}${marked(id)?html`<i aria-label="指示あり"> ●</i>`:null}</button>`:null;})}</div>
    ${sel?card(sel[0],sel[1],sel[2]):null}
  </section>`;
}

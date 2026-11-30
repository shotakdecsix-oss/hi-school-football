import {html,useState} from './vendor/preact-htm.js';
import {PlayerLabel} from './playerLabel.js';
import {coachAction} from '../sim/clubActivities.js';
import {injured} from '../sim/injuries.js';
import {POSITIONS,primaryPosition} from '../sim/players.js';
import {POSITION_TICKS_PER_LEVEL,individualRestPlayers,menuForDay,sessions} from '../sim/training.js';
import {CONVERSION_GOAL,CONVERSION_SESSIONS,CONVERSION_UNIT,isConversionPosition,conversionOutlook,
  conversionPlayer,conversionPreference,conversionRetirementRisk,conversionSessionsUsed,conversionStartReason,stopConversion} from '../sim/conversion.js';

export const conversionPositionLabel=pos=>({LB:'左SB',RB:'右SB',LW:'左WG',RW:'右WG'})[pos]||pos;
const distanceLabel={near:'近い',medium:'中間',far:'遠い'};

function pausedReason(state,player,used) {
  const day=state.clock.day,entry=menuForDay(state,day);
  if(injured(player,day))return '離脱中。復帰後の練習から再開します。';
  if(used===CONVERSION_SESSIONS)return '今週の指導コマを使い切りました。';
  if(entry.menu==='match')return '試合日は出場経験のみ加算されます。';
  if(entry.camp)return '合宿のコマは対象外です。';
  if(sessions(entry).every(p=>p.menu==='rest')||individualRestPlayers(state,entry,day).some(p=>p.id===player.id))
    return '今日は休養です。';
  return '';
}

export function ConversionPanel({state,player,busy,onChange,onConfirm}) {
  const [choice,setChoice]=useState('');
  const day=state.clock.day,main=primaryPosition(player),conversion=player.play.conversion;
  if(main==='GK')return null;
  const positions=POSITIONS.filter(pos=>isConversionPosition(pos)&&pos!==main&&Number.isInteger(player.play.pos[pos]));
  const available=positions.filter(pos=>player.play.pos[pos]<CONVERSION_GOAL);
  const pos=available.includes(choice)?choice:available.slice().sort((a,b)=>player.play.pos[b]-player.play.pos[a])[0];
  const active=conversionPlayer(state);
  const content=()=>{
    if(conversion){
      const {position,progress}=conversion;
      const {aptitude,weeks}=conversionOutlook(player,position),used=conversionSessionsUsed(player,day);
      const ticks=player.play.positionExperience?.[position]??0;
      const pause=pausedReason(state,player,used);
      return html`<p><strong>${conversionPositionLabel(position)} ${aptitude}/20 → 目標${CONVERSION_GOAL}</strong></p>
        <p>今週の練習 ${used}/${CONVERSION_SESSIONS}コマ · 練習の端数 ${Math.floor(progress*100/CONVERSION_UNIT)}% · 実出場 あと${Math.ceil((POSITION_TICKS_PER_LEVEL-ticks)/1200)}分で+1</p>
        <p>目安 あと${weeks}週（週4コマ、実出場の追加なし）</p>
        ${pause?html`<p>${pause}</p>`:null}
        ${conversionRetirementRisk(state,player,weeks)?html`<p>引退までに習得が間に合わない可能性があります。</p>`:null}
        <button disabled=${busy} onClick=${async()=>{
          if(await onConfirm('指導を中止しますか？ 上がった適性と実出場経験は残ります。'))
            await onChange(s=>stopConversion(s,player.id));
        }}>指導をやめる</button>`;
    }
    if(!pos)return html`<p>候補の位置はすべて起用可能です。</p>`;
    const {aptitude,distance,weeks}=conversionOutlook(player,pos);
    const preference=conversionPreference(player,pos),reason=conversionStartReason(state,player,pos);
    return html`<label>指導する位置 <select value=${pos} onChange=${e=>setChoice(e.currentTarget.value)}>
      ${positions.map(p=>{
        const n=player.play.pos[p],ready=n>=CONVERSION_GOAL;
        const wb=(main==='LB'&&p==='LW')||(main==='RB'&&p==='RW');
        return html`<option key=${p} value=${p} disabled=${ready}>${conversionPositionLabel(p)} ${n}/20${ready?' · 起用可能':wb?' · WBでも起用を検討':''}</option>`;
      })}
      </select></label>
      <p>適性 ${aptitude} → ${CONVERSION_GOAL} · ${distanceLabel[distance]}位置 · 約${weeks}週（週4コマ、実出場の追加なし）</p>
      ${conversionRetirementRisk(state,player,weeks)?html`<p>引退までに習得が間に合わない可能性があります。</p>`:null}
      <p><strong>${preference.label}</strong> 「${preference.said}」</p>
      <p>開始に今日の行動1枠。対象コマの能力練習の25%を振り替えます。</p>
      ${reason?html`<p>${reason}${active&&active.id!==player.id?html`（<${PlayerLabel} player=${active}/>）`:null}</p>`:null}
      <button disabled=${busy||!!reason} onClick=${()=>onChange(s=>coachAction(s,'conversion',player.id,pos))}>コンバート指導を始める</button>`;
  };
  return html`<section class="conversion-panel" aria-label="コンバート個人指導">
    <h3>${conversion?'コンバート指導中':'コンバート個人指導'}</h3>
    ${content()}
  </section>`;
}

export function ConversionReport({state,report}) {
  const {positionChanges,playerSnapshots}=report.params;
  return html`<section class="report-highlight conversion-report"><h3>コンバート指導</h3>
    ${positionChanges.map(({id,position,from,to,source,said})=>html`<p>
      <strong><${PlayerLabel} player=${state.persons[id]} grade=${true} snapshot=${playerSnapshots?.[id]}/></strong>
      ${' '}${conversionPositionLabel(position)} ${source==='start'?`（適性${from}）の指導を開始`:
        `${from}→${to}（練習分+${source==='training'?to-from:0}、出場分+${source==='match'?to-from:0}）`}
      ${said&&source!=='start'?' · 兼任できるようになりました。':''}
      ${said?html`<br/>「${said}」`:null}
    </p>`)}
  </section>`;
}

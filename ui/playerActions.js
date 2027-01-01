import {html,useState} from './vendor/preact-htm.js';
import {AB} from '../engine/abil.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {ACTIONS,coachAction} from '../sim/clubActivities.js';
import {actionUsed} from '../sim/recruiting.js';
import {moodActionReason,instructionReason} from '../sim/playerMood.js';
import {injured} from '../sim/injuries.js';
import {primaryPosition} from '../sim/players.js';
import {isBirthday} from '../sim/birthdays.js';

export function PlayerActions({player,state,busy,onChange,onConversion}) {
  const [chosen,setChosen]=useState(null),[notice,setNotice]=useState('');
  const day=state.clock.day,used=actionUsed(state);
  const abilities=Object.keys(AB).sort((a,b)=>player.play.ab[AB[b]]-player.play.ab[AB[a]]||AB[a]-AB[b]);
  const ability=chosen??AB[abilities[0]],instruction=instructionReason(player,day);
  async function act(kind){
    let next;
    if(!await onChange(s=>{next=coachAction(s,kind,player.id,ability);return next;}))return;
    const last=next.persons[player.id].play.interactions.at(-1);
    setNotice(last.reversal?'不満が和らぎ、モチベーションが一気に高まりました。':kind==='instruction'?'7日間の個別指導を始めました。':ACTIONS[kind]+'を実行しました。');
  }
  return html`<div class="player-actions">
    <div class="mood-actions">
      ${[['meeting','意欲↑ 調子↑'],['listen','不満↓'],['challenge',onConversion?'練習↑（7日）':'7日間の練習効果。不満がある選手は意欲が一気に高まることも']].map(([kind,help])=>{
        const why=moodActionReason(player,kind,day);
        return html`<div><button aria-label=${`${ACTIONS[kind]}（行動を1回使う）`} disabled=${busy||used||!!why} onClick=${()=>act(kind)}>${ACTIONS[kind]} ●</button><small>${why||help}</small></div>`;
      })}
    </div>
    ${isBirthday(player,day)?html`<button aria-label="誕生日を祝う（行動を1回使う）" disabled=${busy||used} onClick=${()=>act('birthday')}>誕生日を祝う ●</button>`:null}
    <div class="instruction-actions"><label>指導する能力 <select value=${ability} onChange=${e=>setChosen(+e.currentTarget.value)}>
      ${abilities.map(key=>html`<option value=${AB[key]}>${ABILITY_LABELS[key]} · ${(player.play.ab[AB[key]]/10).toFixed(1)}</option>`)}
    </select></label><button aria-label="個別指導（行動を1回使う）" disabled=${busy||used||!!instruction||injured(player,day)} onClick=${()=>act('instruction')}>個別指導 ●</button></div>
    <small>${instruction||'伸び↑（7日）'}</small>
    ${onConversion&&primaryPosition(player)!=='GK'?html`<div class="instruction-actions"><button onClick=${onConversion}>コンバート指導 ›</button></div>`:null}
    ${notice?html`<p role="status">${notice}</p>`:null}
  </div>`;
}

import {html,useState} from './vendor/preact-htm.js';
import {ACTIONS,campReason,coachAction,isCampDay} from '../sim/clubActivities.js';
import {actionUsed,recruitingOpen} from '../sim/recruiting.js';
import {ownPlayers,isActivePlayer,primaryPosition} from '../sim/players.js';
import {squadRatings,starsLabel} from '../sim/playerPresentation.js';
import {isBirthday,birthdayLabel} from '../sim/birthdays.js';
import {injured} from '../sim/injuries.js';
import {dateLabel} from '../sim/clock.js';
import {AB} from '../engine/abil.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {playerMood,moodActionReason} from '../sim/playerMood.js';
import {MoodReadout,fatigueLabel,dissatisfactionLabel} from './playerMood.js';
import {Portrait} from './portrait.js';

export function ActionsScreen({state,busy,onChange,onRecruit,initialPlayerId}) {
  const [selected,setSelected]=useState(initialPlayerId||''),[ability,setAbility]=useState(0),[notice,setNotice]=useState('');
  const day=state.clock.day;
  const roster=ownPlayers(state).filter(isActivePlayer);
  const ratings=squadRatings(roster);
  const concerns=p=>playerMood(p,day).dissatisfied;
  roster.sort((a,b)=>Number(isBirthday(b,day))-Number(isBirthday(a,day))||concerns(b)-concerns(a)||a.play.no-b.play.no);
  const player=roster.find(p=>p.id===selected)||roster[0];
  const used=actionUsed(state),reason=campReason(state),camp=state.club.training.camp;
  async function act(kind) {
    const id=player?.id;
    if(!await onChange(s=>coachAction(s,kind,id,ability)))return;
    if(id)setSelected(id);
    const result={meeting:'励ましました。',listen:'不満を聞きました。',challenge:'奮起を促しました。',
      birthday:'誕生日を祝いました。',instruction:'個別指導を行いました。',camp:'夏合宿を手配しました。'};
    setNotice(result[kind]);
  }
  return html`<main class="coach-screen"><header class="screen-tabs"><h2>行動</h2><span>今日の行動 ${used?'使用済み':'残り1回'}</span></header>
    <div class="screen-body action-panel"><section><h3>選手と話す・教える</h3>
      <label>選手 <select value=${player?.id||''} onChange=${e=>{setSelected(e.currentTarget.value);setNotice('');}}>
        ${roster.map(p=>html`<option value=${p.id}>${p.name.join(' ')} · ${p.grade}年 ${primaryPosition(p)} · ${starsLabel(ratings[p.id].stars)}${isBirthday(p,day)?' · 誕生日':concerns(p)?' · '+dissatisfactionLabel(concerns(p)):''}</option>`)}
      </select></label>
      ${player?html`<div class="action-conversation"><${Portrait} player=${player} size=${68}/><div>
        <strong>${player.name.join(' ')} · ${starsLabel(ratings[player.id].stars)}</strong>
        <p>${player.grade}年 · ${primaryPosition(player)} · ${injured(player,day)?'離脱中':fatigueLabel(player.play.cond.fatigue)}</p>
        <small>生年月日 ${birthdayLabel(player.born)}</small>
        <p class="player-voice">${isBirthday(player,day)?'今日は僕の誕生日です。':
          playerMood(player,day).concerns[0]?.key==='playingTime'?'もう少し試合に出たいです。':
          playerMood(player,day).concerns[0]?.key==='workload'?'少し疲れがたまっています。':'今日も練習を頑張ります。'}</p>
      </div></div><${MoodReadout} player=${player} day=${day}/>`:null}
      <div class="mood-actions">
        ${[['meeting','意欲と調子を上げる'],['listen','一番大きな不満を和らげる'],['challenge','7日間、練習の効果を高める']].map(([kind,help])=>{
          const why=moodActionReason(player,kind,day);
          return html`<div><button disabled=${busy||used||!!why} onClick=${()=>act(kind)}>${ACTIONS[kind]}</button><small>${why||help}</small></div>`;
        })}
      </div>
      ${player&&isBirthday(player,day)?html`<button disabled=${busy||used} onClick=${()=>act('birthday')}>誕生日を祝う</button>`:null}
      <label>指導する能力 <select value=${ability} onChange=${e=>setAbility(+e.currentTarget.value)}>
        ${Object.keys(AB).map(key=>html`<option value=${AB[key]}>${ABILITY_LABELS[key]}</option>`)}
      </select></label>
      <button disabled=${busy||used||!player||injured(player,state.clock.day)} onClick=${()=>act('instruction')}>個別指導</button>
      <p>選んだ能力の練習ポイントを加えます。</p>
    </section><section><h3>夏合宿</h3>
      <p>3日間の集中練習。全日参加した選手に成長の飛躍の機会があります。</p>
      <button disabled=${busy||used||!!reason} onClick=${()=>act('camp')}>夏合宿を始める</button>
      <p>${isCampDay(state,state.clock.day)?`${dateLabel(camp.start)}から合宿中`:reason}</p>
    </section><section><h3>視察・勧誘</h3>
      <button disabled=${!recruitingOpen(state)} onClick=${onRecruit}>視察・勧誘へ</button>
      <p>10月から翌年3月。視察や声かけも今日の行動を1回使います。</p>
    </section><p role="status">${notice}</p></div></main>`;
}

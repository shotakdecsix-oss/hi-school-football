import {ScreenHelp} from './coachHelp.js';
import {LineIcon} from './lineIcon.js';
import {PlayerLabel,playerLabelText,usePlayerTypeReference} from './playerLabel.js';
import {html,useState,useRef,useEffect} from './vendor/preact-htm.js';
import {campReason,coachAction,isCampDay,playerVoice,campName,campWindow} from '../sim/clubActivities.js';
import {actionUsed,recruitingOpen,discoverRecruit,RECRUIT_LIMIT} from '../sim/recruiting.js';
import {ownPlayers,isActivePlayer,primaryPosition} from '../sim/players.js';
import {squadRatings,starsLabel} from '../sim/playerPresentation.js';
import {isBirthday} from '../sim/birthdays.js';
import {injured} from '../sim/injuries.js';
import {dateLabel,calendar,dayFromDate} from '../sim/clock.js';
import {PlayerActions} from './playerActions.js';
import {playerMood,fmgrBoostOf,teamMoodBoostOf} from '../sim/playerMood.js';
import {MoodReadout,fatigueLabel,dissatisfactionLabel} from './playerMood.js';
import {InteractionHistory} from './interactionHistory.js';
import {Portrait} from './portrait.js';
import {CampCallout} from './campCallout.js';
import {nextOwnMatch,opponentId} from '../sim/competitions.js';
import {schoolDisplayName} from '../sim/coach.js';
import {opponentScoutReport,scoutOpponent} from '../sim/opponentScouting.js';
import {freeOpponentScout} from '../sim/managerPerks.js';
import {OpponentInfo} from './opponentInfo.js';
import { TabRow } from './bars.js';

let campPeriodYear=null,campPeriodText='';
function campPeriods(day) {
  const year=calendar(day).season,ranges={};
  if(year===campPeriodYear)return campPeriodText;
  for(let d=dayFromDate(year,4,1),end=dayFromDate(year+1,4,1);d<end;d++){
    const period=campWindow(d);
    if(period){if(!ranges[period])ranges[period]=[d,d];else ranges[period][1]=d;}
  }
  const short=d=>{const c=calendar(d);return `${c.month}/${c.date}`;};
  campPeriodYear=year;
  return campPeriodText=[['summer','夏'],['spring','春']].filter(([key])=>ranges[key]).map(([key,name])=>`${name} ${short(ranges[key][0])}〜${short(ranges[key][1])}`).join('・');
}
function shortDate(day) {
  const d=calendar(day);
  return `${d.month}/${d.date}（${'日月火水木金土'[d.weekday]}）`;
}
export function ActionsScreen({state,busy,onChange,onRecruit,initialPlayerId,initialSearch=false}) {
  const searchRef=useRef(null);
  useEffect(()=>{if(initialSearch)searchRef.current?.scrollIntoView({block:'start'});},[initialSearch]);
  const typeReference = usePlayerTypeReference();
  const [selected,setSelected]=useState(initialPlayerId||''),[notice,setNotice]=useState('');
  const day=state.clock.day;
  const roster=ownPlayers(state).filter(isActivePlayer);
  const ratings=squadRatings(roster);
  const concerns=p=>playerMood(p,day).dissatisfied;
  roster.sort((a,b)=>Number(isBirthday(b,day))-Number(isBirthday(a,day))||concerns(b)-concerns(a)||a.play.no-b.play.no);
  const player=roster.find(p=>p.id===selected)||roster[0];
  const used=actionUsed(state),reason=campReason(state),camp=state.club.training.camp;
  const fixture=nextOwnMatch(state),report=opponentScoutReport(state,fixture);
  async function search(){
    let next;
    if(await onChange(s=>{next=discoverRecruit(s);return next;})){
      const found=next.persons[next.recruit.lastSearch.id];
      setNotice(found?`候補に${found.name.join(' ')}を追加しました。`:'今日は新しい候補が見つかりませんでした。');
    }
  }
  return html`<main class="coach-screen action-screen soft-ui"><${TabRow}><h2>行動</h2><${ScreenHelp} topic="行動"/><span aria-label=${`今日の行動 ${used?'使用済み':'残り1回'}`}>残り ${used?'○':'●'}</span></${TabRow}>
    <div class="screen-body action-panel"><${CampCallout} state=${state} busy=${busy} onChange=${onChange} onNotice=${setNotice}/><section class="scout-action"><h3><${LineIcon} name="target"/> 偵察</h3>
      ${fixture?html`<p>${shortDate(fixture.day)} · ${schoolDisplayName(state,opponentId(state,fixture))}</p>
        ${report?html`<details><summary>偵察結果を見る</summary><${OpponentInfo} state=${state} fixture=${fixture}/></details>`:html`<button aria-label=${freeOpponentScout(state)?'偵察する（行動は使わない）':'偵察する（行動を1回使う）'} disabled=${busy||used&&!freeOpponentScout(state)} onClick=${()=>onChange(s=>scoutOpponent(s,fixture.id))}>偵察する${freeOpponentScout(state)?'':' ●'}</button>
        `}`:html`<p>相手はまだ未定</p>`}
    </section><section><h3>選手と話す</h3>
      <label>選手 <select value=${player?.id||''} onChange=${e=>{setSelected(e.currentTarget.value);setNotice('');}}>
        ${roster.map(p=>html`<option value=${p.id}>${playerLabelText(p, typeReference)} · ${p.grade}年 ${primaryPosition(p)} · ${starsLabel(ratings[p.id].stars)}${isBirthday(p,day)?' · 誕生日':concerns(p)?' · '+dissatisfactionLabel(concerns(p)):''}</option>`)}
      </select></label>
      ${player?html`<div class="action-conversation"><${Portrait} player=${player} size=${68}/><div>
        <strong><${PlayerLabel} player=${player} grade=${true}/> · ${starsLabel(ratings[player.id].stars)}</strong>
        <p>${primaryPosition(player)} · ${injured(player,day)?'離脱中':fatigueLabel(player.play.cond.fatigue)}</p>
        <p class="player-voice">${playerVoice(player,day)}</p>
      </div></div><${MoodReadout} player=${player} day=${day} boost=${teamMoodBoostOf(state)}/>`:null}
      ${player?html`<${PlayerActions} key=${player.id} player=${player} state=${state} busy=${busy} onChange=${onChange}/>`:null}
      ${player?html`<details><summary>やり取りの履歴</summary><${InteractionHistory} player=${player}/></details>`:null}
    </section>${day<dayFromDate(2026,7,20)?null:html`<section><h3><${LineIcon} name="camp"/> ${campWindow(state.clock.day)?campName(state.clock.day):'合宿'} <${ScreenHelp} topic="合宿" lines=${['合宿は各季1回、試合のない3日間を選びます。','3日間の集中練習。いつもより大きく伸び、全日参加した5〜6人には飛躍の機会があります。']}/></h3>
      <p>開始日 ${campPeriods(day)}</p>
      <button aria-label=${`${campWindow(state.clock.day)?campName(state.clock.day):'合宿'}を始める（行動を1回使う）`} disabled=${busy||used||!!reason} onClick=${async()=>{if(await onChange(s=>coachAction(s,'camp')))setNotice(`${campName(state.clock.day)}を手配しました。`);}}>${campWindow(state.clock.day)?campName(state.clock.day):'合宿'}を始める ●</button>
      <p>${isCampDay(state,state.clock.day)?`${dateLabel(camp.start)}から合宿中`:campWindow(day)?reason:null}</p>
    </section>`}${day<dayFromDate(2026,10,1)?null:html`<section ref=${searchRef}><h3><${LineIcon} name="player"/> 視察・勧誘</h3>
      <button disabled=${!recruitingOpen(state)} onClick=${onRecruit}>視察・勧誘へ</button>
      <button aria-label="候補を探す（行動を1回使う）" disabled=${busy||used||!recruitingOpen(state)||state.recruit.pool.length>=RECRUIT_LIMIT} onClick=${search}>候補を探す ●</button>
      <p>10/1〜1/31</p>
    </section>`}<p role="status">${notice}</p></div></main>`;
}

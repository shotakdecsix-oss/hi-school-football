import {html} from './vendor/preact-htm.js';
import {calendar,dateLabel} from '../sim/clock.js';
import {campReason,isCampDay,coachAction} from '../sim/clubActivities.js';
import {actionUsed} from '../sim/recruiting.js';

export function CampCallout({state,busy=false,onChange,onNavigate,onNotice}) {
  const day=state.clock.day,{month,date,season}=calendar(day),camp=state.club.training.camp;
  if(!((month===7&&date>=20)||month===8))return null;
  const active=isCampDay(state,day),booked=camp&&calendar(camp.start).season===season;
  if(booked&&!active)return null;
  const reason=campReason(state),used=actionUsed(state);
  return html`<aside class="camp-callout" aria-label="夏合宿の案内"><div><b>${active?'夏合宿中':'夏合宿を手配できる期間です'}</b><p>${active?`${dateLabel(camp.start)}から3日間の集中練習。`:reason||'7月20日〜8月31日の、試合のない3日間に実施できます。'}${used&&!active?' 今日の行動は使用済みです。':''}</p></div>
    ${!active?onChange?html`<button class="primary" disabled=${busy||used||!!reason} onClick=${async()=>{if(await onChange(s=>coachAction(s,'camp')))onNotice?.('夏合宿を手配しました。');}}>夏合宿を始める</button>`:html`<button onClick=${()=>onNavigate('行動')}>行動で手配する</button>`:null}
  </aside>`;
}

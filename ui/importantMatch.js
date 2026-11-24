import {roundLabel,opponentId,seasonCompetitions} from '../sim/competitions.js';
import {dayFromDate} from '../sim/clock.js';
import {WINTER_CUPS,isKnownProfile} from '../sim/seasonProfile.js';
import {schoolDisplayName} from '../sim/coach.js';

// 画面用の一時情報。保存や試合入力には含めない。
export function importantMatchCue(state, fixture) {
  const comp=state.comps[fixture?.comp];
  if (!fixture || fixture.res || fixture.day!==state.clock.day || comp?.kind!=='cup') return null;
  const left=comp.plan.days.length-fixture.round;
  if (left!==0 && left!==1) return null;
  let reward=left===0?'優勝':'決勝進出';
  // 全国大会は選手権優勝校が参加する。日程を過ぎた場合は生成されない。
  if (left===0 && comp.code==='championship' && state.meta.schemaVersion>=12 && isKnownProfile(comp.profile)) {
    const [month,day]=WINTER_CUPS.national.dates[0];
    if (state.clock.day<=dayFromDate(comp.season+1,month,day) &&
        !seasonCompetitions(state,comp.season).some(c=>c.code==='national')) reward='優勝・全国大会出場';
  }
  return {competition:comp.name,round:roundLabel(comp,fixture.round),opponent:schoolDisplayName(state,opponentId(state,fixture)),reward};
}

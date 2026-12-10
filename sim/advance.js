import { cloneState } from './cold.js';
import { calendar } from './clock.js';
import { dueMatch, isOwnMatch, resolveOtherMatches,processRetirement } from './competitions.js';
import { processTrainingDay } from './training.js';
import { processReports, seasonEnded } from './seasonReview.js';
import {ensureCandidates} from './recruiting.js';
import {recoverInjuries} from './injuries.js';
import {recordBirthdays} from './birthdays.js';
import {recordCampOpen} from './clubActivities.js';
import {recordYearEvents} from './yearEvents.js';
import {recordGrowthHistoryDaily} from './growthHistory.js';
import {financeMonth} from './finance.js';
import {equipmentMonth} from './equipment.js';
import {recordClubTalk} from './clubTalk.js';
import {recordClubArcs} from './arcClub.js';
import {introLine,talkNoticeOpen} from './talkView.js';
import {interruptMode} from './interrupts.js';

// B22-3: 部員の会話が届いた日は長押し進行を止める。表示できない会話（文面の値が欠ける）では止めない。
// B115: 大事な話だけ止める。ほかの会話・誕生日はホームに回し、止めない。
const stopsAdvance = (state, item) => {
  if (item.done) return false;
  const mode = interruptMode(item);
  if (mode === 'home') return false;
  return item.kind !== 'talk' || talkNoticeOpen(state, item) && !!introLine(state, item);
};

export function needsResponse(state) { return state.inbox.some(item => item.need && !item.done); }
export function nextEventDay(state) {
  const days = [...Object.values(state.matches).filter(m => m.res === null && isOwnMatch(state, m)).map(m => m.day),
    ...state.inbox.filter(i => stopsAdvance(state, i)).map(i => i.day)].filter(day => day > state.clock.day);
  return days.length ? Math.min(...days) : null;
}
export function eventsToday(state) {
  return state.inbox.some(i => stopsAdvance(state, i) && i.day === state.clock.day) ||
    Object.values(state.matches).some(m => m.res === null && isOwnMatch(state, m) && m.day === state.clock.day);
}
// 純粋な更新。将来の毎日・成長・月次処理はhooksを通して足す。
export function advanceDay(state, { force = false, hooks = {} } = {}) {
  if (seasonEnded(state)) return {state,advanced:false,stop:true,reason:'年度末です。振り返りから「卒業・入部して翌年度へ」を選んでください'};
  if (!force && needsResponse(state)) return { state, advanced: false, stop: true, reason: '要対応の通知があります' };
  if (!force && dueMatch(state)) return { state, advanced: false, stop: true, reason: '未消化の公式戦があります。「試合」から対戦してください' };
  const next = cloneState(state);
  next.clock.day++;
  const before = calendar(state.clock.day), after = calendar(next.clock.day);
  next.club.actions = { day: next.clock.day, slots: [] };
  ensureCandidates(next);
  processTrainingDay(next,state.clock.day);
  financeMonth(next);
  equipmentMonth(next);
  recoverInjuries(next);
  resolveOtherMatches(next);
  processRetirement(next);
  processReports(next,state.clock.day);
  recordBirthdays(next);
  recordCampOpen(next);
  recordYearEvents(next);
  recordGrowthHistoryDaily(next);
  recordClubTalk(next);
  recordClubArcs(next);
  hooks.daily?.(next);
  if (after.weekday === 1) hooks.weekly?.(next);
  if (before.month !== after.month) hooks.monthly?.(next);
  return { state: next, advanced: true, stop: seasonEnded(next) || eventsToday(next) || needsResponse(next), reason: '' };
}

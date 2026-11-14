import { calendar } from './clock.js';

export function needsResponse(state) { return state.inbox.some(item => item.need && !item.done); }
export function nextEventDay(state) {
  const days = [...Object.values(state.matches).filter(m => m.res === null).map(m => m.day),
    ...state.inbox.filter(i => !i.done).map(i => i.day)].filter(day => day > state.clock.day);
  return days.length ? Math.min(...days) : null;
}
export function eventsToday(state) {
  return state.inbox.some(i => !i.done && i.day === state.clock.day) ||
    Object.values(state.matches).some(m => m.res === null && m.day === state.clock.day);
}
// 純粋な更新。将来の毎日・成長・月次処理はhooksを通して足す。
export function advanceDay(state, { force = false, hooks = {} } = {}) {
  if (!force && needsResponse(state)) return { state, advanced: false, stop: true, reason: '要対応の通知があります' };
  const next = structuredClone(state);
  next.clock.day++;
  const before = calendar(state.clock.day), after = calendar(next.clock.day);
  next.club.actions = { day: next.clock.day, slots: [] };
  hooks.daily?.(next);
  if (next.clock.day % 7 === 0) hooks.weekly?.(next);
  if (before.month !== after.month) hooks.monthly?.(next);
  return { state: next, advanced: true, stop: eventsToday(next) || needsResponse(next), reason: '' };
}

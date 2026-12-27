// 卒業生の来訪（SHO 2026-12-27 案A「弟子入り」）。年2回、サッカーを続けている卒業生が1人来て、
// 同じ系統の部員1人に、得意な能力2つを教える。来た人がプロなら+2、大学・社会人なら+1（素質の上限は超えない）。
// 保存: inbox の kind 'alumniVisit'（need:false。params {alumnus, keys, amount, expires}、選んだあとに player・gains を足す）だけ。
import { AB } from '../engine/abil.js';
import { calendar } from './clock.js';
import { cloneState } from './cold.js';
import { isOwnMatch } from './competitions.js';
import { addGenerationNotice } from './generation.js';
import { injured } from './injuries.js';
import { ownPlayers, isActivePlayer, primaryPosition, roleAbilityKeys } from './players.js';
import { PURPOSE, randomInt } from './rng.js';
import { abilityCeiling } from './youthAbility.js';

// 夏合宿の頃と、選手権予選の頃。試合の日は翌日以降にずらす（window 日まで）。amount は保存値（10=能力1）。
export const VISIT = { enabled: true, dates: [[8, 1], [10, 1]], window: 14, expiresAfter: 7, pro: 20, other: 10 };
const GROUPS = [['GK'], ['CB', 'LB', 'RB'], ['DM', 'CM', 'AM'], ['LW', 'RW', 'FW']];
const FOOTBALL = ['professionalFootball', 'universityFootball', 'communityFootball'];
const isNotice = e => e.kind === 'alumniVisit';
const groupOf = p => GROUPS.find(g => g.includes(primaryPosition(p)));

const roomFor = (p, keys, amount) => keys.reduce((n, k) => n + Math.max(0, Math.min(amount, abilityCeiling(p, k) - p.play.ab[k])), 0);
export function visitPupils(state, alumnus, keys, amount) {
  const group = groupOf(alumnus);
  return ownPlayers(state).filter(p => isActivePlayer(p) && !injured(p, state.clock.day) && group.includes(primaryPosition(p)) && roomFor(p, keys, amount) > 0);
}
// 来られる卒業生と、その人が教える内容。
export function visitorPlans(state) {
  return Object.entries(state.archive.alumni ?? {}).flatMap(([id, a]) => {
    const p = state.persons[id];
    if (!p?.play || a.end !== undefined || !(a.cur.lv > 0 || FOOTBALL.includes(a.grad.role))) return [];
    const keys = roleAbilityKeys(primaryPosition(p)).map(n => AB[n]).sort((x, y) => p.play.ab[y] - p.play.ab[x] || x - y).slice(0, 2);
    const amount = a.cur.lv > 0 ? VISIT.pro : VISIT.other;
    return visitPupils(state, p, keys, amount).length ? [{ id, lv: a.cur.lv, score: a.cur.score, keys, amount }] : [];
  });
}

// advanceDay が複製した状態に対してだけ呼ぶ。
export function recordAlumniVisit(state) {
  if (!VISIT.enabled) return;
  const day = state.clock.day, { year, month, date } = calendar(day);
  const past = state.inbox.filter(isNotice);
  for (const item of past) if (!item.done && item.params.expires <= day) item.done = true;
  const slot = VISIT.dates.find(([m, d]) => m === month && date >= d && date < d + VISIT.window);
  if (!slot) return;
  if (past.some(e => { const c = calendar(e.day); return c.year === year && c.month === month; })) return;
  if (Object.values(state.matches).some(m => m.day === day && isOwnMatch(state, m))) return;
  // プロ・活躍の順で上から3人。前回と同じ人は、ほかにいれば避ける。
  let list = visitorPlans(state).sort((a, b) => b.lv - a.lv || b.score - a.score || (a.id < b.id ? -1 : 1));
  const last = past.at(-1)?.params.alumnus;
  if (list.length > 1) list = list.filter(v => v.id !== last);
  if (!list.length) return;
  const top = list.slice(0, 3), v = top[randomInt(state.meta.seed, PURPOSE.alumniVisit, 'who', day, 0, top.length - 1)];
  addGenerationNotice(state, 'alumniVisit', { alumnus: v.id, keys: v.keys, amount: v.amount, expires: day + VISIT.expiresAfter }, false);
}

export function visitView(state, notice) {
  if (notice?.kind !== 'alumniVisit' || notice.done || notice.params.expires <= state.clock.day) return null;
  const { alumnus: id, keys, amount, expires } = notice.params, alumnus = state.persons[id], a = state.archive.alumni?.[id];
  if (!alumnus?.play || !a) return null;
  const pupils = visitPupils(state, alumnus, keys, amount)
    .map(p => ({ player: p, gains: keys.map(k => [k, p.play.ab[k], Math.max(0, Math.min(amount, abilityCeiling(p, k) - p.play.ab[k]))]) }))
    .sort((x, y) => roomFor(y.player, keys, amount) - roomFor(x.player, keys, amount) || (x.player.id < y.player.id ? -1 : 1));
  return pupils.length ? { id: notice.id, alumnus, age: a.cur.age, pro: a.cur.lv > 0, role: a.grad.role, gradYear: a.grad.year, keys, days: expires - state.clock.day, pupils } : null;
}
export const openVisits = state => state.inbox.filter(e => visitView(state, e));

export function respondToVisit(state, noticeId, playerId) {
  const notice = state.inbox.find(e => isNotice(e) && e.id === noticeId), view = visitView(state, notice);
  if (!view) throw new Error('応じられる来訪がありません');
  if (!view.pupils.some(x => x.player.id === playerId)) throw new Error('弟子入りさせる部員が不正です');
  const next = cloneState(state), item = next.inbox.find(e => isNotice(e) && e.id === noticeId), p = next.persons[playerId];
  const gains = [];
  for (const k of item.params.keys) {
    const amount = Math.min(item.params.amount, abilityCeiling(p, k) - p.play.ab[k]);
    if (amount > 0) { p.play.ab[k] += amount; gains.push([k, amount]); }
  }
  Object.assign(item.params, { player: playerId, gains });
  item.done = true;
  return { state: next, result: { id: noticeId, alumnus: next.persons[item.params.alumnus], player: p, gains } };
}

export function validVisitNotice(item, s) {
  const p = item.params;
  const key = k => Number.isInteger(k) && k >= 0 && k < 32;
  if (item.need !== false || !p || !s.persons[p.alumnus]?.play || !Array.isArray(p.keys) || !p.keys.every(key) ||
      !Number.isSafeInteger(p.amount) || p.amount <= 0 || !Number.isSafeInteger(p.expires) || p.expires <= item.day) return false;
  if (p.player === undefined) return true;
  return item.done && !!s.persons[p.player]?.play && Array.isArray(p.gains) && p.gains.every(g => Array.isArray(g) && key(g[0]) && Number.isInteger(g[1]) && g[1] > 0);
}

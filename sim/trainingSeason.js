import { AB } from '../engine/abil.js';
import { calendar } from './clock.js';
import { copyState } from './cold.js';
import { ownPlayers, isActivePlayer } from './players.js';
import { addGenerationNotice } from './generation.js';

// チームの重点は個人の重点と別に扱う。GKも使う能力を含める。
export const SEASON_FOCUS = {
  running: { name: '走り込み', keys: ['SPD', 'ACC', 'AGI', 'STM', 'WRK'] },
  technique: { name: '技術', keys: ['TRP', 'DRI', 'PAS', 'LNG', 'SHT', 'CRS', 'SET', 'GKC', 'GKH', 'GKD'] },
  tactics: { name: '戦術', keys: ['DEC', 'VIS', 'OFF', 'POS', 'ANT', 'CON', 'LDR'] },
  defense: { name: '守備・球際', keys: ['TCK', 'MRK', 'STR', 'BAL', 'JMP', 'HED', 'AGG', 'GK1', 'GKR'] }
};

export const SEASON_GAIN = 1.5; // 比較測定用。最終値は測定後に確認する。
export const seasonFocusKeys = focus => (SEASON_FOCUS[focus]?.keys || []).map(key => AB[key]);
export const seasonFocusMultiplier = (focus, ability) => seasonFocusKeys(focus).includes(ability) ? SEASON_GAIN : 1;

// 3月上旬と6月下旬はそれぞれ10日まで・20日から。合宿の早期終了は呼び出し元が判定する。
export function seasonWindow(day) {
  const { month, date } = calendar(day);
  if (month === 1 || month === 2 || month === 3 && date <= 10) return 'winter';
  if (month === 6 && date >= 20 || month === 7 || month === 8) return 'summer';
  return '';
}

export function canChooseSeasonFocus(state) {
  const day = state.clock.day, window = seasonWindow(day);
  if (!window || state.club.training.seasonFocus?.[`${calendar(day).season}:${window}`]) return false;
  const camp = state.club.training.camp;
  return !(camp && calendar(camp.start).season === calendar(day).season && seasonWindow(camp.start) === window && day >= camp.start + 3);
}

// 年度途中のセーブでは、設定した日の能力から記録する。
export function chooseSeasonFocus(state, focus) {
  const day = state.clock.day, window = seasonWindow(day);
  if (!window || !Object.hasOwn(SEASON_FOCUS, focus)) throw new Error('鍛錬期の重点を選んでください');
  const key = `${calendar(day).season}:${window}`;
  if (state.club.training.seasonFocus?.[key]) throw new Error('この鍛錬期の重点は設定済みです');
  const camp = state.club.training.camp;
  if (camp && calendar(camp.start).season === calendar(day).season && seasonWindow(camp.start) === window && day >= camp.start + 3)
    throw new Error('合宿を終えたため、今期の重点は設定できません');
  const next = copyState(state), training = next.club.training;
  (training.seasonFocus ??= {})[key] = {
    focus, start: day,
    baseline: Object.fromEntries(ownPlayers(next).filter(isActivePlayer).map(p => [p.id, p.play.ab.slice()]))
  };
  return next;
}

export function activeSeasonFocus(state, day) {
  const camp = state.club.training.camp;
  const campDate = camp && calendar(camp.start);
  const springCamp = campDate && campDate.month === 3 && day >= camp.start && day < camp.start + 3;
  const window = seasonWindow(day) || (springCamp ? 'winter' : '');
  if (!window) return null;
  const focus = state.club.training.seasonFocus?.[`${calendar(day).season}:${window}`] ?? null;
  if (!focus || day < focus.start) return null;
  if (camp && camp.start >= focus.start && (seasonWindow(camp.start) === window || window === 'winter' && campDate.month === 3) && day >= camp.start + 3) return null;
  return focus;
}

// 最終日に、表示能力として実際に反映済みの増加を記録する。
export function finishSeasonTraining(state, day) {
  const date = calendar(day), camp = state.club.training.camp;
  const campEnd = camp && day === camp.start + 2 && calendar(camp.start).season === date.season;
  const campMonth = campEnd ? calendar(camp.start).month : 0;
  const window = campEnd && campMonth === 3 || date.month === 3 && date.date === 31 ? 'winter'
    : campEnd && (campMonth === 7 || campMonth === 8) || date.month === 8 && date.date === 31 ? 'summer' : '';
  if (!window) return;
  const record = state.club.training.seasonFocus?.[`${date.season}:${window}`];
  if (!record || record.end !== undefined) return;
  record.end = day;
  const rows = Object.entries(record.baseline).map(([id, before]) => ({
    id, gains: before.map((n, k) => Math.max(0, (state.persons[id]?.play?.ab[k] ?? n) - n))
  }));
  addGenerationNotice(state, 'trainingSeason', {window, focus:record.focus, start:record.start, end:day, rows}, true);
}

export function validSeasonTraining(state) {
  const records = state.club.training.seasonFocus;
  if (records === undefined) return true;
  if (!records || typeof records !== 'object' || Array.isArray(records)) return false;
  return Object.entries(records).every(([key, record]) => {
    if (!/^\d{4}:(winter|summer)$/.test(key) || !record || !Object.hasOwn(SEASON_FOCUS, record.focus) ||
        !Number.isSafeInteger(record.start) || record.start < 0 || record.start > 3652500 || record.start > state.clock.day ||
        `${calendar(record.start).season}:${seasonWindow(record.start)}` !== key ||
        record.end !== undefined && (!Number.isSafeInteger(record.end) || record.end < record.start || record.end > state.clock.day) ||
        !record.baseline || typeof record.baseline !== 'object' || Array.isArray(record.baseline)) return false;
    return Object.entries(record.baseline).every(([id, ab]) => state.persons[id]?.play && Array.isArray(ab) && ab.length === 32 &&
      ab.every(v => Number.isSafeInteger(v) && v >= 0 && v <= 200));
  });
}

export function validSeasonTrainingReport(report, state) {
  const p = report.params;
  return !!p && ['winter', 'summer'].includes(p.window) && Object.hasOwn(SEASON_FOCUS, p.focus) &&
    Number.isSafeInteger(p.start) && Number.isSafeInteger(p.end) && p.start >= 0 && p.end >= p.start && p.end <= report.day &&
    Array.isArray(p.rows) && new Set(p.rows.map(r => r?.id)).size === p.rows.length &&
    p.rows.every(r => r && state.persons[r.id]?.play && Array.isArray(r.gains) && r.gains.length === 32 &&
      r.gains.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 200));
}

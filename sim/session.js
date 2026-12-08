// 画面（ui/app.js）から切り離した「進行と保存」。DOM・Preact に依存しない。
// 画面は状態の表示・ダイアログ・演出だけを持ち、ゲームの状態の作り直しと保存はここを通す。
import { syncCoach } from './coach.js';
import { newGame } from './state.js';
import { advanceDay } from './advance.js';
import { calendar } from './clock.js';
import { createSeason, completeOfficial } from './competitions.js';
import { profileForPref } from './seasonProfile.js';
import { loadPref, prefCode } from './prefs.js';
import { completeFriendly, saveBaseSetup } from './friendly.js';
import { startNextSeason } from './seasonTransition.js';
import { menuForDay, individualRestPlayers } from './training.js';
import { dayFeel } from './trainingFeel.js';

// 保存先（有効なスロットと世代番号）と、直近の保存にかかった時間を持つ。
export function createSession(store) {
  let active = null, saveMs = null;
  return {
    get active() { return active; },
    get saveMs() { return saveMs; },
    clearActive() { active = null; },
    // target 省略時は有効なスロット。世代番号が合わなければ store が拒否する。
    async save(state, target = active) {
      const start = performance.now();
      active = await store.save(state, target.id, target.revision ?? null);
      saveMs = performance.now() - start;
      return active;
    }
  };
}

export const addPlayTime = (state, seconds) => { state.meta.playSec += seconds; };
// 県データは先に loadPref で読む（prepareStart・prepareOpen）。神奈川は読み込み済み。
export const newSeasonState = (seed, start) => createSeason(newGame(seed, start), profileForPref(start?.pref ?? 'kanagawa'));
export const prepareStart = start => loadPref(start?.pref ?? 'kanagawa');
export const prepareOpen = state => loadPref(prefCode(state));
export const openState = state => syncCoach(state);
export const changeState = (state, action) => syncCoach(action(state));
export const finishMatchState = (state, session, result) =>
  syncCoach(session.official ? completeOfficial(state, session, result) : completeFriendly(state, session, result));
export const nextSeasonState = state => syncCoach(startNextSeason(state));
export function setupState(state, setup) {
  const next = saveBaseSetup(state, setup);
  next.archive.records[`setup:${calendar(next.clock.day).season}`] = { day: next.clock.day };
  return next;
}

// 1日進める。進めなかったときは advanceDay の結果（advanced:false・reason）をそのまま返す。
export function stepDay(state, { force = false } = {}) {
  const before = syncCoach(state), result = advanceDay(before, { force });
  if (!result.advanced) return result;
  result.state = syncCoach(result.state);
  return { ...result, before };
}

// 日進行の演出に渡す内容（その日の練習・個別休養の人数・その日の成長）。
export function dayAnimation(before, after) {
  const plan = menuForDay(before, before.clock.day);
  return {
    day: before.clock.day, plan,
    restCount: individualRestPlayers(before, plan).length,
    changes: after.inbox.filter(e => e.kind === 'growth' && e.day === after.clock.day).flatMap(e => e.params.changes),
    feel: dayFeel(before, after)
  };
}

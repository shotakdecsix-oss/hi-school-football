import {upgradeSchoolNames} from './schoolNames.js';
import { SCHEMA_VERSION } from './state.js';
import { NAME_MATERIALS } from './materials.js';
import { addOwnSquad } from './players.js';
import { initializeTraining, upgradeTrainingPlans } from './training.js';
import {initializeRecruiting,ensureCandidates} from './recruiting.js';
import {tabTo6} from '../render/zoneedit.js';
import {initFinance} from './finance.js';
// n→n+1。既存のv1セーブは日付・種・通知などを保って部員を追加する。
export const migrations = {
  1: state => {
    addOwnSquad(state, NAME_MATERIALS);
    state.meta.schemaVersion = 2;
    return state;
  },
  2: state => {
    // 公式戦の規定・日程・勝ち上がりを読める版へ。過去日程の後付けはしない。
    state.meta.schemaVersion = 3;
    return state;
  },
  3: state => {
    initializeTraining(state);
    state.meta.schemaVersion = 4;
    return state;
  },
  4: state => {
    // 既存のPerson/Archiveの入れ物で卒業生・年度記録を扱う版へ。
    // 過去の引退・入部・年度更新は捏造しない。既存の能力・試合・日付を保持する。
    state.meta.schemaVersion=5;
    return state;
  },
  5: state => {
    initializeRecruiting(state);ensureCandidates(state);
    state.meta.schemaVersion=6;
    return state;
  },
  6: state => {
    upgradeTrainingPlans(state);
    state.meta.schemaVersion=7;
    return state;
  },
  7: state => {
    state.club.coach={friendly:'monthly',goal:null};
    state.meta.schemaVersion=8;
    return state;
  },
  8: state => {
    // v23の公開変換を使い、現役の基本戦術だけを6行へ移す。過去試合の入力は触らない。
    for(const tactic of state.club.tactics)if(tactic.zones)tactic.zones=tabTo6(tactic.zones);
    state.meta.schemaVersion=9;
    return state;
  },
  9: state => {
    upgradeSchoolNames(state);
    state.meta.schemaVersion=10;
    return state;
  },
  10: state => {
    state.club.training.restThreshold=null;
    state.meta.schemaVersion=11;
    return state;
  },
  11: state => {
    const invited=Object.keys(state.recruit.offers);
    if(invited.length)state.recruit.legacyOffers=invited;
    state.meta.schemaVersion=12;
    return state;
  },
  12: state => {
    for(const player of Object.values(state.persons))if(player.play?.cond&&player.play.cond.morale===undefined)player.play.cond.morale=50;
    state.meta.schemaVersion=13;
    return state;
  },
  13: state => {
    state.meta.schemaVersion=14;
    return state;
  },
  14: state => {
    state.meta.schemaVersion=15;
    return state;
  },
  15: state => {
    state.meta.schemaVersion=16;
    return state;
  },
  16: state => {
    state.meta.schemaVersion=17;
    return state;
  },
  17: state => {
    // 旧人物へ初期特性や過去の経験は後付けしない。
    state.meta.schemaVersion=18;
    return state;
  },
  18: state => { state.meta.schemaVersion=19; return state; },
  19: state => { initFinance(state); state.meta.schemaVersion=20; return state; }
};
export function migrate(state, target = SCHEMA_VERSION, steps = migrations) {
  let next = structuredClone(state);
  const version = next?.meta?.schemaVersion;
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('セーブの版が不正です');
  if (version > target) throw new Error('新しい版のセーブです。アプリを更新してください');
  while (next.meta.schemaVersion < target) {
    const from = next.meta.schemaVersion;
    if (typeof steps[from] !== 'function') throw new Error(`版${from}の移行がありません`);
    next = steps[from](next);
    if (next?.meta?.schemaVersion !== from + 1) throw new Error('移行の版が不正です');
  }
  return next;
}

import { NAME_MATERIALS } from './materials.js';
import { addOwnSquad } from './players.js';
import { initializeTraining } from './training.js';
import {initializeRecruiting} from './recruiting.js';
export const SCHEMA_VERSION = 14;
export function newGame(seed, start = { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('種が不正です');
  if (start.pref !== 'kanagawa' || start.schoolKind !== 'public' || start.level !== 'weak') throw new Error('開始条件は神奈川・公立・弱小です');
  return initializeRecruiting(initializeTraining(addOwnSquad({
    meta: { schemaVersion: SCHEMA_VERSION, engineVersion: 0, dataVersion: 1, createdAt: null, playSec: 0,
      start: { ...start }, seed, nextId: { p: 1, s: 1, c: 1, m: 1, e: 1 } },
    clock: { day: 0 }, ownSchool: null,
    manager: { person: null, ab: { coach: 0, eye: 0, tactics: 0, trust: 0 }, exp: 0, rep: { pref: 0, nat: 0 } },
    persons: {}, schools: {}, ext: {}, jhs: {},
    club: { tactics: [], lineup: { tactic: null, starters: {}, subs: [] }, training: { alloc: {}, focus: [] },
      actions: { day: 0, slots: [] }, delegate: {}, equipment: [],coach:{friendly:'monthly',goal:null} },
    comps: {}, matches: {}, recruit: { pool: [], obs: {}, offers: {}, pipes: {} }, inbox: [], arcs: [],
    archive: { seasons: [], records: {}, numbers: {}, growth: {}, replays: {} }
  }, NAME_MATERIALS)));
}

// B23 保存形式 hsf-national 版1（独立 DB。高校・サクセス・プロの保存には触らない）。版が違うセーブは、読まない・書き換えない・自動で消さない。
// 保存するもの: 乱数の種・招集した名簿（squad。版1の任意項目）・プール（種類・歴代カードのID・サクセス選手の写し）・監督・周期の状態。歴代カードの能力は保存しない（ID から解決）。
import { buildPool, poolProblem, poolPlayers } from './pool.js';
import { cardById } from './cards.js';
import { squadProblem } from './squad.js';
import { tacticsProblem } from './tactics.js';

export const FORMAT = 'hsf-national';
export const VERSION = 1;
export const NAME_MAX = 12;
export const PHASES = ['start', 'window', 'cup', 'cycleEnd']; // D-5 が使う。版1のうちは増やすだけ

export class NationalVersionError extends Error {
  constructor(schema) {
    super(schema > VERSION ? '新しい版のセーブです。アプリを更新してください' : `この版のセーブは使えません（版 ${schema}）`);
    this.name = 'NationalVersionError'; this.schema = schema; this.newer = schema > VERSION;
  }
}
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// 新規開始。successPlayers は殿堂（D-6）などから渡される選手。ここでは写すだけ。
export function newNational(seed, { mode, successPlayers = [], managerName = '監督' } = {}) {
  if (!int(seed, 0, 0xffffffff)) throw new Error('乱数の種が不正です');
  if (typeof managerName !== 'string' || !managerName.trim() || managerName.length > NAME_MAX) throw new Error('監督の名前が不正です');
  const pool = buildPool(mode, successPlayers);
  return assertNational({ format: FORMAT, version: VERSION, seed, pool, manager: { name: managerName.trim() },
    cycle: { no: 1, step: 0 }, phase: 'start', history: [] });
}

export function assertNational(s) {
  const bad = (what) => { throw new Error(`日本代表監督モードのセーブが壊れています（${what}）`); };
  if (s?.format !== FORMAT || s.version !== VERSION) bad('形式');
  if (!int(s.seed, 0, 0xffffffff)) bad('種');
  if (poolProblem(s.pool)) bad('プール');
  if (s.pool.cardIds.some((id) => !cardById(id)) || new Set(s.pool.cardIds).size !== s.pool.cardIds.length) bad('歴代カード');
  if (new Set(s.pool.success.map((p) => p.id)).size !== s.pool.success.length) bad('サクセスの選手');
  if (typeof s.manager?.name !== 'string' || !s.manager.name || s.manager.name.length > NAME_MAX) bad('監督');
  if (!int(s.cycle?.no, 1, 999) || !int(s.cycle.step, 0, 99)) bad('周期');
  if (!PHASES.includes(s.phase)) bad('進行');
  if (!Array.isArray(s.history)) bad('記録');
  // D-4: 招集した名簿（版1の任意項目。無いセーブはそのまま読める。SHO 2026-12-12）
  if (s.squad !== undefined && squadProblem(s.pool, s.squad)) bad('名簿');
  // D-5: 進行中の記録 run・終えた周期の成績 history（版1の任意項目。形は cycle.js の先頭の説明）
  const game = (g) => g && Array.isArray(g.score) && g.score.length === 2 && g.score.every((v) => int(v, 0, 99)) && (g.pk == null || (Array.isArray(g.pk) && g.pk.length === 2 && g.pk.every((v) => int(v, 0, 99))));
  const games = (a, max) => Array.isArray(a) && a.length <= max && a.every(game);
  const r = s.run;
  if (r !== undefined && !(games(r.cur, 2) && (r.fmt === undefined || r.fmt === 2) && games(r.qual, r.fmt === 2 ? 16 : 6) && games(r.cup, 8) && Array.isArray(r.fr) && r.fr.length === 3 && r.fr.every((v) => int(v, 0, 999)) &&
    [r.ac, r.wc].every((v) => v === null || int(v, -1, 6)))) bad('進行');
  if (s.history.some((h) => !(int(h?.cycle, 1, 99) && Array.isArray(h.fr) && h.fr.length === 3 && h.fr.every((v) => int(v, 0, 999)) && h.qual && typeof h.qual.ok === 'boolean' && int(h.qual.rank, 1, 6) && int(h.qual.pts, 0, 99) &&
    (h.q2 === undefined || (h.q2 && typeof h.q2.ok === 'boolean' && int(h.q2.rank, 1, 4) && int(h.q2.pts, 0, 99))) &&
    [h.ac, h.wc].every((v) => v === null || int(v, -1, 6))))) bad('記録');
  // 招集の都度化: 窓・大会ごとの招集の記録 calls（版1の任意項目。キー「周期:段」→選手IDの並び）。squad は直近に使った名簿
  if (s.calls !== undefined) {
    if (!s.calls || typeof s.calls !== 'object' || Array.isArray(s.calls)) bad('招集の記録');
    for (const [k, ids] of Object.entries(s.calls)) {
      const m = /^(\d{1,2}):(\d{1,2})$/.exec(k);
      if (!m || +m[1] < 1 || +m[1] > s.cycle.no || +m[2] > 14 || squadProblem(s.pool, ids)) bad('招集の記録');
    }
  }
  if (s.phase !== 'start' && s.squad === undefined) bad('進行');
  // 主将（版1の任意項目 captain = プールの選手ID。無いセーブは主将なし。SHO 2026-12-13）
  if (s.captain !== undefined && !(s.pool.cardIds.includes(s.captain) || s.pool.success.some((p) => p.id === s.captain))) bad('主将');
  // 戦術設定: ベース戦術 tactics（版1の任意項目。無いセーブは 4-4-2・標準。形は tactics.js。SHO 2026-12-12）
  if (s.tactics !== undefined && tacticsProblem(s.tactics, new Set([...s.pool.cardIds, ...s.pool.success.map((p) => p.id)]))) bad('戦術');
  return s;
}
export const pack = (state) => structuredClone(assertNational(state));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('日本代表監督モードのセーブではありません');
  if (!Number.isSafeInteger(data.version) || data.version < 1) throw new Error('セーブの版が不正です');
  if (data.version !== VERSION) throw new NationalVersionError(data.version);
  return assertNational(structuredClone(data));
}
// 招集を確定する（条件を満たさなければ例外）。ids はプールの選手の ID。
export function setSquad(state, ids, kind = 'friendly') {
  const problem = squadProblem(state.pool, ids, kind);
  if (problem) throw new Error(problem);
  return assertNational({ ...state, squad: [...ids] });
}
// 主将の指名（id = null で外す。項目ごと消す）
export function setCaptain(state, id) {
  const next = { ...state };
  if (id === null) delete next.captain; else next.captain = id;
  return assertNational(next);
}
// 名簿（プールの選手）。保存した形から毎回作る。
export const squadPool = (state) => poolPlayers(state.pool);

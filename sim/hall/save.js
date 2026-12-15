// 殿堂（B23 H-2。docs/design/B23_育成選手の入り口.md）の保存の形 hsf-hall 版1。版が違うものは、読まない・書き換えない・消さない。
// 中身は { format, version, players: [写し] }。写しは日本代表の pool.success と同じ項目＋ record（出どころ）。
// id は hs:<学校の種>:<選手ID>／sx:<サクセスの種>。
import { copySuccessPlayer } from '../national/pool.js';

export const FORMAT = 'hsf-hall';
export const VERSION = 1;
export const FROM = ['hs', 'sx'];
export const AT = ['peak', 'current'];

export class HallVersionError extends Error {
  constructor(schema) {
    super(schema > VERSION ? '新しい版の殿堂です。アプリを更新してください' : `この版の殿堂は使えません（版 ${schema}）`);
    this.name = 'HallVersionError'; this.schema = schema; this.newer = schema > VERSION;
  }
}
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// 写しを作る。形は copySuccessPlayer に合わせる（あちらは id に sx: を前置きするので、殿堂の id に戻す）。
export function hallEntry(player, record) {
  return { ...copySuccessPlayer({ ...player, record }), id: player.id };
}
function entryProblem(p) {
  const r = p?.record;
  if (typeof p?.id !== 'string' || !r || !FROM.includes(r.from) || !p.id.startsWith(`${r.from}:`)) return 'ID・出どころ';
  if (!(r.school === null || typeof r.school === 'string') || !(r.year === null || Number.isInteger(r.year)) || !int(r.age, 10, 60) || !AT.includes(r.at)) return '記録';
  try { copySuccessPlayer(p); } catch (e) { return e.message; }
  return p.play.ab.every((v) => int(v, 0, 200)) ? null : '能力';
}

export const emptyHall = () => ({ format: FORMAT, version: VERSION, players: [] });
export function assertHall(h) {
  const bad = (what) => { throw new Error(`殿堂のデータが壊れています（${what}）`); };
  if (h?.format !== FORMAT || h.version !== VERSION || !Array.isArray(h.players)) bad('形式');
  for (const p of h.players) { const problem = entryProblem(p); if (problem) bad(problem); }
  if (new Set(h.players.map((p) => p.id)).size !== h.players.length) bad('IDの重複');
  return h;
}
export const pack = (hall) => structuredClone(assertHall(hall));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('殿堂のデータではありません');
  if (!Number.isSafeInteger(data.version) || data.version < 1) throw new Error('殿堂の版が不正です');
  if (data.version !== VERSION) throw new HallVersionError(data.version);
  return assertHall(structuredClone(data));
}
// 追加。同じ id は元の位置で上書き、新しい id は後ろに足す。
export function addPlayers(hall, entries) {
  const byId = new Map(hall.players.map((p) => [p.id, p]));
  for (const p of entries) byId.set(p.id, p);
  return pack({ ...hall, players: [...byId.values()] });
}
export const removePlayer = (hall, id) => pack({ ...hall, players: hall.players.filter((p) => p.id !== id) });

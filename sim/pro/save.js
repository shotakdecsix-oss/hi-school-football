// 保存形式 hsf-pro 版1。版が違うセーブは、読まない・書き換えない・自動で消さない。ファイルは .json.gz。
import { FORMAT, VERSION, ROUNDS, SQUAD_SIZE, BENCH_MAX } from './consts.js';
import { selectLineup } from '../success/lineup.js';
import { setupProblem, levelOfClub } from './state.js';
import { PRO_TABLE } from '../../data/proClubs.js';
import { validRealMark } from '../realRoster.js';
import { NAB } from '../../engine/abil.js';

export class ProVersionError extends Error {
  constructor(schema) {
    super(schema > VERSION ? '新しい版のセーブです。アプリを更新してください' : `この版のセーブは使えません（版 ${schema}）`);
    this.name = 'ProVersionError'; this.schema = schema; this.newer = schema > VERSION;
  }
}
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
export function assertPro(s) {
  const bad = (what) => { throw new Error(`Jリーグモードのセーブが壊れています（${what}）`); };
  if (s?.format !== FORMAT || s.version !== VERSION) bad('形式');
  if (!int(s.seed, 0, 0xffffffff) || !s.club?.name || !int(s.club.level, 1, 3)) bad('クラブ');
  if (s.club.picked !== undefined && (s.club.picked !== true || (s.season === 1 ? levelOfClub(s.club.name, s.table ?? null) !== s.club.level : levelOfClub(s.club.name, s.table ?? null) === null))) bad('クラブ');
  if (!validRealMark(s.real)) bad('名簿の印');
  // 2季目からの任意項目（版1のまま）
  if (!int(s.season, 1, 999)) bad('季');
  if (s.world !== undefined && ![1, 2, 3].every((l) => s.world[l]?.length === 20 && s.world[l].every((c) => c.name && Number.isFinite(c.strength)))) bad('クラブ表');
  if (s.history !== undefined && !Array.isArray(s.history)) bad('記録');
  // カップ戦の記録（P4。版1の任意項目）。その季の自クラブの試合だけ
  if (s.cupMatches !== undefined && !(Array.isArray(s.cupMatches) && s.cupMatches.every((m) => m?.season === s.season && ['levain', 'emperor'].includes(m.cup) && int(m.stage, 0, 3) &&
    int(m.week, 0, ROUNDS - 1) && int(m.home, 0, 19) && int(m.away, 0, 19) && Array.isArray(m.score) && m.score.length === 2 && m.score.every((v) => int(v, 0, 99)) && typeof m.won === 'boolean'))) bad('カップ戦');
  if (s.signed !== undefined && !(Array.isArray(s.signed) && s.signed.every((k) => typeof k === 'string'))) bad('獲得の記録');
  if (s.league?.level !== s.club.level) bad('リーグ');
  if (s.table !== undefined && s.table !== PRO_TABLE) bad('クラブ表');
  if (!Array.isArray(s.players) || s.players.length !== SQUAD_SIZE || new Set(s.players.map((p) => p.id)).size !== SQUAD_SIZE) bad('名簿');
  for (const p of s.players) if (!p.id.startsWith('pro:') || p.play?.ab?.length !== NAB || !p.play.ab.every(Number.isFinite) || !int(p.play.no, 1, 99) || (p.contract !== undefined && !int(p.contract?.until, 1, 999))) bad('選手');
  // 経営の任意項目（版1のまま。P3）
  const m = s.money;
  if (m !== undefined && !(int(m?.budget, 0, 1e8) && int(m.pop, 0, 100) && int(m.fees, 0, 1e8) && int(m.target, 1, 20) && int(m.misses, 0, 999))) bad('経営');
  if (m?.carry !== undefined && !int(m.carry, 0, 1e8)) bad('持ち越し');
  if (s.players.some((p) => p.salary !== undefined && !int(p.salary, 0, 1e7))) bad('年俸');
  if (setupProblem(s)) bad('先発');
  if (!int(s.round, 0, ROUNDS) || s.phase !== (s.round === ROUNDS ? 'seasonEnd' : 'season')) bad('進行');
  if (s.league?.clubs?.length !== 20 || !s.league.clubs.some((c) => c.name === s.club.name) || s.league.schedule?.length !== ROUNDS ||
    s.league.results?.length !== s.round || s.matches?.length !== s.round) bad('リーグ');
  return s;
}
// 版1（控え7人）→ 版2（控え9人）。先発と控えの並びは残し、足りない控えだけを自動の順で足す
function migratePro(s) {
  if (s.version !== 1) return s;
  const { setup, players } = s;
  if (setup?.bench && setup.starters && Array.isArray(players)) {
    const auto = selectLineup(players, 'std', { formation: setup.formation, benchSize: players.length });
    for (const p of [...auto.bench, ...auto.starters]) {
      if (setup.bench.length >= BENCH_MAX) break;
      if (!setup.starters.includes(p.id) && !setup.bench.includes(p.id)) setup.bench.push(p.id);
    }
  }
  s.version = VERSION;
  return s;
}
export const pack = (state) => structuredClone(assertPro(state));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('Jリーグモードのセーブではありません');
  if (!Number.isSafeInteger(data.version) || data.version < 1) throw new Error('セーブの版が不正です');
  if (data.version > VERSION) throw new ProVersionError(data.version);
  return assertPro(migratePro(structuredClone(data)));
}
export const serialize = (state) => JSON.stringify(pack(state));
export const deserialize = (text) => unpack(JSON.parse(text));
export const exportName = (state) => `pro-${state.club.name}-${state.season}季${state.round}節.json.gz`;
export async function exportPro(state) {
  const stream = new Blob([serialize(state)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/gzip' });
}
export async function readProFile(file) {
  if (file.size > 8 * 1024 * 1024) throw new Error('読み込みファイルが大きすぎます');
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const stream = magic[0] === 0x1f && magic[1] === 0x8b ? file.stream().pipeThrough(new DecompressionStream('gzip')) : file.stream();
  let data;
  try { data = JSON.parse(await new Response(stream).text()); } catch { throw new Error('ファイルが壊れているか、セーブではありません'); }
  return unpack(data);
}

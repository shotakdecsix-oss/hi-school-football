// 熱い側（毎日触る）と冷たい側（終わった年度の記録。年度更新でしか変わらない）の区切り。
// 冷たい側は保存で別チャンク（archive）に置き、毎日の複製・書き込みの対象から外す。
import { calendar } from './clock.js';

export const seasonOf = state => calendar(state.clock.day).season;
// 終わった年度の試合（結果が出ていて、大会の年度が今季より前）。
export const isPastMatch = (state, match, season = seasonOf(state)) =>
  match.res !== null && state.comps[match.comp]?.season < season;
// archive のうち毎日・毎月動く部分。world 側のチャンクへ置く。
export const isHotRecord = key => key.startsWith('setup:');
const sharedRecord = key => key.startsWith('season:') || key.startsWith('reports:');

export function touchArchive(state) { state.meta.archiveRev = (state.meta.archiveRev ?? 0) + 1; }

// 試合の複製。自校の試合の記録 own（再現用の入力。1試合 約40KB）は書いたら変えないので共有する（項目の順は保つ）。
function cloneMatch(match) {
  const out = {};
  for (const key of Object.keys(match)) out[key] = key === 'own' ? match.own : structuredClone(match[key]);
  return out;
}

// 全体の複製（項目の順もそのまま）。終わった年度の試合・年度の記録・今季の試合の記録 own は共有する（書き換えない決まり。書き換えるときは丸ごと差し替える）。
// 操作のたびの更新はこれを使う（structuredClone(state) は過去の全試合を写すので年を追うほど重い）。
export function copyState(state) {
  const season = seasonOf(state), out = {};
  for (const key of Object.keys(state)) {
    if (key === 'matches') {
      const matches = state.matches, copy = out.matches = {};
      for (const id of Object.keys(matches)) copy[id] = isPastMatch(state, matches[id], season) ? matches[id] : cloneMatch(matches[id]);
    } else if (key === 'archive') out.archive = copyArchive(state.archive);
    else out[key] = structuredClone(state[key]);
  }
  return out;
}
function copyArchive(archive) {
  const out = {};
  for (const key of Object.keys(archive)) {
    const value = archive[key];
    out[key] = key === 'seasons' ? value.slice() : key === 'replays' ? { ...value } :
      key === 'records' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sharedRecord(k) ? v : structuredClone(v)])) : structuredClone(value);
  }
  return out;
}
// 同じ複製で、matches と archive（の中の seasons・replays・records）を後ろに並べる（日送りなどの従来の順）。
export function cloneState(state) {
  const { matches, archive, ...rest } = copyState(state), { seasons, records, replays, ...other } = archive;
  return { ...rest, matches, archive: { ...other, seasons, replays, records } };
}

// 保存用の分割。world＝熱い側（archiveHot を含む）、archive＝冷たい側（終わった年度の試合を含む）。
// share=true のとき冷たい側は複製しない（保存先に渡すだけ）。
export function splitState(state, share = false) {
  const season = seasonOf(state), { meta, archive, matches, ...rest } = state;
  const hotMatches = {}, pastMatches = {};
  for (const id of Object.keys(matches)) (isPastMatch(state, matches[id], season) ? pastMatches : hotMatches)[id] = matches[id];
  // B100 段3: 引退時の背番号の記録 retired は年度の途中（引退の日）に書くので熱い側
  const { growth, discipline, records, retired, ...coldRest } = archive;
  const setup = Object.fromEntries(Object.entries(records).filter(([key]) => isHotRecord(key)));
  const coldRecords = Object.fromEntries(Object.entries(records).filter(([key]) => !isHotRecord(key)));
  const copy = v => share ? v : structuredClone(v);
  return {
    meta: structuredClone(meta),
    world: { ...structuredClone(rest), matches: structuredClone(hotMatches), archiveHot: structuredClone({ growth, discipline, setup, retired }) },
    archive: { ...copy(coldRest), records: copy(coldRecords), pastMatches: copy(pastMatches) }
  };
}

export function joinState({ meta, world, archive }) {
  const { archiveHot, matches, ...rest } = world, { pastMatches, records, ...coldRest } = archive;
  return { ...rest, meta, matches: { ...pastMatches, ...matches },
    archive: { ...coldRest, ...(archiveHot.growth !== undefined ? { growth: archiveHot.growth } : {}), ...(archiveHot.discipline !== undefined ? { discipline: archiveHot.discipline } : {}), ...(archiveHot.retired !== undefined ? { retired: archiveHot.retired } : {}),
      records: { ...records, ...archiveHot.setup } } };
}

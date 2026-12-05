// 警告の累積と出場停止（SHO の指示 2026-11-22）。公式戦（練習試合は除く）の自チームのカードだけを数える。
// ルール: 同じ大会で警告が2枚たまると次の1試合は出場停止（枚数は 0 に戻る）。退場（一発・2枚目の警告）も次の1試合は出場停止。
// 停止は「同じ大会の次の自校の試合」で消化される（その大会が終わる・年度が替わると消える）。
// archive.discipline = { yel: {大会id: {選手id: 枚数}}, ban: {選手id: {comp, why: 'yellow'|'red'}} }。
import { addGenerationNotice } from './generation.js';
import { applyLineupEvent } from './lineup.js';

export const YELLOW_LIMIT = 2;
const EV_SUB = 10, EV_CARD = 14;
export const WHY_LABEL = { yellow: '警告の累積', red: '退場' };

export const disciplineOf = state => state.archive.discipline ??= { yel: {}, ban: {} };
// 試合の入力と記録から、自チーム（team 0）のカード [{id, kind}] を出す（交代で入った選手も、そのとき出ていた人で数える）。
export function ownCards(input, events) {
  const lineup = input.teams[0].players.slice(), out = [];
  for (const e of events) {
    if (e[2] === 0 && applyLineupEvent([lineup], [e[0], e[1], 0, e[3], e[4], e[5]], input)) { /* 交代・入れ替え（E2）を反映 */ }
    else if (e[1] === EV_CARD && e[2] === 0 && lineup[e[3]]) out.push({ id: lineup[e[3]].id, kind: e[4] });
  }
  return out;
}
export const banOf = (state, id, comp) => { const b = state.archive.discipline?.ban?.[id]; return b && (comp === undefined || b.comp === comp) ? b : null; };
export const yellowsOf = (state, id, comp) => state.archive.discipline?.yel?.[comp]?.[id] || 0;

// 試合の完了時に呼ぶ（completeOfficial）。前の停止を消化し、今回のカードを反映する。
export function recordDiscipline(state, fixture, input, events) {
  const comp = state.comps[fixture.comp];
  if (!comp || comp.code === 'friendly') return [];
  const d = disciplineOf(state);
  for (const id of Object.keys(d.ban)) if (d.ban[id].comp === fixture.comp) delete d.ban[id]; // この試合で停止を消化した
  const items = [];
  for (const { id, kind } of ownCards(input, events)) {
    if (!state.persons[id]) continue;
    if (kind >= 2) { d.ban[id] = { comp: fixture.comp, why: 'red' }; items.push({ id, why: 'red' }); continue; }
    const y = d.yel[fixture.comp] ??= {};
    y[id] = (y[id] || 0) + 1;
    if (y[id] >= YELLOW_LIMIT) { y[id] = 0; if (!d.ban[id]) { d.ban[id] = { comp: fixture.comp, why: 'yellow' }; items.push({ id, why: 'yellow' }); } }
  }
  if (items.length) addGenerationNotice(state, 'suspension', { comp: fixture.comp, items }, false);
  return items;
}
export function resetDiscipline(state) { state.archive.discipline = { yel: {}, ban: {} }; }
export function validDiscipline(d, s) {
  const o = x => !!x && typeof x === 'object' && !Array.isArray(x);
  return d === undefined || o(d) && o(d.yel) && o(d.ban) && Object.values(d.ban).every(b => o(b) && typeof b.comp === 'string' && (b.why === 'yellow' || b.why === 'red')) &&
    Object.values(d.yel).every(c => o(c) && Object.values(c).every(n => Number.isInteger(n) && n >= 0));
}

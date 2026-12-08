// 高校の二つ名（B76）。能力と特性から毎回計算し、保存しない。名前は設計書 §5.3。条件と分布は docs/design/b76-nickname.md。
import { AB } from '../engine/abil.js';
import { primaryPosition, roleScore } from './players.js';
import { calendar } from './clock.js';

const GROUP = { FW: 'FW', AM: 'AMW', LW: 'AMW', RW: 'AMW', DM: 'VO', CM: 'VO', LB: 'SB', RB: 'SB', CB: 'CB', GK: 'GK' };
const FIELD_KEYS = Object.keys(AB).slice(0, AB.GKR), ALL_KEYS = Object.keys(AB);
export const TRAIT_BONUS = 0.8;
// 本人の全能力の平均（表示の尺度 1〜20）ごとの、系統の差の平均と標準偏差。間は直線で補う。
const KNOT_FROM = 2; // 表の先頭の平均。以降は1刻み（高校の表は 2〜11）
// [名前, 能力, 加点する特性, 平均, 標準偏差]
export const FAMILIES = {
 FW: [
  ['ポスト系', 'STR HED BAL TRP', 'target_man',
   [-0.63, -0.47, -0.22, 0.02, 0.18, 0.11, 0.31, 0.57, 0.57, 0.57],
   [0.61, 0.72, 0.83, 0.89, 0.84, 0.72, 0.79, 0.82, 0.82, 0.82]],
  ['裏抜け系', 'SPD ACC OFF', 'run_behind',
   [-0.24, 0.14, 0.33, 0.59, 0.69, 0.91, 1.03, 1.1, 1.1, 1.1],
   [0.9, 1.06, 1.15, 1.22, 1.15, 1.07, 1.02, 1.02, 1.02, 1.02]],
  ['点取り屋系', 'SHT CMP OFF', 'finisher',
   [-0.89, -0.89, -0.81, -0.59, -0.45, -0.45, -0.34, -0.3, -0.3, -0.3],
   [0.7, 1.03, 1.04, 1.07, 1.05, 1.04, 1.07, 0.84, 0.84, 0.84]],
  ['ドリブラー系', 'DRI AGI TRP', 'cut_in hold_ball',
   [-0.76, -0.73, -0.47, -0.35, -0.31, -0.29, -0.2, -0.08, -0.08, -0.08],
   [0.63, 0.86, 0.94, 0.98, 0.96, 1, 0.96, 0.89, 0.89, 0.89]],
 ],
 AMW: [
  ['司令塔系', 'VIS DEC PAS LNG', 'playmaker switch_play',
   [-1.01, -1.24, -1.01, -0.94, -0.88, -0.9, -0.83, -0.69, -0.35, -0.35],
   [0.44, 0.62, 0.78, 0.81, 0.83, 0.77, 0.73, 0.74, 0.88, 0.88]],
  ['チャンスメーカー系', 'CRS PAS SET', 'link_up curve',
   [-0.89, -1.02, -0.78, -0.63, -0.53, -0.48, -0.49, -0.47, -0.36, -0.36],
   [0.51, 0.74, 0.93, 0.95, 0.98, 0.97, 0.89, 0.77, 0.78, 0.78]],
  ['突破系', 'DRI SPD ACC AGI', 'cut_in hold_ball',
   [-0.07, 0.26, 0.33, 0.75, 0.94, 1.17, 1.38, 1.47, 1.32, 1.32],
   [0.98, 1.22, 1.27, 1.39, 1.42, 1.44, 1.36, 1.36, 1.57, 1.57]],
  ['シャドー系', 'OFF SHT ANT', 'finisher second_ball run_behind',
   [-1.1, -1.37, -1.36, -1.25, -1.19, -1.14, -1.06, -1.09, -0.93, -0.93],
   [0.45, 0.65, 0.73, 0.85, 0.87, 0.88, 0.85, 0.85, 0.99, 0.99]],
 ],
 VO: [
  ['潰し屋系', 'TCK AGG STR', 'body_block',
   [1.78, 1.93, 1.64, 1.41, 1.2, 0.96, 0.84, 0.85, 0.74, 0.74],
   [1.03, 1.13, 1.18, 1.2, 1.17, 1.16, 1.18, 1.19, 1.03, 1.03]],
  ['アンカー系', 'POS MRK ANT CMP', 'press_resist',
   [-1.04, -1.27, -1.11, -1.11, -1, -0.92, -0.84, -0.55, -0.56, -0.56],
   [0.4, 0.6, 0.67, 0.71, 0.75, 0.72, 0.76, 0.85, 0.9, 0.9]],
  ['ダイナモ系', 'STM WRK ACC', 'second_ball',
   [2.05, 2.39, 2.14, 2.07, 1.79, 1.64, 1.44, 1.14, 1.3, 1.3],
   [1.18, 1.33, 1.3, 1.26, 1.37, 1.32, 1.33, 1.39, 1.14, 1.14]],
  ['展開系', 'PAS LNG VIS', 'long_feed switch_play playmaker',
   [-0.93, -1.07, -0.8, -0.72, -0.55, -0.42, -0.38, -0.36, -0.4, -0.4],
   [0.51, 0.67, 0.76, 0.78, 0.87, 0.91, 0.86, 0.74, 0.59, 0.59]],
 ],
 SB: [
  ['攻撃参加系', 'CRS DRI SPD OFF', 'overlap cut_in',
   [-0.61, -0.56, -0.4, -0.23, -0.03, 0.05, 0.11, 0.22, 0.39, 0.39],
   [0.45, 0.53, 0.57, 0.57, 0.6, 0.61, 0.63, 0.6, 0.61, 0.61]],
  ['守備専念系', 'TCK MRK POS', 'body_block',
   [-0.98, -1.14, -0.84, -0.71, -0.64, -0.56, -0.5, -0.48, -0.12, -0.12],
   [0.67, 0.91, 1.06, 1.08, 1.08, 1.07, 1.03, 1.22, 1.38, 1.38]],
 ],
 CB: [
  ['壁系', 'STR HED TCK JMP', 'body_block',
   [-0.39, -0.14, 0.16, 0.36, 0.61, 0.73, 0.84, 0.91, 0.91, 0.91],
   [0.84, 0.97, 1.15, 1.1, 1.07, 1.02, 1.07, 1.11, 1.11, 1.11]],
  ['カバーリング系', 'ANT POS SPD ACC', '',
   [-0.73, -0.62, -0.53, -0.34, -0.16, 0, 0.1, 0.25, 0.25, 0.25],
   [0.54, 0.72, 0.75, 0.8, 0.75, 0.74, 0.75, 0.76, 0.76, 0.76]],
  ['ビルドアップ系', 'PAS LNG TRP DEC', 'long_feed switch_play press_resist',
   [-1.07, -1.26, -1.08, -1.04, -0.97, -0.92, -0.81, -0.76, -0.76, -0.76],
   [0.4, 0.61, 0.71, 0.74, 0.75, 0.74, 0.76, 0.78, 0.78, 0.78]],
 ],
 GK: [
  ['シュートストッパー系', 'GKR GKC', '',
   [-0.14, 0.53, 1.24, 1.37, 1.4, 1.35, 1.49, 1.22, 1.22, 1.22],
   [0.92, 1.11, 1.13, 1.19, 1.24, 1.29, 1.3, 1.25, 1.25, 1.25]],
  ['飛び出し系', 'GK1 GKH', '',
   [-0.1, 0.51, 1.08, 1.11, 1.24, 1.31, 1.35, 1.33, 1.33, 1.33],
   [0.83, 1.12, 1.27, 1.07, 1.14, 1.16, 1.11, 0.96, 0.96, 0.96]],
  ['足元系', 'GKD PAS TRP', 'long_feed',
   [-0.76, -0.49, -0.05, -0.06, -0.07, -0.03, 0.16, 0.22, 0.22, 0.22],
   [0.43, 0.74, 0.81, 0.86, 0.83, 0.76, 0.79, 0.68, 0.68, 0.68]],
 ],
};
const mean = (p, keys) => keys.reduce((sum, k) => sum + p.play.ab[AB[k]], 0) / keys.length / 10;
const at = (row, x) => {
  const c = Math.max(KNOT_FROM, Math.min(KNOT_FROM + row.length - 1, x)), i = Math.min(row.length - 2, Math.floor(c - KNOT_FROM)), w = c - KNOT_FROM - i;
  return row[i] + (row[i + 1] - row[i]) * w;
};
// table を渡すと、系統の名前・能力・特性はそのままで基準値だけを差し替える（サクセスのクラブの選手）。
export function familyOf(player, table = FAMILIES) {
  const group = GROUP[primaryPosition(player)], all = mean(player, group === 'GK' ? ALL_KEYS : FIELD_KEYS), traits = player.play.traits || [];
  let best = null, top = -Infinity;
  for (const [name, keys, bonus, mu, sd] of table[group]) {
    const score = (mean(player, keys.split(' ')) - all - at(mu, all)) / at(sd, all) + (bonus.split(' ').some((t) => traits.includes(t)) ? TRAIT_BONUS : 0);
    if (score > top) { top = score; best = name; }
  }
  return best;
}
// 特別タイプ。上から順に1つ。条件はすべて「以上」で、持ち場（本職）は変わらないので、能力が下がらないかぎり一度満たせば外れない。
const field = (pos) => pos !== 'GK';
export const SPECIALS = [
  ['クラッキ', (p, pos) => field(pos) && mean(p, ['SHT', 'DRI', 'PAS', 'TRP', 'DEC', 'CMP']) >= 11 && roleScore(p) >= 120],
  ['守護神', (p, pos) => pos === 'GK' && mean(p, ['GKR', 'GKC', 'GK1', 'GKH']) >= 11.2],
  ['怪物', (p, pos) => field(pos) && mean(p, ['SPD', 'ACC', 'STR', 'JMP']) >= 13.2],
  ['ファンタジスタ', (p, pos) => ['CM', 'AM', 'LW', 'RW', 'FW'].includes(pos) && mean(p, ['DRI', 'TRP', 'PAS', 'VIS']) >= 11.5],
  ['闘将', (p, pos) => field(pos) && p.play.ab[AB.LDR] >= 140 && mean(p, ['LDR', 'CMP', 'WRK']) >= 12 && roleScore(p) >= 100],
];
export function specialOf(player) {
  const pos = primaryPosition(player);
  return SPECIALS.find(([, test]) => test(player, pos))?.[0] ?? null;
}
// 名乗る呼び名（特別タイプを優先）
export const nicknameOf = (player) => specialOf(player) ?? familyOf(player);

// 報告の時点の能力。報告より後に届いた週報・合宿の伸びを、新しい順に巻き戻す。
export function abilitiesAt(state, report, id) {
  const ab = state.persons[id].play.ab.slice(), at = state.inbox.findIndex((e) => e.id === report.id);
  if (at >= 0) for (let i = state.inbox.length - 1; i > at; i--) undo(ab, state.inbox[i], id);
  return ab;
}
function undo(ab, report, id) {
  if (report.kind === 'growth') for (const [pid, k, before] of report.params.changes || []) if (pid === id) ab[k] = before;
  if (report.kind === 'camp') for (const [k, gain] of report.params.gains?.[id] || []) ab[k] -= gain;
}
// その報告で初めて特別タイプになった選手 [{id, special}]。保存はしない。
// 週報・合宿は「伸びる前は特別タイプなし・後はあり」、入部は入った時点で特別タイプの新入生。
// 能力は下がらず本職も変わらないので、1人につき当てはまる報告は1つだけ。
export function newSpecials(state, report) {
  const p = report.params || {};
  // 週報が年の集計へ畳まれた年度の報告は、当時の能力に戻せないので出さない。
  if (state.archive?.records?.[`reports:${calendar(report.day).season}`]) return [];
  const ids = report.kind === 'growth' ? [...new Set((p.changes || []).map((c) => c[0]))] : report.kind === 'camp' ? p.players || [] : report.kind === 'generation' ? p.entrants || [] : [];
  return ids.flatMap((id) => {
    const player = state.persons[id];
    if (player?.status !== 'student') return []; // 卒業後は能力が別の仕組みで上下する
    const then = (ab) => ({ ...player, play: { ...player.play, ab } });
    const after = abilitiesAt(state, report, id), special = specialOf(then(after));
    if (!special) return [];
    if (report.kind !== 'generation') {
      const before = after.slice();
      undo(before, report, id);
      if (specialOf(then(before))) return [];
    }
    return [{ id, special }];
  });
}

// 相手校ごとの陣形・スタイル・指示。保存はしない（学校から毎回同じ値が出る＝決定論）。
// 実在校名の版は校名から決める（保存の種や学校IDの割り振りに依らず、どのゲームでも同じ学校は同じ戦い方）。それ以外は 種＋学校ID から。
// 相手の選手は試合のたびに陣形に合わせて作る（名簿が無い）ので、どの陣形でも11人＋控えがそろう。
import { hash4, hashStr } from '../engine/core/rng.js';
import { PURPOSE } from './rng.js';
import { FORMATIONS } from '../data/formations.js';
import { STYLES } from '../data/styles.js';
import { TACTICS, normTactics } from '../data/tactics.js';
import { profileOfState } from './seasonProfile.js';

// 陣形の基本の重み（標準に近い 4-4-2 が多め）。測定（能力同じ・標準の指示・4-4-2 に対する勝ち点率、150〜200試合）: 3-5-2 約64%・3-4-3 約60% と強めに出たので少なめにした（他は 44〜58%）。外すなら FORMATION_EXCLUDE へ（tools/schoolTactics.js）。
export const FORMATION_WEIGHT = { '4-4-2': 26, '4-3-3': 11, '4-2-3-1': 13, '3-5-2': 3, '4-4-1-1': 8, '4-1-4-1': 7, '4-3-1-2': 6, '3-4-3': 4, '3-4-2-1': 5, '5-3-2': 7, '5-4-1': 6 };
export const FORMATION_EXCLUDE = new Set(); // 測定で偏りが大きいと分かった陣形をここへ（候補から外す）
const STYLE_WEIGHT = { std: 40, hold: 25, direct: 35 };
// 校風（指示の味付け）。値は ±0.5。スタイルの指示に足して -1〜+1 に丸める。
const FLAVOR = [
  ['line', 0.5], ['line', -0.5], ['pressZone', 0.5], ['pressZone', -0.5], ['pressPower', 0.5], ['pressPower', -0.5],
  ['width', 0.5], ['width', -0.5], ['attack', 0.5], ['attack', -0.5], ['tempo', 0.5], ['tempo', -0.5],
  ['compact', 0.5], ['onLose', 0.5], ['onLose', -0.5], ['risk', 0.5], ['risk', -0.5],
];
const pick = (list, h) => { const total = list.reduce((n, [, w]) => n + w, 0); let r = h % total; for (const [v, w] of list) { if (r < w) return v; r -= w; } return list.at(-1)[0]; };
const keyOf = (state, school) => profileOfState(state).realSchools ? `real:${school.name}` : `${state.meta.seed}:${school.id}`;

export function schoolTactics(state, schoolId) {
  const school = state.schools[schoolId];
  if (!school) throw new Error('学校が見つかりません');
  const key = hashStr(keyOf(state, school)), power = Number.isFinite(school.power) ? school.power : 6;
  const strong = power >= 8, weak = power < 6, H = (n) => hash4(0, PURPOSE.schoolTactic, key, n);
  const fw = Object.entries(FORMATION_WEIGHT).filter(([f]) => FORMATIONS[f] && !FORMATION_EXCLUDE.has(f)).map(([f, w]) => [f,
    Math.round(w * 10 * (strong && ['4-3-3', '4-2-3-1', '3-4-2-1'].includes(f) ? 1.8 : 1) * (weak && ['5-4-1', '5-3-2', '4-4-2'].includes(f) ? 1.5 : 1) * (school.kind === 'private' && ['4-3-3', '4-2-3-1'].includes(f) ? 1.2 : 1))]);
  const formation = pick(fw, H(1));
  const style = pick(Object.entries(STYLE_WEIGHT).map(([k, w]) => [k, Math.round(w * 10 * (k === 'hold' && strong ? 1.6 : 1) * (k === 'direct' && weak ? 1.4 : 1))]), H(2));
  const tac = { ...STYLES[style].tac };
  const flavors = [];
  for (let n = 0; flavors.length < 2 && n < 12; n++) {
    const [k, v] = FLAVOR[H(10 + n) % FLAVOR.length];
    if (flavors.some(f => f[0] === k) || (STYLES[style].tac[k] ?? 0) * v < 0) continue; // スタイルの向きと逆は避ける
    flavors.push([k, v]); tac[k] = Math.max(-1, Math.min(1, (tac[k] ?? 0) + v));
  }
  const tactics = normTactics(tac);
  return { school: schoolId, formation, style, styleName: STYLES[style].name, tactics, notes: describeTactics(tactics) };
}
// 画面用: 標準から離れた指示を、大きい順に最大 max 件。例 { name:'ライン高さ', text:'高い', value:0.5 }
export function describeTactics(tactics, max = 4) {
  return TACTICS.filter(d => Math.abs(tactics[d.key] ?? 0) >= 0.4)
    .map(d => ({ key: d.key, name: d.name, text: tactics[d.key] > 0 ? d.hi : d.lo, value: tactics[d.key] }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || a.key.localeCompare(b.key)).slice(0, max);
}

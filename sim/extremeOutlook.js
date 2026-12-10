// スタメンを選ぶ段階での「連携の見込み」（SHO 2026-12-10）。戦術のスタメンと試合前のスタメンの両方がこの1つを呼ぶ。
// 実行と見込みは同じ式: 判定はエンジンの teamTier・combosAmong をそのまま呼び、基準は XT_TIERS を読む（数字を写さない）。
// 試合へ渡す値も prepareFriendly と同じ cohesionInput（丸め・省略の規則ごと）・playerTraits から作る。読むだけで状態は変えない。
//   C（特性の組）: 組の2人がともにスタメン11人にいれば「可」。1人が両方の特性を持っていても成立しない。
//   T（チーム連携）: 11人の連携の平均と能力の水準が届く段階（3=高・2=中・1=低・0=なし。E1 2026-12-11 に戦術理解から能力へ）。11人そろわないと 0。解禁前は 'locked'。
//   能力の水準は試合の入力と同じ能力（engineAbilities: 位置の適性・調子・疲労・下駄込み）から、エンジンの lineupLevel・tierOf で作る。
import { tierOf, lineupLevel, combosAmong, XT_TIERS } from '../engine/extreme.js';
import { NP } from '../engine/consts.js';
import { TRAIT_BIT } from '../data/traits.js';
import { COMBOS } from '../data/combos.js';
import { cohesionInput } from './cohesion.js';
import { playerTraits, engineAbilities, slotPositions } from './friendly.js';
import { fmgrBoostOf } from './playerMood.js';
import { extremeUnlock } from './matchSession.js';

export const OUTLOOK_TIERS = XT_TIERS;

// 戻り値 { ids: スタメン11枠の選手id（空き枠は null）, combos: [{ id, a, b, pairs: [[枠i, 枠j]…] }], tier: 0〜3 | 'locked', full, fam, link, abil }
//   pairs は図の枠番号（selection の 0〜10）。[特性 a の人, 特性 b の人]。fam・link は11人の平均、abil は能力の水準（11人そろわないときは null）。
//   fam は T の判定には使わない（表示の参考）
export function lineupOutlook(state, setup, day = state.clock.day) {
  const ids = Array.from({ length: 11 }, (_, s) => setup.selection?.[s] ?? null);
  const seats = [], trt = new Int32Array(NP), fam = new Float64Array(NP), lk = new Float64Array(NP * NP);
  const traits = ids.map((id) => (state.persons[id] ? new Set(playerTraits(state.persons[id])) : null));
  ids.forEach((id, s) => {
    if (!traits[s]) return;
    seats.push(s);
    for (const t of traits[s]) trt[s] |= TRAIT_BIT[t] || 0;
  });
  const full = seats.length === 11;
  // 試合の入力と同じ値（cohesionInput: 古いセーブは null＝fam 1・連携 0）
  const coh = cohesionInput(state, ids.filter((id, s) => traits[s]), setup.tactics);
  ids.forEach((id, s) => { fam[s] = traits[s] ? coh?.fam[id] ?? 1 : 0; });
  const at = new Map(ids.map((id, s) => [id, s]));
  for (const [a, b, v] of coh?.link ?? []) {
    const i = at.get(a), j = at.get(b);
    if (i === undefined || j === undefined || i === j) continue;
    lk[i * NP + j] = lk[j * NP + i] = v;
  }
  const m = { N: [], fam, lk, trt }; // エンジンの判定が読む項目だけ（チーム0・枠 s = 席 s）
  const ok = new Set(combosAmong(m, seats));
  const combos = COMBOS.filter((c) => ok.has(c.id)).map((c) => {
    const pairs = [];
    for (const i of seats) if (traits[i].has(c.a)) for (const j of seats) if (j !== i && traits[j].has(c.b)) pairs.push([i, j]);
    return { id: c.id, a: c.a, b: c.b, pairs };
  });
  let famAvg = null, linkAvg = null, abil = null;
  if (full) {
    famAvg = 0; linkAvg = 0;
    for (let s = 0; s < 11; s++) { famAvg += fam[s]; for (let u = s + 1; u < 11; u++) linkAvg += lk[s * NP + u]; }
    famAvg /= 11; linkAvg /= 55;
    const positions = slotPositions(setup.formation, setup.shape), boost = fmgrBoostOf(state); // prepareFriendly と同じ
    abil = lineupLevel(ids.map((id, s) => engineAbilities(state.persons[id], positions[s], boost)));
  }
  const tier = !extremeUnlock(day)[0] ? 'locked' : full ? tierOf(linkAvg, abil) : 0;
  return { ids, combos, tier, full, fam: famAvg, link: linkAvg, abil };
}

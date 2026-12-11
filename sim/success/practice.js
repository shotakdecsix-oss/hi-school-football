// 練習の設定と、意識・習得ゲージ・個人指示（設計書 4.1・6.2）。関数は元の状態を変えない。
import { INTENSITIES } from '../training.js';
import { normInstr } from '../friendly.js';
import { GAUGE_MAX, LEARN_MAX, SPARK, LV_MAX, LV_GAUGE } from './consts.js';
import { SCENES } from './scenes.js';
import { overall } from './player.js';
import { P, rand } from './rng.js';
import { ARC } from '../arc.js';

export const validPlan = (p) => !!p && Object.hasOwn(SCENES, p.scene) && Object.hasOwn(INTENSITIES, p.intensity);
// 今週以降の練習（場面1つと強度）。変えるまで毎週同じ。
export function setTraining(state, { scene, intensity = 'normal' }) {
  if (state.phase !== 'season' && state.phase !== 'camp') throw new Error('練習を決められる状態ではありません');
  if (!validPlan({ scene, intensity })) throw new Error('練習が不正です');
  return { ...structuredClone(state), plan: { scene, intensity } };
}
export const traitLevel = (hero, scene) => hero.traitLv?.[scene] ?? 1;
// 習得済みで、まだレベルが上がる特性か
export const levelable = (hero, scene) => hero.play.traits.includes(scene) && traitLevel(hero, scene) < LV_MAX;
// ゲージを足す（特性系だけ）。未習得は習得ゲージ（枠が一杯なら増えない）、習得済みはレベルのゲージ（最大レベルなら増えない）。第4回の練習の成果（+2）もこれを使う。
const learnable = (hero, scene) => SCENES[scene]?.kind === 'trait' && !hero.play.traits.includes(scene) && hero.play.traits.length < LEARN_MAX;
export function addGauge(hero, scene, n) {
  if (n <= 0) return; // 0 は書かない（保存の検査はゲージが1以上）
  if (levelable(hero, scene)) {
    hero.lvGauge ??= {};
    hero.lvGauge[scene] = Math.min(LV_GAUGE[traitLevel(hero, scene) - 1], (hero.lvGauge[scene] ?? 0) + n);
    return;
  }
  if (!learnable(hero, scene)) return;
  hero.gauge[scene] = Math.min(GAUGE_MAX, (hero.gauge[scene] ?? 0) + n);
}
// n 回目（1始まり）の特性の練習で、ひらめくか。1回目から数え直すので、状態は回数だけでよい
export function sparkHit(seed, n) {
  let miss = 0, hit = false;
  const chance = ARC.enabled ? SPARK.arcChance : SPARK.chance; // 続きものが on なら置き換えた確率（B79-A5a）
  for (let i = 1; i <= n; i++) {
    hit = miss >= SPARK.pity - 1 || rand(seed, P.spark, 'hero', i, 0, 9999) < chance;
    miss = hit ? 0 : miss + 1;
  }
  return hit;
}
// 特性の練習1週ぶん。base は以前なら毎週入っていた量。覚えられず、レベルも上がらない特性・0 の週は回数に数えない。hero は書き換える
export function drillTrait(hero, seed, scene, base) {
  if (base <= 0 || !learnable(hero, scene) && !levelable(hero, scene)) return;
  hero.traitDrills = (hero.traitDrills ?? 0) + 1;
  if (sparkHit(seed, hero.traitDrills)) addGauge(hero, scene, base * SPARK.mult);
}
// 試合に渡す特性: 習得済み（最大3）＋意識（特性系。残りの1枠）
export function matchTraits(hero) {
  const scene = hero.focus?.scene, learned = hero.play.traits;
  return SCENES[scene]?.kind === 'trait' && !learned.includes(scene) ? [...learned, scene] : [...learned];
}
// 個人指示の初期値（指示系の意識の間）。マンマークは相手の中心選手（フィールドで総合力が一番高い先発）。
export function defaultInstr(hero, opponentStarters) {
  const value = SCENES[hero.focus?.scene]?.instr;
  if (!value) return undefined;
  return value.mark ? { mark: centralSlot(opponentStarters) } : { ...value };
}
// 相手の中心選手の持ち場
export function centralSlot(starters) {
  let slot = 1;
  for (let i = 2; i < starters.length; i++) if (overall(starters[i]) > overall(starters[slot])) slot = i;
  return slot;
}
// 試合前に主人公が変えた個人指示。stay・shoot・free は -1・0・+1、mark は相手の持ち場 0〜10。
export function checkInstr(value) {
  if (value === null) return undefined;
  const ok = typeof value === 'object' && Object.entries(value).every(([k, v]) =>
    ['stay', 'shoot', 'free'].includes(k) ? [-1, 0, 1].includes(v) : k === 'mark' && Number.isInteger(v) && v >= 0 && v <= 10);
  if (!ok) throw new Error('個人指示が不正です');
  return normInstr(value);
}

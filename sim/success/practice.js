// 練習の設定と、意識・習得ゲージ・個人指示（設計書 4.1・6.2）。関数は元の状態を変えない。
import { INTENSITIES } from '../training.js';
import { normInstr } from '../friendly.js';
import { GAUGE_MAX, LEARN_MAX } from './consts.js';
import { SCENES } from './scenes.js';
import { overall } from './player.js';

export const validPlan = (p) => !!p && Object.hasOwn(SCENES, p.scene) && Object.hasOwn(INTENSITIES, p.intensity);
// 今週以降の練習（場面1つと強度）。変えるまで毎週同じ。
export function setTraining(state, { scene, intensity = 'normal' }) {
  if (state.phase !== 'season' && state.phase !== 'camp') throw new Error('練習を決められる状態ではありません');
  if (!validPlan({ scene, intensity })) throw new Error('練習が不正です');
  return { ...structuredClone(state), plan: { scene, intensity } };
}
// 習得ゲージを足す（特性系だけ。習得済み・枠が一杯なら増えない）。第4回の練習の成果（+2）もこれを使う。
export function addGauge(hero, scene, n) {
  if (SCENES[scene]?.kind !== 'trait' || hero.play.traits.includes(scene) || hero.play.traits.length >= LEARN_MAX) return;
  hero.gauge[scene] = Math.min(GAUGE_MAX, (hero.gauge[scene] ?? 0) + n);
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

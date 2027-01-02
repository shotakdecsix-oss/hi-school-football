// 今週の練習の画面のための計算（能力から練習を引く表・低い順・同じ位置の平均・伸びと疲労の見込み）。状態は変えず、保存も増やさない。
// 伸びと疲労は week.js の practiced と同じ関数を呼ぶ。けがの抽選は見込みに入れない。
import { AB, NAB } from '../../engine/abil.js';
import { injured } from '../injuries.js';
import { roleAbilityKeys } from '../players.js';
import { MATCH_OFFSET, TRAIN_DAYS } from './consts.js';
import { SCENES } from './scenes.js';
import { HERO_ID } from './player.js';
import { practiceDay, practiceDayOn, dayFatigue, weekBoost } from './week.js';

// 能力 → 重みのある練習（SCENES から作る）
export const ABILITY_SCENES = Object.fromEntries(Object.keys(AB).map((k) => [k, Object.values(SCENES).filter((s) => s.weights[k] > 0).map((s) => s.id)]));
export const trainable = (k) => ABILITY_SCENES[k].length > 0;

// 主人公だけを試合の前まで進めた見込み: points=能力ごとの成長の点、fatigue=試合前の疲労。
// 能力は 0 に置く（伸びしろ＝隠し値で見込みが変わらないように。練習どうしの比は同じ）。
export function forecast(state, sceneId, intensity) {
  const scene = SCENES[sceneId], { camp, boost } = weekBoost(state);
  const src = state.hero, hero = { ...src, points: Array(NAB).fill(0), play: { ...src.play, ab: Array(NAB).fill(0), cond: structuredClone(src.play.cond) } };
  const cond = hero.play.cond;
  for (let offset = 0; offset < MATCH_OFFSET; offset++) {
    const day = state.clock.day + offset;
    if (cond.injury && cond.injury.until <= day) cond.injury = null;
    const train = practiceDayOn(hero, offset, day);
    if (train) practiceDay(hero, scene, intensity, day, boost);
    cond.fatigue = dayFatigue(cond.fatigue, train, scene.load, intensity, camp?.fatigue ?? 1);
  }
  return { points: hero.points, fatigue: cond.fatigue };
}

// 能力 k に効く練習を、伸びる順に。pin（監督が求める練習）があれば先頭。rows の points は能力 k の見込み
export function rankScenes(state, k, intensity, { limit = 3, pin = null } = {}) {
  const row = (id) => ({ id, points: forecast(state, id, intensity).points[AB[k]], weight: SCENES[id].weights[k] ?? 0 });
  const list = ABILITY_SCENES[k].map(row).sort((a, b) => b.points - a.points || b.weight - a.weight);
  return (pin ? [row(pin), ...list.filter((r) => r.id !== pin)] : list).slice(0, limit);
}
// その練習で伸びる能力を重みの順に（skip を除く）
export const otherAbilities = (sceneId, skip = null, limit = 2) =>
  Object.entries(SCENES[sceneId].weights).filter(([k]) => k !== skip).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k]) => k);

// 同じ位置の仲間の平均（いなければ null）
export function positionAverage(state, k) {
  const mates = (state.club?.players ?? []).filter((p) => p.id !== HERO_ID && p.play.mainPosition === state.hero.play.mainPosition);
  return mates.length ? mates.reduce((n, p) => n + p.play.ab[AB[k]], 0) / mates.length : null;
}
// 「伸ばすべき」: 主な位置に大事な能力を低い順に。効く練習が無い能力は選べない（disabled）
export const neededAbilities = (state) => roleAbilityKeys(state.hero.play.mainPosition)
  .map((k) => ({ key: k, value: state.hero.play.ab[AB[k]], average: positionAverage(state, k), disabled: !trainable(k) }))
  .sort((a, b) => a.value - b.value);
export const firstNeeded = (state) => neededAbilities(state).find((r) => !r.disabled).key;

// この週の練習日が全部離脱に重なるか
export const allOut = (state) => TRAIN_DAYS.every((offset) => injured(state.hero, state.clock.day + offset));

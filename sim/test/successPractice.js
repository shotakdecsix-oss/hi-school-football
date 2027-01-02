// 今週の練習の画面の計算（sim/success/practiceGuide.js）: 疲労と伸びの順の見込みが、実際に1週進めた結果と一致する。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSuccess } from '../success/state.js';
import { practiced } from '../success/week.js';
import { AB } from '../../engine/abil.js';
import { SCENES } from '../success/scenes.js';
import { INTENSITIES } from '../training.js';
import { injured } from '../injuries.js';
import { HERO_ID, HERO_POSITIONS } from '../success/player.js';
import { squad } from '../success/fixture.js';
import { forecast, rankScenes, neededAbilities, firstNeeded, ABILITY_SCENES, trainable, allOut } from '../success/practiceGuide.js';
import { joinClub } from './successJoin.js';

async function test(name, fn) { await fn(); console.log(`OK successPractice: ${name}`); }
const joined = (seed, options) => { const s = newSuccess(seed, options); return joinClub(s, s.offers[0].id); };
const base = joined(1);
const withFatigue = (state, fatigue) => { const s = structuredClone(state); s.hero.play.cond.fatigue = fatigue; return s; };
// 実際の計算で試合前まで。けがの抽選で主人公が離脱した週は null（見込みは離脱なしの値）
function real(state, scene, intensity) {
  const next = practiced({ ...state, plan: { scene, intensity } }), hero = squad(next).find((p) => p.id === HERO_ID);
  return injured(hero, state.clock.day + 5) || injured(hero, state.clock.day) ? null : hero;
}
// 同じ状態で練習と強度を変えて、けがの無い週になる種を選ぶ（種を変えても主人公の伸びの式は同じ）
function noHurt(state, scene, intensity) {
  for (let seed = state.seed; seed < state.seed + 50; seed++) {
    const s = { ...state, seed }, hero = real(s, scene, intensity);
    if (hero) return { s, hero };
  }
  throw new Error('けがの無い週がありません');
}

await test('疲労の見込みは、離脱なしの試合前の疲労と一致（17種×強さ3×疲労0・30・60）', () => {
  assert.equal(Object.keys(SCENES).length, 17);
  for (const fatigue of [0, 30, 60]) for (const scene of Object.keys(SCENES)) for (const intensity of Object.keys(INTENSITIES)) {
    const { s, hero } = noHurt(withFatigue(base, fatigue), scene, intensity);
    assert.equal(forecast(s, scene, intensity).fatigue, hero.play.cond.fatigue, `${scene} ${intensity} ${fatigue}`);
  }
});
await test('効く練習の順は、実際に1週進めたときのその能力の伸びの順と一致（全能力）', () => {
  for (const fatigue of [0, 60]) for (const intensity of Object.keys(INTENSITIES)) {
    const s = withFatigue(base, fatigue);
    const points = (scene, k) => {
      const { s: used } = noHurt(s, scene, intensity), next = practiced({ ...used, plan: { scene, intensity } });
      return next.hero.points[AB[k]];
    };
    for (const k of Object.keys(ABILITY_SCENES).filter(trainable)) {
      const rows = rankScenes(s, k, intensity, { limit: 17 });
      assert.deepEqual(rows.map((r) => r.id).sort(), [...ABILITY_SCENES[k]].sort());
      const actual = rows.map((r) => points(r.id, k));
      assert.deepEqual(actual, [...actual].sort((a, b) => b - a), `${k} ${intensity} ${fatigue}`);
    }
  }
});
await test('9つの位置で、最初に選ぶ能力に効く練習がある（低い順。練習の無い能力は選ばない）', () => {
  assert.equal(HERO_POSITIONS.length, 9);
  for (const position of HERO_POSITIONS) for (let seed = 1; seed <= 20; seed++) {
    const s = joined(seed, { position }), list = neededAbilities(s), first = firstNeeded(s);
    assert.ok(rankScenes(s, first, 'normal').length >= 1, `${position} ${first}`);
    assert.deepEqual(list.map((r) => r.value), list.map((r) => r.value).sort((a, b) => a - b));
    assert.ok(list.every((r) => r.disabled === ['HED', 'JMP'].includes(r.key)));
  }
  assert.deepEqual([trainable('HED'), trainable('JMP')], [false, false]);
});
await test('監督が求める練習は先頭。見込みは状態を変えない。離脱の判定', () => {
  const before = JSON.stringify(base);
  assert.equal(rankScenes(base, 'PAS', 'normal', { pin: 'clutch' })[0].id, 'clutch');
  assert.equal(JSON.stringify(base), before);
  const out = (days) => { const s = structuredClone(base); s.hero.play.cond.injury = { kind: 'sprain', until: s.clock.day + days }; return allOut(s); };
  assert.deepEqual([allOut(base), out(4), out(5)], [false, false, true]);
});

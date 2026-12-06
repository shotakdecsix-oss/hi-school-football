// サクセス B63: 疲労の釣り合い。先発（毎週90分）でも、軽めは全場面で、通常は負荷6の場面まで、毎週積み上がらない。強めは積み上がる（意図どおり）。
import assert from 'node:assert/strict';
import { newSuccess, joinClub } from '../success/state.js';
import { practiced, finishWeek } from '../success/week.js';
import { squad } from '../success/fixture.js';
import { HERO_ID } from '../success/player.js';
import { SCENES } from '../success/scenes.js';

async function test(name, fn) { await fn(); console.log(`OK successFatigue: ${name}`); }
const s0 = newSuccess(1), joined = joinClub(s0, s0.offers[0].id);
// 毎週、主人公と先発の仲間（最初の1人）が90分、ほかは出ない。weeks 週後の主人公・仲間の週頭の疲労
function settle(scene, intensity, weeks = 10) {
  let s = structuredClone(joined); s.phase = 'season'; s.camp = null; s.plan = { scene, intensity };
  const mate = squad(s).find((p) => p.id !== HERO_ID).id;
  for (let w = 0; w < weeks; w++) {
    const n = practiced(s);
    finishWeek(n, { simple: true, minutes: Object.fromEntries(squad(n).map((p) => [p.id, p.id === HERO_ID || p.id === mate ? 90 : 0])) }, null, null);
    n.clock.day += 7; n.round++; s = n;
  }
  const f = (id) => squad(s).find((p) => p.id === id).play.cond.fatigue;
  return { hero: f(HERO_ID), mate: f(mate) };
}

await test('軽めは全場面で、先発でも週頭の疲労が低いまま（30以下）', () => {
  for (const id of Object.keys(SCENES)) assert.ok(settle(id, 'light').hero <= 30, `${id} light`);
});
await test('通常は負荷6までの場面で積み上がらない（30以下）。仲間の先発も同じ', () => {
  for (const s of Object.values(SCENES).filter((x) => x.load <= 6)) { const r = settle(s.id, 'normal'); assert.ok(r.hero <= 30 && r.mate <= 30, `${s.id} normal ${JSON.stringify(r)}`); }
});
await test('強めは先発だと積み上がる（意図どおり。40以上）', () => {
  assert.ok(settle('long_shot', 'hard').hero >= 40);
});

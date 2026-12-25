// 体力系の練習（フィジカル・走り込み）では戦術の浸透を上げない。連携は今までどおり（SHO 2026-12-22）
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers } from '../players.js';
import { trainCohesion, currentTactics, styleWeights, mainStyle, FAM_NEW, K_FAM, K_LINK, FAM_RATE } from '../cohesion.js';
import { processTrainingDay, changeWeek, menuForDay, sessions, MENUS } from '../training.js';

const s0 = newGame(4), ids = ownPlayers(s0).slice(0, 2).map(p => p.id), main = mainStyle(styleWeights(currentTactics(s0)));
const r4 = x => Math.round(x * 1e4) / 1e4, mult = s0.persons[ids[0]].grade === s0.persons[ids[1]].grade ? K_LINK.same : K_LINK.mixed;
const day = (am, pm, start = .6) => {
  const s = structuredClone(s0); s.club.cohesion = { fam: { [main]: Object.fromEntries(ids.map(id => [id, start])) }, link: {} };
  trainCohesion(s, [{ menu: am }, { menu: pm }], ids);
  return { fam: s.club.cohesion.fam[main][ids[0]], link: Object.values(s.club.cohesion.link)[0] ?? 0 };
};
const famK = m => ({ tactics: K_FAM.tactics, scrimmage: K_FAM.scrimmage, rest: 0, physical: 0, running: 0 })[m] ?? K_FAM.other;
const linkK = m => m === 'rest' ? 0 : K_LINK[m] ?? K_LINK.other;
// 全メニューの午前×午後: 体力系のコマだけ浸透 0。ほかのメニューと連携は元の式のまま
const menus = Object.keys(MENUS).filter(m => m !== 'manager');
for (const am of menus) for (const pm of menus) {
  const got = day(am, pm), f = famK(am) + famK(pm), l = r4((linkK(am) + linkK(pm)) * mult);
  assert.equal(got.fam, f ? r4(.6 + f * FAM_RATE * .4) : .6, `浸透 ${am}/${pm}`);
  assert.equal(got.link, l < .0005 ? 0 : l, `連携 ${am}/${pm}`);
}
assert.equal(day('physical', 'running').fam, .6);
assert.equal(day('physical', 'tactics').fam, day('rest', 'tactics').fam, '午前だけ体力系なら午後の分だけ伸びる');
assert.equal(day('tactics', 'running').fam, day('tactics', 'rest').fam);
assert.ok(day('physical', 'running').link > 0, '連携は伸びる');

// マネージャーおすすめ（体力）: 中身がフィジカル・走り込みの日は、直接選んだときと同じく伸びない
{
  const e = { menu: 'manager', intensity: 'normal', theme: 'physical' };
  let s = changeWeek(newGame(4), Array(7).fill({ ...e, pm: e })), days = 0;
  s.club.cohesion = { fam: {}, link: {} };
  for (let d = 0; d < 14; d++) {
    const picked = sessions(menuForDay(s, d)).map(p => p.menu), before = JSON.stringify(s.club.cohesion.fam), link = Object.keys(s.club.cohesion.link).length;
    s.clock.day = d + 1; processTrainingDay(s, d);
    if (!picked.every(m => m === 'physical' || m === 'running')) { assert.ok(picked.every(m => m === 'rest'), `試合の無い週は体力系か休養: ${picked}`); continue; }
    days++;
    assert.equal(JSON.stringify(s.club.cohesion.fam), before, 'おすすめの体力系でも浸透は上がらない');
    assert.ok(Object.keys(s.club.cohesion.link).length >= link);
  }
  assert.ok(days >= 4, `おすすめで体力系の日がある: ${days}`);
  assert.ok(Object.keys(s.club.cohesion.link).length > 0);
  for (const id of ids) assert.equal(s.club.cohesion.fam[main]?.[id] ?? FAM_NEW, FAM_NEW);
}
console.log('OK 体力系の練習は戦術の浸透 0（片方だけ・おすすめ経由も）・連携とほかの練習は元のまま');

// B107: 大学サッカー経由の伸び（UNIV.GROWTH）とプロ入りの確率表（UNIV.PRO）。状態を直接作る。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, roleScore } from '../players.js';
import { startAlumni, advanceAlumni, univProChance, UNIV } from '../careers.js';

// 1. 確率表の境目と間の直線
for (const [x, y] of [[0, 0], [91.9, 0], [92, 0], [95, 1.5], [98, 3], [105, 10], [112, 30], [116, 47.5], [120, 65], [130, 90], [200, 90]]) assert.ok(Math.abs(univProChance(x) - y) < 1e-9, `${x}: ${univProChance(x)}`);
for (let x = 80; x < 140; x += .5) assert.ok(univProChance(x + .5) >= univProChance(x));
assert.equal(UNIV.GROWTH, .6);

const base = newGame(62, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
// 能力100・上限160の選手を、指定の進路で卒業させて years 年進める
const run = (role, years, seed = 1, ab = 100) => {
  const s = structuredClone(base), p = ownPlayers(s)[0];
  s.meta.seed = seed; p.play.ab = p.play.ab.map(() => ab); p.play.development.ceiling = p.play.ab.map(() => Math.max(ab, 160));
  startAlumni(s, p, 2026); const a = s.archive.alumni[p.id];
  a.grad.role = a.cur.role = role; a.cur.lv = role === 'professionalFootball' ? 1 : 0;
  p.status = 'graduate'; p.school = null; p.grade = null;
  for (let y = 2027; y < 2027 + years; y++) advanceAlumni(s, y);
  return { score: roleScore(p), a };
};
// 2. 19歳の伸び: 大学は他の経路の 0.6 倍（差60の28%＝16.8 → 約10）。社会人・高卒プロは従来どおり
const univ = run('universityFootball', 1).score - 100, comm = run('communityFootball', 1).score - 100, pro = run('professionalFootball', 1).score - 100;
assert.ok(Math.abs(univ - 10) <= 1, `大学 ${univ}`); assert.ok(Math.abs(comm - 17) <= 1, `社会人 ${comm}`); assert.ok(pro >= comm, `プロ ${pro}`);
// 3. 22歳: 表の下限より下はプロにならず就職・追跡終了。高い総合でも全員はプロにならない
const results = (ab) => Array.from({ length: 200 }, (_, i) => run('universityFootball', 4, i + 1, ab).a);
for (const a of results(40).slice(0, 20)) { assert.ok(a.log.at(-1)[1] === 0); }
const high = results(150), turned = high.filter(a => a.log.at(-1)[4] === 'turnpro').length;
assert.ok(turned > 150 && turned < 200, `総合15のプロ ${turned}/200`);
assert.ok(high.every(a => a.log.at(-1)[4] === 'turnpro' || a.log.at(-1)[4] === 'work' && a.end === 2030));
console.log('OK B107 大学からのプロ入り（確率表・伸び0.6倍）');

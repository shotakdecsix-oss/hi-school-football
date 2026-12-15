// B23 H-1: 日本代表だった年の能力の最高（alumni[id].peak）。状態を直接作る。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, roleScore } from '../players.js';
import { startAlumni, advanceAlumni } from '../careers.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';
import { seedWhere } from './seedSearch.js';

const base = newGame(62, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
const graduate = seed => {
  const s = structuredClone(base), p = ownPlayers(s)[0];
  s.meta.seed = seed;
  p.play.ab = p.play.ab.map(v => Math.min(200, Math.round(v * 3))); p.pers.amb = 90; p.play.development.ceiling = p.play.ab.map(v => Math.min(200, v + 40));
  startAlumni(s, p, 2026);
  p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role: s.archive.alumni[p.id].grad.role };
  s.schools[s.ownSchool].roster = s.schools[s.ownSchool].roster.filter(i => i !== p.id);
  return { s, p, a: s.archive.alumni[p.id] };
};
const YEARS = Array.from({ length: 22 }, (_, i) => 2027 + i);
const seed = seedWhere(1, n => { const g = graduate(n); for (const y of YEARS) advanceAlumni(g.s, y); return g.a.log.filter(l => l[2]).length >= 2; }, { max: 300, label: '2年以上の日本代表' });

// 1. 代表の年だけ記録し、総合力が超えたときだけ上書きする
{
  const { s, p, a } = graduate(seed);
  let best;
  for (const y of YEARS) {
    advanceAlumni(s, y);
    const l = a.log.at(-1);
    if (l[0] === y && l[2] && (!best || l[3] > best.score)) best = { year: y, age: 18 + y - 2026, score: l[3], ab: [...p.play.ab] };
    assert.deepEqual(a.peak, best);
  }
  assert.ok(best); assert.equal(best.score, Math.round(roleScore({ ...p, play: { ...p.play, ab: best.ab } }) * 10) / 10);
  assert.deepEqual(checkState(s), []); assert.deepEqual(deserialize(serialize(s)), s);
  // 2. peak の無い古いセーブは読める。おかしい形は弾く
  const chk = peak => { const t = structuredClone(s); if (peak === undefined) delete t.archive.alumni[p.id].peak; else t.archive.alumni[p.id].peak = peak; return checkState(t); };
  assert.deepEqual(chk(undefined), []);
  for (const bad of [null, {}, { ...best, ab: [1] }, { ...best, age: best.age + 1 }, { ...best, year: 2026, age: 18 }, { ...best, score: 'x' }]) assert.notDeepEqual(chk(bad), []);
}
// 3. peak の有無で進路・代表選出・出来事は変わらない
{
  const x = graduate(seed), y = graduate(seed);
  for (const year of YEARS) {
    y.a.peak = { year, age: 18 + year - 2026, score: 999, ab: [...y.p.play.ab] };
    assert.deepEqual(advanceAlumni(x.s, year), advanceAlumni(y.s, year));
  }
  assert.deepEqual(x.a.log, y.a.log); assert.deepEqual(x.a.cur, y.a.cur); assert.deepEqual(x.p.play.ab, y.p.play.ab);
}
console.log('OK 代表時の能力（peak）');

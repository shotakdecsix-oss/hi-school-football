// B69 段階1.5: 大学・社会人経由のプロ入りの年の能力の記録（alumni[id].pro）。状態を直接作る。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers } from '../players.js';
import { startAlumni, advanceAlumni } from '../careers.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';
import { seedWhere } from './seedSearch.js';

const base = newGame(62, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
// 能力の高い選手を卒業させる。amb が低ければ大学サッカー、高ければ高卒プロ
const graduate = (amb, seed = base.meta.seed) => {
  const s = structuredClone(base), p = ownPlayers(s)[0];
  s.meta.seed = seed;
  p.play.ab = p.play.ab.map(v => Math.min(200, Math.round(v * 3))); p.pers.amb = amb; p.play.development.ceiling = p.play.ab.map(v => Math.min(200, v + 40));
  startAlumni(s, p, 2026);
  p.status = 'graduate'; p.school = null; p.grade = null; p.life.now = { kind: 'graduate', org: null, role: s.archive.alumni[p.id].grad.role };
  s.schools[s.ownSchool].roster = s.schools[s.ownSchool].roster.filter(i => i !== p.id);
  return { s, p, a: s.archive.alumni[p.id] };
};
const advance = (s, from, to) => { for (let y = from; y <= to; y++) advanceAlumni(s, y); };

// 大学経由のプロ入りは確率（B107）なので、起きる種を探して使う
const proSeed = seedWhere(1, seed => { const g = graduate(10, seed); advance(g.s, 2027, 2030); return g.a.log.at(-1)[4] === 'turnpro'; }, { max: 200, label: '大学からのプロ入り' });
// 1. 大学経由: 22歳の年に記録（その年の成長後の能力の複製）。それまでは無く、後の年度で変わらない
{
  const { s, p, a } = graduate(10, proSeed);
  assert.equal(a.grad.role, 'universityFootball');
  advance(s, 2027, 2029); assert.equal(a.pro, undefined);
  advance(s, 2030, 2030);
  assert.equal(a.log.at(-1)[4], 'turnpro');
  assert.deepEqual(a.pro, { year: 2030, age: 22, ab: p.play.ab }); assert.notEqual(a.pro.ab, p.play.ab);
  const at = structuredClone(a.pro);
  advance(s, 2031, 2045); assert.deepEqual(a.pro, at); assert.notDeepEqual(p.play.ab, at.ab);
  assert.deepEqual(checkState(s), []); assert.deepEqual(deserialize(serialize(s)), s);
}
// 2. 社会人経由: プロ入りは抽選なので、起きる種を探す
{
  let found;
  for (let seed = 1; seed <= 200 && !found; seed++) {
    const g = graduate(10, seed); g.a.grad.role = g.a.cur.role = 'communityFootball';
    advance(g.s, 2027, 2030);
    if (g.a.log.at(-1)[4] === 'turnpro') found = g; else assert.equal(g.a.pro, undefined);
  }
  assert.ok(found, '社会人からのプロ入りが起きない');
  assert.deepEqual(found.a.pro, { year: 2030, age: 22, ab: found.p.play.ab }); assert.deepEqual(checkState(found.s), []);
}
// 3. 高卒プロには付かない
{
  const { s, a } = graduate(90);
  assert.equal(a.grad.role, 'professionalFootball');
  advance(s, 2027, 2040); assert.equal(a.pro, undefined); assert.deepEqual(checkState(s), []);
}
// 4. 無くてもよい（記録を足す前のセーブ）。あれば形を検査
{
  const { s, p, a } = graduate(10, proSeed);
  advance(s, 2027, 2030);
  const chk = pro => { const t = structuredClone(s); if (pro === undefined) delete t.archive.alumni[p.id].pro; else t.archive.alumni[p.id].pro = pro; return checkState(t); };
  const ok = a.pro;
  assert.deepEqual(chk(undefined), []); assert.deepEqual(chk(ok), []);
  const old = structuredClone(s); delete old.archive.alumni[p.id].pro; delete old.archive.alumni[p.id].grad.ab;
  assert.deepEqual(deserialize(serialize(old)), old);
  const full = v => Array(32).fill(v);
  for (const bad of [null, {}, { ...ok, year: 2026 }, { ...ok, year: 2030.5 }, { ...ok, age: 23 }, { ...ok, age: undefined }, { ...ok, ab: undefined },
    { ...ok, ab: full(9) }, { ...ok, ab: full(201) }, { ...ok, ab: full(50.5) }, { ...ok, ab: Array(31).fill(50) }]) assert.notDeepEqual(chk(bad), [], JSON.stringify(bad));
}
console.log('OK 経由組のプロ入りの年の能力の記録（B69 段階1.5）');

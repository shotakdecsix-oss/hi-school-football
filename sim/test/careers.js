import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, roleScore } from '../players.js';
import { nationalRank, graduateRole, startAlumni, advanceAlumni, PRO_SLOTS, LEVELS, destinationOf } from '../careers.js';
import { checkState } from '../check.js';

// 全国順位: 総合力が高いほど上位・境目は高校レベル基準（S=105 で約60位）
assert.ok(nationalRank(150) === 1 && nationalRank(105) <= 62 && nationalRank(105) >= 58);
assert.ok(nationalRank(92) > 800 && nationalRank(92) < 1200);
for (let x = 20; x < 150; x += 5) assert.ok(nationalRank(x + 5) <= nationalRank(x));
// 進路: 上位60位以内で向上心があればプロ・順位が下がると大学サッカー・社会人・進学/就職
const st = newGame(3, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' }), p0 = ownPlayers(st)[0];
const scaled = (p, factor) => { const q = structuredClone(p); q.play.ab = q.play.ab.map(v => Math.min(200, Math.round(v * factor))); q.pers.amb = 80; return q; };
const role = f => graduateRole(scaled(p0, f)).role;
assert.equal(role(3), 'professionalFootball'); assert.ok(['universityFootball', 'communityFootball', 'university', 'vocational', 'employment'].includes(role(.3)));
const low = scaled(p0, .2); assert.ok(['university', 'vocational', 'employment'].includes(graduateRole(low).role));
const shy = scaled(p0, 3); shy.pers.amb = 10; assert.equal(graduateRole(shy).role, 'universityFootball'); // 向上心が低いと上位でもプロへ進まない
// キャリアの追跡: プロ（J3〜）に入った選手が毎年進む。強い選手は上がり、通知（alumni）が入る
const s = structuredClone(st), p = ownPlayers(s).find(q => q.play.mainPosition !== 'GK' && true) || ownPlayers(s)[0];
p.play.ab = p.play.ab.map(v => Math.min(200, Math.round(v * 2.2))); p.pers.amb = 90; p.play.development.ceiling = p.play.ab.map(v => Math.min(200, v + 40));
assert.equal(startAlumni(s, p, 2026), 'professionalFootball'); p.status = 'graduate'; p.school = null; p.grade = null; s.schools[s.ownSchool].roster = s.schools[s.ownSchool].roster.filter(i => i !== p.id); p.life.now = { kind: 'graduate', org: null, role: 'professionalFootball' };
const a = s.archive.alumni[p.id]; assert.ok(a.cur.lv >= 1 && a.grad.nr <= PRO_SLOTS);
const lvs = [a.cur.lv];
for (let y = 2027; y <= 2050 && a.end === undefined; y++) { advanceAlumni(s, y); lvs.push(a.cur.lv); }
assert.ok(Math.max(...lvs) > lvs[0], `昇格なし ${lvs}`); assert.ok(a.end !== undefined && a.log.at(-1)[4] === 'retire', `引退 ${a.end}`);
assert.ok(a.log.every(l => l[1] >= 0 && l[1] <= 6) && LEVELS.length === 7);
assert.ok(s.inbox.some(e => e.kind === 'alumni')); assert.deepEqual(checkState(s), []);
// 就職・進学は追跡しない
const t = structuredClone(st), w = ownPlayers(t)[1]; w.play.ab = w.play.ab.map(() => 15); w.pers.amb = 10; w.pers.acad = 10;
assert.equal(startAlumni(t, w, 2026), 'employment'); const before = t.archive.alumni[w.id].cur.score; advanceAlumni(t, 2027); assert.equal(t.archive.alumni[w.id].cur.score, before); assert.equal(t.archive.alumni[w.id].cur.age, 19);
// 進路先の実在名: 段階ごとのプールから決まり、同じ段階の間は変わらず、就職・引退は空
assert.ok(destinationOf(s, p.id, 2026) && !destinationOf(s, p.id, 2999)); const stint = new Map();
for (const l of a.log) { const d = destinationOf(s, p.id, l[0]); if (l[4] === 'retire') assert.equal(d, ''); else { assert.ok(d); if (stint.has(l[1]) && a.log.filter(m => m[1] === l[1]).length === a.log.length) assert.equal(d, stint.get(l[1])); stint.set(l[1], d); } }
assert.equal(destinationOf(t, w.id, 2026), '');
console.log('OK 卒業生の進路（全国順位）とキャリアの追跡');

// 警告の累積と出場停止（sim/suspensions.js）
{
  const { ownCards, recordDiscipline, banOf, yellowsOf, resetDiscipline } = await import('../suspensions.js');
  const { eligibleFor } = await import('../competitions.js');
  const u = structuredClone(st), ids = ownPlayers(u).map(q => q.id), comp = { id: 'cup1', code: 'cup' }, fx = { id: 'x', comp: comp.id, day: u.clock.day }; u.comps[comp.id] = comp;
  const input = { teams: [{ players: ids.slice(0, 11).map(id => ({ id })), bench: ids.slice(11, 14).map(id => ({ id })) }, { players: [], bench: [] }] };
  const ev = (t, kind, team, slot, k) => [t, kind, team, slot, k, 1];
  // 交代で入った選手のカードは、そのときそのスロットにいる選手で数える。相手チーム（team 1）は数えない
  assert.deepEqual(ownCards(input, [[10, 14, 0, 3, 1], [20, 10, 0, 3, 0, 1], [30, 14, 0, 3, 1], [40, 14, 1, 11, 1]]), [{ id: ids[3], kind: 1 }, { id: ids[11], kind: 1 }]);
  recordDiscipline(u, fx, input, [[10, 14, 0, 3, 1]]); assert.equal(yellowsOf(u, ids[3], comp.id), 1); assert.equal(banOf(u, ids[3], comp.id), null);
  recordDiscipline(u, fx, input, [[10, 14, 0, 3, 1], [20, 14, 0, 5, 2]]); // 2枚目の累積で停止・退場でも停止
  assert.equal(banOf(u, ids[3], comp.id).why, 'yellow'); assert.equal(banOf(u, ids[5], comp.id).why, 'red'); assert.equal(yellowsOf(u, ids[3], comp.id), 0);
  assert.ok(u.inbox.some(e => e.kind === 'suspension' && e.params.items.length === 2));
  const eligible = eligibleFor(u, fx); assert.equal(eligible(u.persons[ids[3]]), false); assert.equal(eligible(u.persons[ids[4]]), true);
  delete u.comps[comp.id]; assert.deepEqual(checkState(u), []); u.comps[comp.id] = comp; // 保存・読み込みの検査も通る
  recordDiscipline(u, fx, input, []); assert.equal(banOf(u, ids[3]), null); assert.equal(banOf(u, ids[5]), null); // 次の試合で停止を消化
  recordDiscipline(u, fx, input, [[10, 14, 0, 6, 1]]); resetDiscipline(u); assert.equal(yellowsOf(u, ids[6], comp.id), 0);
  console.log('OK 警告の累積・出場停止');
}

// 戦術浸透・連携の育成（sim/cohesion.js）
{
  const { famOf, linkOf, trainCohesion, matchCohesion, decayCohesion, cohesionInput, validCohesion, styleWeights, FAM_START, FAM_NEW } = await import('../cohesion.js');
  const c = structuredClone(st), ids = ownPlayers(c).map(q => q.id), key = {}, other = { line: .5, pressZone: 1, pressPower: 1, compact: 1, onLose: 1, onWin: .5, tempo: .5, risk: -.5 }; // バランス・ゲーゲンプレス
  c.club.tactics = [{ id: 'base', shape: { def: '4-4-2' }, team: key }]; c.club.lineup.tactic = 'base';
  assert.ok(c.club.cohesion && validCohesion(c.club.cohesion));
  // 最初に使う陣形は全員が高い値から、別の陣形・新入生は低い値から
  trainCohesion(c, [{ menu: 'tactics' }, { menu: 'tactics' }], ids.slice(0, 11)); assert.equal(famOf(c, ids[0], key) > FAM_START, true); assert.equal(famOf(c, ids[0], other), FAM_NEW);
  const before = famOf(c, ids[0], key), b2 = linkOf(c, ids[0], ids[1]); assert.ok(b2 > 0);
  trainCohesion(c, [{ menu: 'rest' }, { menu: 'match' }], ids); assert.equal(famOf(c, ids[0], key), before); // 休み・試合日は変わらない
  trainCohesion(c, [{ menu: 'scrimmage' }, { menu: 'tactics' }], ids.slice(0, 11)); assert.ok(famOf(c, ids[0], key) > before && linkOf(c, ids[0], ids[1]) > b2);
  // 試合: 出た時間に応じて伸び、同時に出た2人の連携が伸びる。出なかった選手は変わらない
  const app = new Map([[ids[0], { ticks: 108000 }], [ids[1], { ticks: 54000 }]]), l0 = linkOf(c, ids[0], ids[1]), f0 = famOf(c, ids[1], key);
  matchCohesion(c, app, styleWeights(key)); assert.ok(linkOf(c, ids[0], ids[1]) > l0 && famOf(c, ids[1], key) > f0 && famOf(c, ids[0], key) <= 1);
  // 同学年のほうが連携が速く伸びる
  const mate = ids.find(i => i !== ids[0] && c.persons[i].grade === c.persons[ids[0]].grade), diff = ids.find(i => c.persons[i].grade !== c.persons[ids[0]].grade);
  if (mate && diff) { const d = structuredClone(c); d.club.cohesion.link = {}; trainCohesion(d, [{ menu: 'tactics' }, { menu: 'tactics' }], [ids[0], mate, diff]); assert.ok(linkOf(d, ids[0], mate) > linkOf(d, ids[0], diff)); }
  // 毎週の減衰: 使わない陣形・連携が下がる。使う陣形は下がらない
  matchCohesion(c, app, styleWeights(other)); const fk = famOf(c, ids[0], key), fo = famOf(c, ids[0], other);
  const lk = linkOf(c, ids[0], ids[1]); decayCohesion(c); assert.equal(famOf(c, ids[0], key), fk); assert.ok(famOf(c, ids[0], other) < fo && linkOf(c, ids[0], ids[1]) < lk);
  // 試合の入力: 古いセーブ（cohesion なし）は null、ある場合は fam<1 の選手と連携のペアだけ
  const old = structuredClone(c); delete old.club.cohesion; assert.equal(cohesionInput(old, ids.slice(0, 18), key), null); assert.equal(famOf(old, ids[0], key), 1);
  const inp = cohesionInput(c, ids.slice(0, 18), key); assert.ok(Object.keys(inp.fam).length > 0 && inp.link.every(([a, b, v]) => a !== b && v >= 0.02 && v <= 1));
  c.club.tactics = []; c.club.lineup.tactic = null; assert.deepEqual(checkState(c), []); assert.equal(validCohesion({ fam: {}, link: { x: 2 } }), false);
  console.log('OK 戦術浸透・連携の育成');
}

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

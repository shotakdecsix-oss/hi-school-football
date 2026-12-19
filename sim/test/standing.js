import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, roleScore } from '../players.js';
import { standingOf, intakeOf, updateStanding, seasonScore, STANDING_ANCHOR, ENTRY_DROP } from '../standing.js';
import { ensureCandidates } from '../recruiting.js';
import { generateYouthAbility } from '../youthAbility.js';

const S = (seed, level) => newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level });
// 開始時の格: 弱小 0・標準 50・強豪 100。新しいゲームは新方式のしるし（sh）つき
for (const [lv, v] of Object.entries(STANDING_ANCHOR)) { const s = S(1, lv); assert.equal(standingOf(s), v); assert.equal(s.schools[s.ownSchool].rep.sh, 1); }
// 入部者の生成条件: 格が高いほど層の境目が下がり（経験者が増え）、能力の下げ幅が減る。勧誘候補は一般入部より良い
const at = (std, kind) => { const s = S(1, 'weak'); s.schools[s.ownSchool].rep.std = std; return intakeOf(s, kind); };
assert.deepEqual(at(0, 'general'), { thr: [28, 86, 98, 99.8], shift: 38 + ENTRY_DROP });
assert.deepEqual(at(50, 'general'), { thr: [12, 65, 95, 99.5], shift: ENTRY_DROP });
assert.deepEqual(at(100, 'general').thr, [3, 22, 80, 97.5]);
for (let x = 0; x < 100; x += 10) { const a = at(x, 'general'), b = at(x + 10, 'general'); assert.ok(b.thr[0] <= a.thr[0] && b.thr[1] <= a.thr[1] && b.shift <= a.shift); assert.ok(at(x, 'pool').thr[1] <= a.thr[1]); }
// 古い保存（しるしなし）は格による下げ幅なし（新入部員の一律の下げ ENTRY_DROP だけ）
const old = S(1, 'weak'); delete old.schools[old.ownSchool].rep.sh; delete old.schools[old.ownSchool].rep.std;
assert.equal(intakeOf(old, 'general').shift, ENTRY_DROP); assert.equal(standingOf(old), 0);
// 質の連動（実際の生成）: 格 0 と 80 の一般入部の中央値（100人×固定乱数）
const med = thr_shift => { const v = []; for (let i = 0; i < 300; i++) { const y = generateYouthAbility(7, `t${i}`, 'CM', 1, ['PAS', 'DEC'], thr_shift.thr, thr_shift.shift); v.push(y.ab.reduce((a, b) => a + b, 0) / y.ab.length); } return v.sort((a, b) => a - b)[150]; };
const lo = med(at(0, 'general')), mid = med(at(50, 'general')), hi = med(at(80, 'general')), pl = med(at(0, 'pool'));
assert.ok(lo + 8 < mid && mid + 3 < hi, `${lo} ${mid} ${hi}`); assert.ok(pl >= lo, `pool ${pl} general ${lo}`);
// 勧誘候補（プール）は格に連動
// 年度末の更新: 成績へ寄る（上がるのは 0.25・下がるのは 0.15）。大会なしは据え置き
const u = S(2, 'weak'); assert.equal(updateStanding(u, 2026), 0); // 大会に出ていない
u.schools[u.ownSchool].rep.std = 40; assert.equal(updateStanding(u, 2026), 40);
console.log('OK 学校の格と新入部員の質');

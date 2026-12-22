import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, roleScore,primaryPosition,roleAbilityKeys,roleAbilityAverage } from '../players.js';
import { standingOf, intakeOf, poolShiftOf, updateStanding, seasonScore, STANDING_ANCHOR, ENTRY_DROP } from '../standing.js';
import { ensureCandidates } from '../recruiting.js';
import { generateYouthAbility } from '../youthAbility.js';
import { dayFromDate } from '../clock.js';
import { highSchoolRank } from '../playerPresentation.js';
import { randomInt, PURPOSE } from '../rng.js';

const S = (seed, level) => newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level });
// 開始時の格: 弱小 0・標準 50・強豪 100。新しいゲームは新方式のしるし（sh）つき
for (const [lv, v] of Object.entries(STANDING_ANCHOR)) { const s = S(1, lv); assert.equal(standingOf(s), v); assert.equal(s.schools[s.ownSchool].rep.sh, 1); }
// 入部者の生成条件: 格が高いほど層の境目が下がり（経験者が増え）、能力の下げ幅が減る。勧誘候補は一般入部より良い
const at = (std, kind) => { const s = S(1, 'weak'); s.schools[s.ownSchool].rep.std = std; return intakeOf(s, kind); };
assert.deepEqual(at(0, 'general'), { thr: [28, 86, 98, 99.8], shift: 38 + ENTRY_DROP });
assert.deepEqual(at(50, 'general'), { thr: [12, 65, 95, 99.5], shift: ENTRY_DROP });
assert.deepEqual(at(100, 'general').thr, [12, 42, 76, 88]);
for (let x = 0; x < 100; x += 10) { const a = at(x, 'general'), b = at(x + 10, 'general'); assert.ok(b.thr[0] <= a.thr[0] && b.thr[1] <= a.thr[1] && b.shift <= a.shift); assert.ok(at(x, 'pool').thr[1] <= a.thr[1]); }
// 古い保存（しるしなし）は格による下げ幅なし（新入部員の一律の下げ ENTRY_DROP だけ）
const old = S(1, 'weak'); delete old.schools[old.ownSchool].rep.sh; delete old.schools[old.ownSchool].rep.std;
assert.equal(intakeOf(old, 'general').shift, ENTRY_DROP); assert.equal(standingOf(old), 0);
// 候補だけに、種と人物で決まる軽減を適用する。旧保存と格50以上には適用しない。
const weak=S(100000,'weak'),pool=intakeOf(weak,'pool'),general=intakeOf(weak,'general');
const shifts=Array.from({length:500},(_,i)=>poolShiftOf(weak,pool,`test${i}`));
assert.ok(shifts.some(v=>v<pool.shift)&&shifts.some(v=>v===pool.shift));
assert.ok(shifts.every(v=>v>=ENTRY_DROP&&v<=pool.shift));
assert.equal(poolShiftOf(weak,pool,'test0'),shifts[0]);
const reliefByTier=Array.from({length:pool.thr.length+1},()=>false);
for(let i=0;i<1000;i++){
  const id=`tier-${i}`,tierRoll=randomInt(weak.meta.seed,PURPOSE.youthProfile,id,0,0,9999)/100;
  const tier=pool.thr.findIndex(limit=>tierRoll<limit),index=tier<0?pool.thr.length:tier;
  if(poolShiftOf(weak,pool,id)<pool.shift)reliefByTier[index]=true;
}
assert.ok(reliefByTier.every(Boolean),`poolの経験層ごとに軽減候補が必要: ${reliefByTier}`);
assert.deepEqual(intakeOf(weak,'general'),general);
for(const state of [old,S(100000,'standard'),S(100000,'strong')]){
  const intake=intakeOf(state,'pool');
  assert.equal(poolShiftOf(state,intake,'test0'),intake.shift);
}
// 弱小校の初年度候補は、100種の測定範囲で A・S に達しない。
for(let seed=100000;seed<100100;seed++){
  const state=S(seed,'weak');state.clock.day=dayFromDate(2026,10,1);ensureCandidates(state);
  assert.equal(state.recruit.pool.length,12);
  assert.ok(state.recruit.pool.every(id=>!['A','S'].includes(highSchoolRank(roleScore(state.persons[id])))),`seed ${seed}`);
}
// 質の連動（実際の生成）: 格 0 と 80 の一般入部の中央値（100人×固定乱数）
const med = thr_shift => { const v = []; for (let i = 0; i < 300; i++) { const y = generateYouthAbility(7, `t${i}`, 'CM', 1, ['PAS', 'DEC'], thr_shift.thr, thr_shift.shift); v.push(y.ab.reduce((a, b) => a + b, 0) / y.ab.length); } return v.sort((a, b) => a - b)[150]; };
const lo = med(at(0, 'general')), mid = med(at(50, 'general')), hi = med(at(80, 'general')), pl = med(at(0, 'pool'));
assert.ok(lo + 8 < mid && mid + 1 < hi, `${lo} ${mid} ${hi}`); assert.ok(pl >= lo, `pool ${pl} general ${lo}`);
// 勧誘候補（プール）は格に連動
// 年度末の更新: 成績へ寄る（上がるのは 0.25・下がるのは 0.15）。大会なしは据え置き
const u = S(2, 'weak'); assert.equal(updateStanding(u, 2026), 0); // 大会に出ていない
u.schools[u.ownSchool].rep.std = 40; assert.equal(updateStanding(u, 2026), 40);
console.log('OK 学校の格と新入部員の質');

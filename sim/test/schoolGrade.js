import { gradeOfStanding, standingFromPower, schoolGrade, matchGrades } from '../schoolGrade.js';
import { newGame } from '../state.js';
import { standingOf } from '../standing.js';
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: ${a} ≠ ${b}`); };
// 区切り（SHO 2026-12-19 案A）
for (const [v, g] of [[0, 'G'], [14.9, 'G'], [15, 'F'], [29.9, 'F'], [30, 'E'], [44.9, 'E'], [45, 'D'], [50, 'D'], [59.9, 'D'], [60, 'C'], [74.9, 'C'], [75, 'B'], [89.9, 'B'], [90, 'A'], [100, 'A']]) eq(gradeOfStanding(v), g, '格 ' + v);
eq(gradeOfStanding(NaN), null, '数でない');
// power → 格（案B）
eq(standingFromPower(5), 0, 'power 5'); eq(standingFromPower(4), 0, 'power 4'); eq(standingFromPower(7), 50, 'power 7');
eq(standingFromPower(9), 100, 'power 9'); eq(standingFromPower(10), 100, 'power 10'); eq(standingFromPower(0), null, 'power 0');
// 自校と他校（同じ尺度に直した値が同じ）で同じ格
for (const [std, power] of [[0, 5], [50, 7], [100, 9], [25, 6], [75, 8]]) eq(gradeOfStanding(std), gradeOfStanding(standingFromPower(power)), `std ${std} ↔ power ${power}`);
// 状態から
const s = newGame(842), own = s.ownSchool, other = 'sx'; s.schools[other] = { id: other, name: 'テスト高校', power: 6.2 };
eq(schoolGrade(s, own), gradeOfStanding(standingOf(s)), '自校');
eq(schoolGrade(s, other), gradeOfStanding(standingFromPower(s.schools[other].power)), '他校');
eq(schoolGrade(s, 'nothing'), null, '無い学校');
s.schools[other].power = 0; eq(schoolGrade(s, other), null, '練習相手 power 0');
// 試合: 日程の試合は両校、友人試合（記録がまだ無い）は相手 null
s.schools[other].power = 7;
s.matches.mx = { id: 'mx', home: own, away: other }; s.matches.my = { id: 'my', home: other, away: own };
eq(matchGrades(s, { id: 'mx' })[1], 'D', '相手側 D'); eq(matchGrades(s, { id: 'my' })[1], 'D', '自校が後攻でも相手側は相手');
eq(matchGrades(s, { id: 'friendly-new' })[1], null, '友人試合の相手');
eq(matchGrades(s, { id: 'mx' })[0], schoolGrade(s, own), '自校側');
console.log('OK 学校の格（区切り・power換算・自校と他校の一致・友人試合は ―）');

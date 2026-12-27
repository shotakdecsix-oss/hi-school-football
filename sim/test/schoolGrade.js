import { schoolGrade, matchGrades } from '../schoolGrade.js';
import { newGame } from '../state.js';
import { powerOf } from '../competitions.js';
import { highSchoolRank } from '../playerPresentation.js';
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: ${a} ≠ ${b}`); };
const s = newGame(842), own = s.ownSchool, other = 'sx'; s.schools[other] = { id: other, name: 'テスト高校', power: 6.2 };
// 自校はホームの校名の横（部員の強さ）と同じ
eq(schoolGrade(s, own), highSchoolRank(powerOf(s, own) * 10), '自校はホームと同じ');
eq(schoolGrade(s, other), highSchoolRank(62), '他校も同じ尺度');
eq(schoolGrade(s, 'nothing'), null, '無い学校');
s.schools[other].power = 0; eq(schoolGrade(s, other), null, '練習相手 power 0');
// 試合: 日程の試合は両校、友人試合（記録がまだ無い）は相手 null
s.schools[other].power = 7;
s.matches.mx = { id: 'mx', home: own, away: other }; s.matches.my = { id: 'my', home: other, away: own };
eq(matchGrades(s, { id: 'mx' })[1], highSchoolRank(70), '相手側');
eq(matchGrades(s, { id: 'my' })[1], highSchoolRank(70), '自校が後攻でも相手側は相手');
eq(matchGrades(s, { id: 'friendly-new' })[1], null, '友人試合の相手');
eq(matchGrades(s, { id: 'mx' })[0], schoolGrade(s, own), '自校側');
console.log('OK 試合画面のランク（ホームと同じ・友人試合は ―）');

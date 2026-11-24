import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,dueMatch,nextOwnMatch,opponentId,prepareOfficial,previewOpponent,previewLineups} from '../competitions.js';
import {schoolTactics,describeTactics,FORMATION_WEIGHT} from '../schoolTactics.js';
import {KANAGAWA_REAL} from '../seasonProfile.js';
import {FORMATIONS} from '../../data/formations.js';
import {STYLES} from '../../data/styles.js';
import {baseSetup,slotPositions} from '../friendly.js';
import {MatchSession} from '../matchSession.js';
import {practiceCandidates,bookPractice,cancelPractice,manualPractices,nextPracticeDay,practiceOpponent,PRACTICE_POOL,PRACTICE_BAND,ownStrength,ownFixtures,syncCoach} from '../coach.js';
import {calendar} from '../clock.js';
import {checkState} from '../check.js';
import {deserialize,serialize} from '../save.js';

const test=KANAGAWA_REAL,real=createSeason(newGame(32026),KANAGAWA_REAL),small=createSeason(newGame(32026));
const others=s=>Object.keys(s.schools).filter(id=>id!==s.ownSchool&&Number.isFinite(s.schools[id].power));
// 1) 決定論: 同じ学校は同じ戦術（状態の複製・呼び出し回数に依らない）。実在校名の版は、保存の種が違っても校名が同じなら同じ
for(const s of [real,small])for(const id of others(s).slice(0,20)){assert.deepEqual(schoolTactics(s,id),schoolTactics(structuredClone(s),id));}
const other=createSeason(newGame(7777),KANAGAWA_REAL),byName=Object.fromEntries(others(other).map(id=>[other.schools[id].name,id]));
let shared=0;for(const id of others(real)){const n=real.schools[id].name,o=byName[n];if(!o)continue;shared++;const a=schoolTactics(real,id),b=schoolTactics(other,o);assert.equal(a.formation,b.formation,n);assert.equal(a.style,b.style,n);assert.deepEqual(a.tactics,b.tactics,n);}
assert.ok(shared>100,'実在校名が別の種のゲームと共通 '+shared);
// 2) 多様性: 実在校版（約178校）では11陣形・3スタイルがすべて使われ、極端に偏らない。簡易版（約30校）でも広く使われる
const count=(s,key)=>others(s).reduce((m,id)=>{const v=schoolTactics(s,id)[key];m[v]=(m[v]||0)+1;return m;},{});
const f=count(real,'formation'),st=count(real,'style');
assert.equal(Object.keys(f).length,Object.keys(FORMATION_WEIGHT).length,'使われない陣形がある '+JSON.stringify(f));assert.equal(Object.keys(st).length,3);
assert.ok(Math.max(...Object.values(f))/others(real).length<0.4,'1つの陣形に偏りすぎ');
assert.ok(Object.keys(count(small,'formation')).length>=8,'簡易版で陣形が少ない');
for(const id of others(real)){const t=schoolTactics(real,id);assert.ok(FORMATIONS[t.formation]);assert.ok(STYLES[t.style]);assert.equal(Object.keys(t.tactics).length,13);assert.ok(Object.values(t.tactics).every(v=>v>=-1&&v<=1));assert.ok(t.notes.length<=4);}
assert.deepEqual(describeTactics({line:0,build:1,tempo:-0.5,width:0.2}).map(n=>n.key),['build','tempo']);
// 3) 相手の準備: 陣形・指示は学校のもの。11人が陣形の位置に並び、どの陣形でも試合が進む
const checkedFormations=new Set();
for(const id of others(real)){
  const t=schoolTactics(real,id);if(checkedFormations.has(t.formation))continue;checkedFormations.add(t.formation);
  const s=structuredClone(real),fx=s.matches[nextOwnMatch(s).id];fx.home=s.ownSchool;fx.away=id;
  s.clock.day=fx.day;
  const session=prepareOfficial(s,baseSetup(s),fx.id),team=session.input.teams[1];
  assert.equal(team.formation,t.formation);assert.deepEqual(team.tactics,t.tactics);assert.equal(team.players.length,11);
  const pv=previewOpponent(s,fx);assert.equal(pv.formation,t.formation);assert.deepEqual(pv.players.map(p=>p.name),team.players.map(p=>p.name));
  assert.deepEqual(pv.players.map(p=>p.pos),slotPositions(t.formation));
  assert.equal(previewLineups(s,fx).otherPositions.length,11);
  const m=new MatchSession(session.input);m.advance(600);
}
assert.equal(checkedFormations.size,Object.keys(FORMATION_WEIGHT).length);
// 4) 手動の練習試合: 一覧（強さ・陣形・スタイル）・組む・取り消す。保存形式は既存の試合記録のまま
{
  let s=syncCoach(createSeason(newGame(81),KANAGAWA_REAL));const list=practiceCandidates(s);
  assert.ok(list.length>100);assert.ok(list.every(c=>c.formation&&c.styleName&&c.rank&&!('ab' in c)));
  const own=ownStrength(s);for(let i=1;i<list.length;i++)assert.ok(Math.abs(list[i].power-own)>=Math.abs(list[i-1].power-own)-1e-9);
  const day=nextPracticeDay(s);assert.equal(calendar(day).weekday,6);
  const before=structuredClone(s),b=bookPractice(s,list[5].id);assert.deepEqual(s,before);
  const fx=manualPractices(b);assert.equal(fx.length,1);assert.equal(fx[0].day,day);assert.equal(fx[0].away,list[5].id);assert.ok(!fx[0].autoPractice);assert.deepEqual(checkState(b),[]);
  assert.deepEqual(deserialize(serialize(b)),b);
  assert.notEqual(nextPracticeDay(b),day);assert.equal(manualPractices(syncCoach(b)).length,1,'手動の予約が同期で消えた');
  const c=cancelPractice(b,fx[0].id);assert.equal(manualPractices(c).length,0);assert.ok(!c.matches[fx[0].id]&&!c.comps[fx[0].comp]);
  assert.throws(()=>bookPractice(s,s.ownSchool));assert.throws(()=>cancelPractice(b,'nope'));
  // 予約した試合は公式戦と同じ導線で準備できる（相手の陣形が学校のもの）
  const t=schoolTactics(b,list[5].id),b2=structuredClone(b);b2.clock.day=fx[0].day;const sess=prepareOfficial(b2,baseSetup(b2),fx[0].id);assert.equal(sess.input.teams[1].formation,t.formation);
}
// 5) 自動の練習相手: 候補 20校・自校との差 ±3 以内に広がる（強さの幅）
{
  const s=createSeason(newGame(81),KANAGAWA_REAL),pool=Object.values(s.schools).filter(p=>p.id!==s.ownSchool&&!p.nationalGuest&&Number.isFinite(p.power)&&p.power>0),own=ownStrength(s);
  const seen=new Set();for(let d=0;d<400;d+=7){const id=practiceOpponent(s,pool,d);seen.add(id);assert.ok(Math.abs(s.schools[id].power-own)<=PRACTICE_BAND+1e-9,'±3を超える相手');}
  assert.ok(seen.size>=15,'候補が広がらない '+seen.size);assert.equal(PRACTICE_POOL,20);
  const pw=[...seen].map(id=>s.schools[id].power);assert.ok(Math.max(...pw)-Math.min(...pw)>=3,'強さの幅が小さい');
}
console.log(`OK 相手校の戦術（決定論・実在校名で固定・${Object.keys(f).length}陣形×3スタイル・相手準備・手動練習試合・自動候補20校±3）`);

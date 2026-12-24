// VS紹介の中身と校章: 保存を変えない・毎回同じ・自校の校章は今までの4形×4印のまま。
import assert from 'node:assert/strict';
import {newGame} from '../state.js';
import {createSeason,prepareOfficial,eligibleFor} from '../competitions.js';
import {baseSetup} from '../friendly.js';
import {KANAGAWA_REAL} from '../seasonProfile.js';
import {emblemOf,rivalEmblemOf,EMBLEM_SHAPES,EMBLEM_MARKS} from '../../data/emblem.js';
import {vsInfo} from '../../ui/vsIntro.js';

const s=createSeason(newGame(842,{pref:'kanagawa',schoolKind:'public',level:'strong'}),KANAGAWA_REAL);
const fixture=Object.values(s.matches).filter(m=>m.home===s.ownSchool||m.away===s.ownSchool).sort((a,b)=>a.day-b.day)[0];
s.clock.day=fixture.day;
const session=prepareOfficial(s,baseSetup(s,eligibleFor(s,fixture)),fixture.id);
const before=JSON.stringify([s,session]);
const info=vsInfo(s,fixture,session);
assert.equal(JSON.stringify([s,session]),before,'保存状態と試合の入力を変えない');
assert.equal(JSON.stringify(vsInfo(s,fixture,session)),JSON.stringify(info),'毎回同じ');
assert.equal(info.sides.length,2);
for(const side of info.sides){assert.ok(side.name&&side.player.label&&side.player.no>0);assert.match(side.kit.shirt,/^#/);assert.ok(EMBLEM_SHAPES[side.emblem.shape]&&EMBLEM_MARKS[side.emblem.sign]);}
const shapes=new Set(),marks=new Set();
for(const [id,school] of Object.entries(s.schools)){
  const own=emblemOf(school,id),rival=rivalEmblemOf(school,id);
  assert.ok(own.shape<4&&own.sign<4,'自校は今までの範囲');
  shapes.add(rival.shape);marks.add(rival.sign);
}
assert.equal(shapes.size,EMBLEM_SHAPES.length);assert.equal(marks.size,EMBLEM_MARKS.length);
console.log('OK VS紹介: 保存不変・決定的・校章の範囲');

// サクセス・Jリーグ: 中身が保存と入力を変えず、毎回同じで、表示に要る項目がそろう。簡易の結果の週（画面の無い試合）は出さない
{
  const {newSuccess,prepareMatch:prepareSuccess}=await import('../success/state.js');
  const {joinClub}=await import('./successJoin.js'); // キャンプを飛ばして開幕の状態にする
  const {newPro}=await import('../pro/state.js');
  const {prepareMatch:preparePro}=await import('../pro/match.js');
  const {successVs,proVs}=await import('../../ui/vsClub.js');
  const check=(make,state,prepared,title)=>{
    const before=JSON.stringify([state,prepared]),info=make(state,prepared);
    assert.equal(JSON.stringify([state,prepared]),before);assert.equal(JSON.stringify(make(state,prepared)),JSON.stringify(info));
    assert.match(info.title,title);assert.equal(info.sides.length,2);
    for(const side of info.sides){assert.ok(side.name&&side.player.label&&side.player.no>0);assert.match(side.kit.shirt,/^#/);assert.match(side.mark.color,/^#/);}
  };
  const offer=newSuccess(842,{name:['試験','太郎']}),success=joinClub(offer,offer.offers[0].id);
  const league=prepareSuccess(success);
  if(!league.simple){check(successVs,success,league,/^J\dリーグ 第1節$/);assert.equal(successVs(success,league).sides[0].name,success.club.name);}
  else assert.equal(successVs(success,league),null);
  const pro=newPro(7,{clubName:'試験FC'});
  check(proVs,pro,preparePro(pro),/^J\dリーグ 第1節$/);
  assert.equal(successVs(success,{simple:{score:[0,0]}}),null);
  console.log('OK VS紹介: サクセス・Jリーグ');
}

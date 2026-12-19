// 版22（主将・背番号の記録・女性マネージャー）: 版21→22の移行、版20以下は使えない、既定値は従来と同じ動き。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newGame,SCHEMA_VERSION} from '../state.js';
import {pack,unpack,unpackBundle,serialize,deserialize,SaveVersionError} from '../save.js';
import {checkState} from '../check.js';
import {advanceDay} from '../advance.js';
import {ownPlayers,isActivePlayer} from '../players.js';
import {setCaptain,isCaptain,welcomeFemaleManager,hasFemaleManager} from '../captain.js';
import {playerMood,reviewPlayerMood} from '../playerMood.js';
import {createSeason,dueMatch,resolveOtherMatches,processRetirement} from '../competitions.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';
import {sameStyles,cohesionV24} from './oldCohesion.js';
import {startNextSeason} from '../seasonTransition.js';
import {calendar} from '../clock.js';

const fixture=()=>JSON.parse(readFileSync(new URL('../fixtures/v21.json',import.meta.url),'utf8'));
assert.equal(SCHEMA_VERSION,32); // 版23（B55）に上げた。版22の移行の中身は saveV23.js が見る

// 1. 版21の見本 → 22。主将なし・女性マネージャーなし以外は、新規ゲームと同じ（従来と同じ動き）。
{
  const raw=fixture(),before=JSON.stringify(raw);
  assert.equal(raw.schemaVersion,21);
  const s=unpack(raw);
  assert.equal(JSON.stringify(raw),before,'移行で入力を書き換えない');
  assert.equal(s.meta.schemaVersion,SCHEMA_VERSION);
  assert.equal(s.club.captain,null);assert.equal(s.club.fmgr,null);
  // 版29（B100 段2）から新規ゲームは先発へ 1〜11 を振る。古いセーブの背番号は変えないので、背番号だけ見本に合わせて比べる
  {const g=newGame(7);for(const [id,p] of Object.entries(s.persons))if(g.persons[id]?.play&&p.play){g.persons[id].play.no=p.play.no;for(const k of ['ab','development','traits','tu'])if(p.play[k]!==undefined)g.persons[id].play[k]=p.play[k];g.persons[id].pot=p.pot;g.persons[id].growth=p.growth;}
  // 新入生と成長の見直し（2026-12-19）: 古いセーブの選手の能力・他校の力は生成し直さない（新しいゲームとは値が違う）
  for(const [id,sc] of Object.entries(s.schools))if(g.schools[id]&&sc.power!==undefined)g.schools[id].power=sc.power;
  for(const k of ['baseline','ratingSnapshot'])if(s.club.training?.[k]!==undefined)g.club.training[k]=s.club.training[k];assert.deepEqual(s,g);}
  assert.deepEqual(checkState(s),[]);
  assert.deepEqual(deserialize(serialize(s)),s);
  assert.equal(pack(s).schemaVersion,SCHEMA_VERSION);
  assert.deepEqual(deserialize(JSON.stringify(raw)),s);
  // 一括書き出し（版21の枠）も読める
  const bundle=unpackBundle({format:'hsf-saves',schemaVersion:21,slots:[{id:'manual1',data:fixture()}]});
  assert.deepEqual(bundle[0].state,s);
}
// 2. 日が進んだ版22 → 版21の形に戻して移行すると、元と一致する（評価の見込みも作り直さない）
{
  let s=newGame(21);for(let i=0;i<10;i++)s=advanceDay(readReports(s)).state;
  assert.ok(s.club.training.ratingSnapshot!==undefined&&s.club.training.ratingModel===SCHEMA_VERSION);
  sameStyles(s);
  const d=pack(s);d.schemaVersion=d.meta.schemaVersion=21;cohesionV24(d.world);
  delete d.world.club.captain;delete d.world.club.fmgr;d.world.club.training.ratingModel=21;
  assert.deepEqual(unpack(d),s);
}
// 3. 版20以下は従来どおり「使えません」。新しい版は更新を促す。
for(const v of [1,19,20]){
  const d=fixture();d.schemaVersion=d.meta.schemaVersion=v;
  assert.throws(()=>unpack(d),e=>e instanceof SaveVersionError&&e.schema===v&&!e.newer&&e.message===`この版のセーブは使えません（版 ${v}）`);
  assert.throws(()=>unpackBundle({format:'hsf-saves',schemaVersion:v,slots:[]}),SaveVersionError);
}
{const d=fixture();d.schemaVersion=d.meta.schemaVersion=SCHEMA_VERSION+1;assert.throws(()=>unpack(d),e=>e instanceof SaveVersionError&&e.newer);}
// 4. 主将: 任命・解除・不正な指定・検証
{
  const s=newGame(5),[a,b]=ownPlayers(s);
  const c=setCaptain(s,a.id);
  assert.equal(c.club.captain,a.id);assert.ok(isCaptain(c,a.id)&&!isCaptain(c,b.id));
  assert.equal(s.club.captain,null,'元の状態を書き換えない');
  assert.equal(setCaptain(setCaptain(c,b.id),null).club.captain,null);
  assert.throws(()=>setCaptain(s,'p404'),/現役/);
  assert.deepEqual(deserialize(serialize(c)),c);
  const bad=structuredClone(c);bad.club.captain='p404';assert.ok(checkState(bad).includes('主将が不正です'));
  const bad2=structuredClone(s);bad2.club.fmgr={day:0,x:1};assert.ok(checkState(bad2).includes('女性マネージャーが不正です'));
  const bad3=structuredClone(s);bad3.archive.numbers={2026:{0:a.id}};assert.ok(checkState(bad3).includes('年度の背番号記録が不正です'));
}
// 5. 女性マネージャー: 迎える・保存（複数人は saveV23.js）
{
  const s=newGame(5),m=welcomeFemaleManager(s);
  assert.equal(hasFemaleManager(s),false);assert.equal(hasFemaleManager(m),true);assert.deepEqual(m.club.fmgr,{day:s.clock.day,n:1});
  assert.deepEqual(deserialize(serialize(m)),m);
}
// 6. やる気の更新式は女性マネージャーの有無に関わらず従来と同じ（下駄は読むときだけ足す。B55 案B）
{
  const base=ownPlayers(newGame(5))[0];
  for(const dis of [0,10,30,60,100]){
    const mk=()=>{const p=structuredClone(base);p.play.cond.morale=70;p.play.cond.concerns={playingTime:dis,workload:0,missedWeeks:0};return p;};
    const ref=mk(),{motivation,dissatisfied}=playerMood(ref,7),stab=ref.pers?.stab??50;
    const drift=Math.sign(50-motivation)*Math.min(stab>=60?1:stab<40?3:2,Math.abs(50-motivation));
    const expected=Math.max(0,Math.min(100,motivation+drift-Math.floor(dissatisfied/(15+stab/5))));
    const none=mk();reviewPlayerMood(none,7,{teamPlayed:false,minutes:0});
    assert.equal(none.play.cond.morale,expected,`従来の式と同じ（不満${dis}）`);
  }
}
// 7. 年度更新: 主将と背番号を年度の記録に残す。卒業した主将は空席、残る主将は続ける。
{
  let s=createSeason(newGame(11));
  while(!seasonEnded(s)){
    s=readReports(s);const m=dueMatch(s);
    if(m){const selfHome=m.home===s.ownSchool;m.res={h:selfHome?3:0,a:selfHome?0:3,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else s=advanceDay(s).state;
  }
  s=readReports(s);
  const year=calendar(s.clock.day).season,all=ownPlayers(s);
  const second=all.find(p=>p.grade===2&&isActivePlayer(p)),third=all.find(p=>p.grade===3);
  const keep=startNextSeason(setCaptain(s,second.id));
  assert.equal(keep.archive.seasons.at(-1).captain,second.id);assert.equal(keep.club.captain,second.id);
  assert.deepEqual(keep.archive.numbers[year],Object.fromEntries(keep.archive.seasons.at(-1).squad.map(r=>[r[1],r[0]])));
  assert.deepEqual(checkState(keep),[]);assert.deepEqual(deserialize(serialize(keep)),keep);
  const grad=structuredClone(s);grad.club.captain=third.id;
  const next=startNextSeason(grad);
  assert.equal(next.archive.seasons.at(-1).captain,third.id);assert.equal(next.club.captain,null);
  assert.deepEqual(checkState(next),[]);
  assert.equal(startNextSeason(s).archive.seasons.at(-1).captain,null,'主将なしは従来どおり null');
}
console.log('OK 版22: 版21→22の移行・版20以下は使えない・主将・背番号記録・女性マネージャー・やる気は従来と同じ');

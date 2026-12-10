// B92 N1: 県データ経由にしても、神奈川の新規開始と1年後の年度替わりが変更前（main 979658a）と1ビットも変わらない。
// 変更前の値は state の JSON の sha256 で持つ。自校の試合は既知の得点を入れる（seasonTransition.js の finishYear と同じ）。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {newSeasonState,nextSeasonState,prepareOpen,prepareStart,openState,stepDay} from '../session.js';
import {serialize,deserialize} from '../save.js';
import {SCHEMA_VERSION} from '../state.js';
import {validStart} from '../startConditions.js';
import {PREFS,QUOTA_SOURCES,REGIONS} from '../../data/prefs/index.js';
import {loadPref,prefData,prefCode,schoolPref,regionalShort} from '../prefs.js';
import {shortComp} from '../coach.js';
import {dueMatch,resolveOtherMatches,processRetirement} from '../competitions.js';
import {advanceDay} from '../advance.js';
import {seasonEnded} from '../seasonReview.js';
import {readReports} from './reportHelpers.js';

const sha=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
function finishYear(s){
  while(!seasonEnded(s)){
    s=readReports(s);
    const m=dueMatch(s);
    if(m){const home=m.home===s.ownSchool;m.res={h:home?2:1,a:home?1:2,pk:null,et:false};resolveOtherMatches(s);processRetirement(s);}
    else{const r=advanceDay(s);assert.equal(r.advanced,true);s=r.state;}
  }
  return readReports(s);
}
// N4（2026-12-08 SHO 承認）: 年度替わり後の値だけ更新。自校が全国選手権48校を5〜6試合戦い、他県の代表47校が加わるため。
// 全国大会の組合せを作る直前までの state は3つの種とも main（5d2ac3b）と一致を確認。新規開始の値は N1 のまま。
// N5（2026-12-08 SHO 承認）: 年度替わり後の値だけ更新。6/17 に総体の全国大会（51校）、冬に地域大会の本戦が加わるため。
// 総体本戦を作る直前（6/16 までの94手）の state は3つの種とも main（976d3b7）と一致を確認。新規開始の値は N1 のまま。
// N6（2026-12-08 SHO 承認）: 年度替わり後の値だけ更新。埼玉・千葉・大阪・静岡・宮城の top を県データの上位10校にしたため（他県の代表の校名・強さが変わる）。
// 総体本戦を作る直前（6/16 までの94手）の state は3つの種とも main（40b2f72）と一致を確認。旧 top に戻すと旧値と一致。新規開始の値は N1 のまま。
// N6 2回目（2026-12-08 SHO 承認）: 同じ理由（愛知・兵庫・京都・茨城の top）で年度替わり後の値だけ更新。
// 3つの種とも 6/16 までの94手は main（19c9c6c）と一致、旧 top に戻すと旧値と一致を確認。
// N6 3回目（2026-12-09 SHO 承認）: 同じ理由（福島・栃木・群馬・新潟・広島の top）で年度替わり後の値だけ更新。
// 3つの種とも 6/16 までの94手は main（efc2bff）と一致、最初の差は他県の代表の校名・power だけ、旧 top に戻すと旧値と一致を確認。
// N6 4回目（2026-12-09 SHO 承認）: 同じ理由（山梨・長野・岐阜・三重・岡山の top）で年度替わり後の値だけ更新。
// 3つの種とも 6/16 までの94手は main（752d888）と一致、最初の差（94手目）は他県の代表の校名・power だけ、旧 top に戻すと 年度替わり後まで main と同じ値を確認。
// 自由なフォーメーション 段2（2026-12-10 SHO 承認の SCHEMA 24）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（meta.schemaVersion と評価の見込みの版 ratingModel の 23→24）だけ。
// 3つの種とも、この2つを23に戻すと旧値と一致を確認。
// N6 5回目-a（2026-12-10 SHO 承認）: 青森・岩手の top の更新に伴い、年度替わり後の値を更新。
// N6 5回目-b（2026-12-10 SHO 承認）: 秋田・山形・富山の top の更新に伴い、年度替わり後の値を更新。
// 習熟度のスタイル別化（2026-12-10 SHO 承認の SCHEMA 25）: 新規開始・年度替わりとも値を更新。差は浸透のキー（陣形名→スタイル id。自校は標準の指示＝balance）と
// セーブ版の数字（meta.schemaVersion・ratingModel）だけ。3つの種とも、キーを陣形名に・版を24に戻すと旧値と一致を確認。
// N6 6回目-a（2026-12-10 SHO 承認）: SCHEMA 25 の main を基準に、石川・福井・滋賀の top 更新に伴う年度替わり後の値だけを更新。
const EXPECTED={
  7:['6e3946184bb375e2d9b293a23cb33d825ab4864c85e03b47a24fb19fb0d89512','b7934ba2a603346b366ce4893ca845098482c8a57d9df32161e03fe9ddc51605'],
  11:['2e0e03258a885e09e50264d63f22584891c432288dc7cd025ef7c1ea048f1017','468264e8565e3969a804dc457b824936e5b81fa0bf646b7d16ac4153e0c6f07a'],
  100001:['5bf0eafd3a88d8fcc928900bbb9e699f7cd7cfe2dd6d4792cab4fe9b5a61c5c2','145e5768a82801a53398e05f94fd2d469ec35ae28ec5a46aa715665d8409dbfd']
};
const start={pref:'kanagawa',schoolKind:'public',level:'weak'},times=[];
for(const seed of [7,11,100001]){
  let t=performance.now();const s0=newSeasonState(seed,start);const tNew=performance.now()-t;
  const s1=finishYear(structuredClone(s0));
  t=performance.now();const s2=nextSeasonState(s1);const tNext=performance.now()-t;
  const got=[sha(s0),sha(s2)];times.push({seed,new:Math.round(tNew),next:Math.round(tNext)});
  if(process.env.PRINT)console.log(seed,JSON.stringify(got));
  else assert.deepEqual(got,EXPECTED[seed],`種${seed}: 変更前と同じ state`);
}
if(process.env.PRINT||process.env.TIMES)console.log(JSON.stringify(times));

// 県の一覧（47・地域9・枠の合計は出典の年度の値）
assert.equal(PREFS.length,47);assert.equal(new Set(PREFS.map(p=>p.code)).size,47);
assert.ok(PREFS.every(p=>REGIONS.includes(p.region)&&p.teams===null));
assert.equal(PREFS.reduce((n,p)=>n+p.quota.championship,0),QUOTA_SOURCES.championship.total);
assert.equal(PREFS.reduce((n,p)=>n+p.quota.interhigh,0),QUOTA_SOURCES.interhigh.total);
assert.deepEqual(PREFS.filter(p=>p.detail).map(p=>p.code),['aomori','iwate','miyagi','akita','yamagata','fukushima','ibaraki','tochigi','gunma','saitama','chiba','tokyo','kanagawa','yamanashi','niigata','toyama','ishikawa','fukui','nagano','shizuoka','aichi','mie','gifu','shiga','kyoto','osaka','hyogo','tottori','okayama','hiroshima','fukuoka']);
// 開始条件: 詳細のある県だけ通す。詳細の無い県は読み込めない
assert.equal(validStart(start),true);
for(const pref of ['wakayama','nara','nowhere'])assert.equal(validStart({...start,pref}),false);
await assert.rejects(loadPref('wakayama'));
assert.equal(await prepareStart(start),prefData('kanagawa'));
// 保存→読み込み→県の読み込み→1日進む。自校の area:'kanagawa' は県として読む（書き換えない）
assert.equal(SCHEMA_VERSION,25);
{
  const s0=newSeasonState(7,start),text=serialize(s0),s=deserialize(text);
  assert.equal(serialize(s),text);
  assert.equal(await prepareOpen(s),prefData('kanagawa'));
  const own=s.schools[s.ownSchool];assert.equal(own.area,'kanagawa');assert.equal(own.pref,undefined);
  assert.equal(schoolPref(s,own),'kanagawa');assert.equal(schoolPref(s,Object.values(s.schools).find(x=>x.area==='川崎')),'kanagawa');
  const noPref=structuredClone(s);delete noPref.meta.start.pref;assert.equal(prefCode(noPref),'kanagawa');
  const r=stepDay(openState(s),{force:true});assert.equal(r.advanced,true);assert.equal(r.state.clock.day,s0.clock.day+1);
}
assert.equal(shortComp({code:'winterKanto',name:'冬の関東大会県予選'}),'冬の関東予選');
assert.equal(regionalShort({name:'冬の関東大会県予選'}),'冬の関東予選');
console.log('ok prefParity');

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
import {ARC} from '../arc.js';
import {BIG} from '../bigEvent.js';
// B79-A6（2026-12-11 SHO 承認）: この試験は県データの変更で値が動かないかを見るもの。続きもの（既定 on）は比率の調整で値が動くので、
// ここだけスイッチ off で回す（off なら A5b までの旧値と一致）。続きもの自体は arcHs・arcView・successArc で見る。
const arcWas=ARC.enabled; ARC.enabled=false;
const bigWas=BIG.enabled; BIG.enabled=false; // 兆しも同じ理由で off（試験は bigEvent.js）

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
// B101（2026-12-10 SHO 承認の SCHEMA 26）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（meta.schemaVersion・ratingModel 25→26）と、
// 年度替わり後の syncCoach が足す物語の目標（club.coach.goal = {level:null,targets:[],extras}）だけ。3つの種とも、版を25に・その goal を null に戻すと旧値と一致を確認。
// 配置と役割 B-4（2026-12-10 SHO 承認の SCHEMA 27）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（meta.schemaVersion・ratingModel 26→27）だけ。3つの種とも、版を26に戻すと旧値と一致を確認。
// 層3 L3-2（2026-12-11 SHO 承認の SCHEMA 28）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（meta.schemaVersion・ratingModel 27→28）だけ。3つの種とも、版を27に戻すと旧値と一致を確認。
// B100 段2（2026-12-11 SHO 承認の SCHEMA 29）: 新規開始・年度替わりとも値を更新。差は、新規開始で先発へ 1〜11 を振る背番号（とそれに続く年度の値）・club.aceNos・セーブ版の数字（28→29）。
// 3つの種とも、開始時の振り直しを外し・aceNos を消し・版を28に戻すと旧値と一致を確認。
// B79-A2（2026-12-11 SHO 承認の版上げ。SCHEMA 30）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（meta.schemaVersion・ratingModel 29→30）と club.arcs（空）だけ。3つの種とも、版を29に戻し club.arcs を消すと旧値と一致を確認（続きものはスイッチ off）。
// B100 段3（2026-12-11 SHO 承認の SCHEMA 31）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（30→31）と archive.retired（新規は空、年度替わり後は引退時の背番号）だけ。
// 3つの種とも、版を30に戻し archive.retired を消すと旧値と一致を確認。
// N6 7回目（2026-12-11）: 島根・山口・徳島の top を県データの上位10校にしたため、年度替わり後の値を更新（新規開始は不変）。
// 3つの種とも、3県の top を旧値に戻すと旧値と一致を確認。
// N6 11回目（2026-12-11）: 北海道・奈良・和歌山の追加と鹿児島の表示名の短縮で4県の top が変わり、年度替わり後の値を更新（新規開始は不変）。3つの種とも、4県の top を旧値に戻すと旧値と一致を確認。
// N6 10回目（2026-12-11）: 大分・宮崎・鹿児島・沖縄の追加で4県の top が変わり、年度替わり後の値を更新（新規開始は不変）。3つの種とも、4県の top を旧値に戻すと旧値と一致を確認。
// N6 9回目（2026-12-11）: 佐賀・長崎・熊本の追加で3県の top が変わり、年度替わり後の値を更新（新規開始は不変）。3つの種とも、3県の top を旧値に戻すと旧値と一致を確認。
// N6 8回目（2026-12-11）: 香川・愛媛・高知の追加と石川・福井・滋賀の作り直しで6県の top が変わり、年度替わり後の値を更新（新規開始は不変）。
// 3つの種とも、6県の top を旧値に戻すと旧値と一致を確認。
// N6 6回目-a（2026-12-10 SHO 承認）: 石川・福井・滋賀の top の更新に伴い、年度替わり後の値を更新。
// 3つの種とも新規開始は main（bd846e7）と一致。旧 top に戻すと年度替わり後の値も一致。
// 控え9人（2026-12-14 SHO 承認の SCHEMA 32）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（31→32）と、年度替わりの控えが9人になることだけ。
// 3つの種とも、版を31に戻し控えを7人にすると旧値と一致を確認。
// 新入生と成長の見直し（2026-12-19 SHO 確認待ち。PR #640）: 他校の力（POWER_SHIFT）・新入部員の下げ幅・合宿・成長係数が変わり、新規開始・年度替わりとも値を更新。
// B135（2026-12-22 SHO 承認）: 自動選出の割り当てを変えたため更新。新規開始の差は先発に連動する背番号（persons.*.play.no）だけ（種7・100001で確認）、
// 年度替わり後は先発の違いによる成長の差も入る。sim/friendly.js を変更前に戻すと旧値と一致を確認。
// 2026-12-23: 弱小校の勧誘候補の幅（上限 D・素材の抽選・項目のばらつき）。新規開始は一致。年度更新後の差は、声をかけていない候補12人（status が prospect の persons）だけ（main と突き合わせて確認）。
// 2026-12-24: 部員の会話を週1回までに減らしたため、年度更新後の値を更新。新規開始は一致し、sim/talk.js を戻すと旧値と一致。
// 2026-12-25 B141（SHO 承認）: 県リーグの節の日をずらしたため、新規開始・年度替わりとも値を更新。3つの種とも、節の日を旧に戻すと（LEAGUE_GAP=0）更新前の値と一致。
// 2026-12-26（SHO 指示）: 特性の候補を練習の累計で選ぶようにしたため、年度替わり後の値を更新。新規開始は一致。種7で差は traits・習得の履歴・習得のお知らせだけ。
// 2026-12-29 B299（SHO 指示）: 学校の格をリーグ・カップ五分五分に、全国選手権出場で大幅アップ。年度更新後の値だけ更新。新規開始は一致。
// 3つの種とも、W_LEAGUE を 0.7・NATIONAL_BOOST を 0 に戻すと旧値と一致を確認。
// 鍛錬期（保存版33。2026-12-30）: 新規開始・年度替わりとも値を更新。差はセーブ版の数字（meta.schemaVersion 32→33）だけ。
// 3つの種とも、版を32に戻すと旧値と一致を確認。
// 2027-01-01 招待杯・保存版34: 参加校・大会・日程・版と専用IDの追加により更新。
const EXPECTED={
  // 2026-12-27: 大会の結果で次の大会のシード（選手権2次予選は総体ベスト32）。年度更新後の値だけ更新。
  // 年度更新後の全 state には勧誘候補プールも含まれる。2026-12-22（#677）: 弱小校の候補の軽減量を変更。新規開始は一致し、年度更新後の値だけ更新。
  7:['8a7995345b6b3c1687cb3add3110a3ce9bf7ae54648ae9db6afddd22ec2a7295','38b2e2440eaf460b7b7b358a709308cd323a7dcfc02650be178197f54d08423d'],
  11:['be0135749e92e73c1f4855e6ac5b5f0f16b401a49229cddf95ae8e5d2a11a3e5','ba3c2c5274a1939966c07dd7497caa356eed19597b93b0f8605586acf3464cda'],
  100001:['bf62191e5e8ca33850565bc537c293116cc593b30ff8762d5b85dcd46b8003b9','47e9d094451e870fb69dc259e8f20de3ddd6a3524138c7226d7b0e25995b50ba']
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
assert.deepEqual(PREFS.filter(p=>p.detail).map(p=>p.code),PREFS.map(p=>p.code));
// N6 11回目で47都道府県すべてに詳細データ。開始条件: 詳細のある県だけ通す。無い県コードは読み込めない
assert.equal(validStart(start),true);
for(const pref of ['nowhere'])assert.equal(validStart({...start,pref}),false);
await assert.rejects(loadPref('nowhere'));
assert.equal(await prepareStart(start),prefData('kanagawa'));
// 保存→読み込み→県の読み込み→1日進む。自校の area:'kanagawa' は県として読む（書き換えない）
assert.equal(SCHEMA_VERSION,34);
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
ARC.enabled=arcWas;
BIG.enabled=bigWas;
console.log('ok prefParity');

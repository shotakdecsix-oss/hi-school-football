// 年度目標（設計6）。結果の目標（学校が出す）と物語の目標（部員・OBが出す）の候補・進捗・判定。
// 判定は毎日の進捗と年度末で同じ関数（judgeExtra / judgeTarget）を使う。保存は club.coach.goal の任意項目だけ。
import {copyState} from './cold.js';
import {calendar,dayFromDate} from './clock.js';
import {seasonCompetitions,isOwnMatch,winnerOf} from './competitions.js';
import {ownPlayers,primaryPosition,roleAbilityKeys,isActivePlayer} from './players.js';
import {matchPlayerStats} from './training.js';
import {abilityCeiling} from './youthAbility.js';
import {injured} from './injuries.js';
import {AB} from '../engine/abil.js';
import {FINANCE} from './finance.js';
import {rivalOf,rivalRecord} from './rivals.js';
import {ABILITY_LABELS} from '../ui/abilityLabels.js';

export const MIN_SENIOR_MIN=5;      // 3年生全員出場: 公式戦の通算出場分
export const SCOUT_COUNT=2;         // 視察する候補の人数
export const GOAL_STEP=.3;          // 得点力: 前年度平均からの上乗せ
export const MIN_BASE_MATCHES=5;    // 前年度の比較に要る公式戦数
export const MIN_JUDGE_MATCHES=4;   // 年度末の判定に要る公式戦数（得点・出場）
export const EXTRA_KINDS=['seniors','grow','scout','goals','rival'];
export const MAX_EXTRAS=8;           // 物語の目標の件数の上限（B101。今は最大6件）
export const FILL_MONTHS=[4,5,6,7,8,9,10,11,12]; // 足りない候補を足す月（1〜3月は足さない。視察は1月末まで・残りの試合が少ない）
const seasonOf=state=>calendar(state.clock.day).season;
export const officialOwn=(state,from=-Infinity,to=Infinity)=>Object.values(state.matches).filter(m=>isOwnMatch(state,m)&&m.res&&state.comps[m.comp]?.profile&&m.day>=from&&m.day<=to).sort((a,b)=>a.day-b.day);

// 試合記録から、自校の選手ごとの出場分・得点を取り出す（記録のない試合は空）
// 自校は試合の中で常にチーム0（prepareFriendly が自校を teams[0] に置く。アウェイでも同じ。selfAway は表示と結果の向きだけ）
export function ownMatchPlayers(state,m) {
  const rec=m.own?.input,ev=m.own?.sum?.ev;
  if(!rec?.lineups||!ev)return new Map();
  const lineup=rec.lineups[0];
  if(!lineup?.players||!lineup.bench)return new Map();
  return matchPlayerStats({teams:[lineup],rules:rec.rules},ev);
}
const goalsFor=(state,m)=>m.home===state.ownSchool?m.res.h:m.res.a;
export function officialAverageGoals(state,year) {
  const ms=Object.values(state.matches).filter(m=>isOwnMatch(state,m)&&m.res&&state.comps[state.matches[m.id].comp]?.profile&&state.comps[m.comp].season===year);
  return ms.length>=MIN_BASE_MATCHES?{avg:ms.reduce((s,m)=>s+goalsFor(state,m),0)/ms.length,n:ms.length}:null;
}

// ---------- 結果の目標（到達型を含む）の判定 ----------
export function reachedRound(state,comp) {
  const mine=Object.values(state.matches).filter(m=>m.comp===comp.id&&isOwnMatch(state,m));
  return mine.reduce((r,m)=>Math.max(r,m.round),0);
}
export function judgeTarget(state,t,final=false) {
  const c=state.comps[t.comp];
  if(!c)return {status:'void',text:'大会なし'};
  if(t.kind==='rank'){
    if(c.table.every(r=>r[1]===0))return {status:'pending',value:0,text:`未開幕 ／ 目標${t.value}位以内`};
    const rank=c.table.findIndex(r=>r[0]===state.ownSchool)+1,done=c.status==='complete';
    return {status:done?(rank<=t.value?'achieved':'missed'):rank<=t.value?'onTrack':'pending',value:rank,text:`現在${rank}位 ／ 目標${t.value}位以内${done?(rank<=t.value?' · 達成':' · 未達'):''}`};
  }
  if(t.kind==='reach'){
    const R=c.plan.days.length,need=R-Math.log2(t.value)+1,got=reachedRound(state,c),done=c.status==='complete'||own(state,c).some(m=>m.res&&winnerOf(m)!==state.ownSchool);
    const ok=got>=need;
    return {status:ok?'achieved':done?'missed':got>=need-1&&got>0?'onTrack':'pending',value:got,text:`ベスト${t.value}を目標 ／ ${got?`${got}回戦まで進出`:'まだ出場なし'}${ok?' · 達成':done?' · 未達':''}`};
  }
  const wins=own(state,c).filter(m=>m.res&&winnerOf(m)===state.ownSchool).length,done=c.status==='complete'||own(state,c).some(m=>m.res&&winnerOf(m)!==state.ownSchool);
  return {status:wins>=t.value?'achieved':done||final&&c.status==='complete'?'missed':'pending',value:wins,text:`現在${wins}勝 ／ 目標${t.value}勝${wins>=t.value?' · 達成':''}`};
}
const own=(state,c)=>Object.values(state.matches).filter(m=>m.comp===c.id&&isOwnMatch(state,m));

// ---------- 物語の目標（追加）の判定 ----------
// status: pending（まだ確かめられない）/ onTrack（達成圏内）/ achieved（確定）/ missed（未達）/ void（対象外）
export function judgeExtra(state,x,final=false) {
  const ms=officialOwn(state,x.startDay,x.deadlineDay);
  if(x.kind==='seniors'){
    const live=x.target.ids.filter(id=>isActivePlayer(state.persons[id])&&state.persons[id].school===state.ownSchool);
    const ids=final?live.filter(id=>!injured(state.persons[id],x.deadlineDay-28)||played(state,ms,id)>0):live;
    if(!ids.length||ms.length<MIN_JUDGE_MATCHES&&final)return {status:'void',value:0,total:ids.length,text:'判定できる材料がなく、対象外',reason:ms.length<MIN_JUDGE_MATCHES?'試合不足':'対象選手なし'};
    const done=ids.filter(id=>played(state,ms,id)>=MIN_SENIOR_MIN);
    const left=ids.filter(id=>!done.includes(id)).map(id=>state.persons[id].name.join(' '));
    return {status:done.length===ids.length?'achieved':final?'missed':ms.length>=MIN_JUDGE_MATCHES&&done.length>=ids.length-1?'onTrack':'pending',value:done.length,total:ids.length,
      text:`${ids.length}人中${done.length}人が出場（通算${MIN_SENIOR_MIN}分以上）${left.length?` ／ 未達: ${left.join('、')}`:''}`,reason:'公式戦の出場記録'};
  }
  if(x.kind==='grow'){
    const p=state.persons[x.target.id];
    if(!p||!isActivePlayer(p)||p.school!==state.ownSchool)return {status:'void',value:0,text:'対象の選手が退部・引退したため対象外'};
    const k=AB[x.target.ab],gain=Math.round((p.play.ab[k]-x.baseline)*10)/10,ok=gain>=x.target.gain;
    return {status:ok?'achieved':final?'missed':gain>=x.target.gain*.6?'onTrack':'pending',value:gain,total:x.target.gain,text:`${p.name.join(' ')} ${ABILITY_LABELS[x.target.ab]} ${x.baseline}→${p.play.ab[k]}（+${gain} ／ 目標+${x.target.gain}）`,reason:'確定した能力の伸び'};
  }
  if(x.kind==='scout'){
    const got=scoutedIds(state,x),text=`必要なポジション（${x.target.positions.join('・')}）の候補を${got.length}人視察（目標${x.target.n}人）`;
    return {status:got.length>=x.target.n?'achieved':final?'missed':'pending',value:got.length,total:x.target.n,text,reason:'実行した視察の記録'};
  }
  if(x.kind==='goals'){
    const n=ms.length;
    if(n<(final?MIN_JUDGE_MATCHES:1))return {status:final?'void':'pending',value:0,total:x.target.perMatch,text:n?'試合数が足りず判定できない':'まだ公式戦なし',reason:final?'試合不足':''};
    const g=ms.reduce((s,m)=>s+goalsFor(state,m),0),avg=Math.round(g/n*100)/100,ok=avg>=x.target.perMatch&&n>=MIN_JUDGE_MATCHES;
    return {status:ok?'achieved':final?'missed':avg>=x.target.perMatch?'onTrack':'pending',value:avg,total:x.target.perMatch,text:`公式戦${n}試合で1試合平均${avg.toFixed(2)}得点（目標${x.target.perMatch.toFixed(1)}）`,reason:'公式戦の得点（PK戦・練習試合を除く）'};
  }
  if(x.kind==='rival'){
    const name=state.schools[x.target.school]?.name||'ライバル',vs=ms.filter(m=>(m.home===x.target.school||m.away===x.target.school)),won=vs.some(m=>winnerOf(m)===state.ownSchool);
    if(!state.schools[x.target.school])return {status:'void',text:'相手校がなくなったため対象外'};
    return {status:won?'achieved':!vs.length?(final?'void':'pending'):final?'missed':'pending',value:vs.length,total:1,text:vs.length?`${name}と公式戦${vs.length}回 · ${won?'勝利':'まだ勝てていない'}`:`${name}とはまだ公式戦で当たっていない`,reason:'公式戦の対戦記録（練習試合は数えない）'};
  }
  return {status:'void',text:'不明な目標'};
}
function played(state,ms,id){let min=0;for(const m of ms){const s=ownMatchPlayers(state,m).get(id);if(s)min+=s.min;}return min;}
export function scoutedIds(state,x) {
  return (state.recruit?.pool||[]).filter(id=>(state.recruit.obs[id]||0)>(x.baseline?.[id]||0)&&x.target.positions.includes(primaryPosition(state.persons[id])));
}
// ---------- 候補（声つき） ----------
const SPOKEN={seniors:['3年生キャプテン','最後に全員でピッチに立ちたい。'],grow:null,scout:['OB','来年の穴は早めに埋めておきたいな。'],goals:['2年生の攻撃陣','もっと点を取って勝ちたいです。']};
export function extraCandidates(state) {
  const day=state.clock.day,end=endOfSeason(state),out=[];
  const mine=ownPlayers(state).filter(isActivePlayer),seniors=mine.filter(p=>p.grade===3);
  if(seniors.length>=2)out.push({id:'seniors',kind:'seniors',tier:seniors.length>=10?3:seniors.length>=6?2:1,title:'3年生全員が公式戦に出る',speaker:SPOKEN.seniors[0],line:SPOKEN.seniors[1],
    target:{ids:seniors.map(p=>p.id),min:MIN_SENIOR_MIN},baseline:null,startDay:day,deadlineDay:end,note:`対象は選んだ時点の3年生${seniors.length}人。公式戦の通算${MIN_SENIOR_MIN}分以上。`});
  for(const grade of [1,2]){ // 能力を伸ばす目標は学年ごとに1人（B101）
    const younger=mine.filter(p=>p.grade===grade).map(p=>{const keys=roleAbilityKeys(primaryPosition(p)),best=keys.map(k=>({k,room:abilityCeiling(p,AB[k])-p.play.ab[AB[k]]})).sort((a,b)=>b.room-a.room)[0];return {p,...best};}).filter(c=>c.room>=2).sort((a,b)=>b.room-a.room||a.p.id-b.p.id)[0];
    if(younger){const gain=Math.min(3,Math.max(1,Math.floor(younger.room*.5)));
      out.push({id:`grow:${younger.p.id}`,kind:'grow',tier:gain,title:`${younger.p.name.join(' ')}の${ABILITY_LABELS[younger.k]}を伸ばす`,speaker:`${younger.p.name[0]}（${younger.p.grade}年）`,line:`${ABILITY_LABELS[younger.k]}をもっと磨きたいです。`,
        target:{id:younger.p.id,ab:younger.k,gain,grade},baseline:younger.p.play.ab[AB[younger.k]],startDay:day,deadlineDay:end,note:`現在値から+${gain}。成長上限までの余地に合わせた幅です。`});}
  }
  const positions=[...new Set(seniors.map(primaryPosition))];
  if(positions.length)out.push({id:'scout',kind:'scout',tier:1,title:`来年の穴を埋める候補を${SCOUT_COUNT}人視察`,speaker:SPOKEN.scout[0],line:SPOKEN.scout[1],
    target:{positions,n:SCOUT_COUNT},baseline:{},startDay:day,deadlineDay:end,note:`引退する3年生のポジション（${positions.join('・')}）の候補が対象。視察は10月〜1月末。再視察は数えません。`});
  const rv=rivalOf(state);
  if(rv&&state.schools[rv.id]){const rr=rivalRecord(state,rv.id);out.push({id:'rival',kind:'rival',tier:rr.l>rr.w?3:2,title:`ライバル${state.schools[rv.id].name}に勝つ（公式戦）`,speaker:'ライバルを知る部員',line:`${state.schools[rv.id].name}にだけは負けたくない。`,target:{school:rv.id},baseline:null,startDay:day,deadlineDay:end,note:'直近2年度の公式戦の対戦から決まったライバルです。公式戦で当たって勝てば達成。当たらなければ対象外で、減点はありません。'});}
  const base=officialAverageGoals(state,seasonOf(state)-1);
  if(base){const perMatch=Math.round((base.avg+GOAL_STEP)*10)/10;
    out.push({id:'goals',kind:'goals',tier:2,title:'公式戦の得点力を上げる',speaker:SPOKEN.goals[0],line:SPOKEN.goals[1],target:{perMatch},baseline:Math.round(base.avg*100)/100,startDay:day,deadlineDay:end,note:`前年度は公式戦${base.n}試合で1試合平均${base.avg.toFixed(2)}得点。目標は${perMatch.toFixed(1)}以上。PK戦・不戦勝・練習試合は数えません。`});}
  return out;
}
export const endOfSeason=state=>dayFromDate(seasonOf(state)+1,3,31);
// 物語の目標は選ばず、出ている候補を全部追う（B101 案A）。種類の枠（3年生・1年の伸び・2年の伸び・視察・得点・ライバル）ごとに1件。
// 足りない枠だけ足す（古いセーブの1件はそのまま残す）。足した日が startDay。syncCoach から呼ぶ（state を直接変える）。
const slotOf=(state,x)=>x.kind==='grow'?`grow${x.target.grade??state.persons[x.target.id]?.grade??0}`:x.kind;
const entryOf=c=>({id:c.id,kind:c.kind,tier:c.tier,target:c.target,baseline:c.baseline,startDay:c.startDay,deadlineDay:c.deadlineDay});
export function fillExtras(state) {
  const c=calendar(state.clock.day);if(!FILL_MONTHS.includes(c.month))return state;
  const coach=state.club.coach;if(!coach)return state;
  if(coach.goal&&coach.goal.year!==c.season)return state;
  const have=coach.goal?.extras||[],slots=new Set(have.map(x=>slotOf(state,x))),ids=new Set(have.map(x=>x.id));
  const add=extraCandidates(state).filter(x=>!slots.has(slotOf(state,x))&&!ids.has(x.id));
  add.length=Math.min(add.length,Math.max(0,MAX_EXTRAS-have.length));if(!add.length)return state;
  coach.goal??={year:c.season,label:'',level:null,targets:[]};
  coach.goal.extras=[...have,...add.map(entryOf)];
  return state;
}
export const judgeAll=(state,final=false)=>(state.club.coach?.goal?.extras||[]).map(x=>({id:x.id,kind:x.kind,...judgeExtra(state,x,final)}));
export function validExtras(goal) {
  const e=goal?.extras;if(e===undefined)return true;
  return Array.isArray(e)&&e.length<=MAX_EXTRAS&&new Set(e.map(x=>x?.id)).size===e.length&&e.every(x=>EXTRA_KINDS.includes(x.kind)&&typeof x.id==='string'&&x.target&&Number.isInteger(x.startDay)&&Number.isInteger(x.deadlineDay)&&(x.tier===undefined||[1,2,3].includes(x.tier)));
}
export const tierOf=x=>[1,2,3].includes(x?.tier)?x.tier:2; // 古いセーブ（tier なし）は★2

// ---------- 通知・年度確定 ----------
// 夏の見直し（reviseExtra）は B101 で廃止。古いセーブの revision は表示と報酬の除外にだけ使う。
// 達成が確定して、まだ知らせていない追加目標。受信箱・年度総括から見返せるよう、記録は残す。
export const newlyAchieved=state=>{const g=state.club.coach?.goal;return (g?.extras||[]).filter(x=>judgeExtra(state,x).status==='achieved'&&!(g.notified||[]).includes(x.id));};
export function markNotified(state) {
  const ids=newlyAchieved(state).map(x=>x.id);if(!ids.length)return state;
  const next=copyState(state),g=next.club.coach.goal;g.notified=[...(g.notified||[]),...ids];return next;
}
// 4月の案内: 今年度の目標を選んでいなければホームに1枚出す（選ばずに進めてもよい）
export const goalPromptNeeded=state=>{const c=calendar(state.clock.day),g=state.club.coach?.goal;return c.month>=4&&c.month<=6&&!state.archive.retired?.[c.season]&&!(g&&g.year===c.season&&g.targets?.some(t=>!t.newTeam));}; // 引退後は4月の目標を勧めない
// 年度末の最終判定。3月31日の練習のあと・卒業・進級のリセットより前に呼ぶ。年度キーで一度だけ確定する。
export function finalizeGoal(state,year) {
  const g=state.club.coach?.goal;if(!g||state.archive.records[`goal:${year}`]?.final)return null;
  const result=(g.targets||[]).map(t=>({comp:t.comp,kind:t.kind,value:t.value,...(t.newTeam?{newTeam:true}:{}),...judgeTarget(state,t,true)}));
  const extras=(g.extras||[]).map(x=>({id:x.id,kind:x.kind,...judgeExtra(state,x,true)}));
  const record={...structuredClone(g),final:{result,extras,noReward:!!g.revision?.noReward}};
  record.final.reward=rewardOf(state,record);
  state.archive.records[`goal:${year}`]=record;return record;
}

// ---------- 報酬（小額の翌年度予算。未達の減点はない。B101 R1） ----------
export const REWARD_UNIT=.04;          // 結果の目標: 年間予算の4%（着実は半分）
export const REWARD_TIER=[0,.02,.03,.04]; // 物語の目標1件: ★1=2%・★2=3%・★3=4%
export const REWARD_STORY_CAP=.08;     // 物語の目標の合計の上限: 年間予算の8%
export const REWARD_CAP=.12;           // 年間の上限（結果＋物語）: 年間予算の12%
export function rewardOf(state,record) {
  const cfg=FINANCE[state.schools[state.ownSchool]?.kind]||FINANCE.public,unit=Math.round(cfg.annual*REWARD_UNIT),cap=Math.round(cfg.annual*REWARD_CAP),storyCap=Math.round(cfg.annual*REWARD_STORY_CAP);
  const items=[],f=record.final,none={amount:0,cap,items};
  if(!state.club.finance)return none;
  const rows=f.result.filter(r=>!r.newTeam); // 新チームの目標は予算の判定に入れない（newTeamGoal.js）
  const res=rows.length&&rows.every(r=>r.status==='achieved');
  if(res)items.push({what:'結果の目標',amount:record.level===0?Math.round(unit/2):unit});
  const skip=f.noReward?record.revision?.to:null; // 古いセーブ: 夏の見直しで達成済みの候補へ変えた分は対象外
  let story=0;
  for(const e of f.extras){
    if(e.status!=='achieved'||e.id===skip)continue;
    const x=(record.extras||[]).find(v=>v.id===e.id),amt=Math.min(Math.round(cfg.annual*REWARD_TIER[tierOf(x)]),storyCap-story);
    if(amt<=0)break;story+=amt;items.push({what:'物語の目標',id:e.id,tier:tierOf(x),amount:amt});
  }
  return {amount:Math.min(cap,items.reduce((s,i)=>s+i.amount,0)),cap,items};
}
// 4月の financeMonth のあとに予算へ加算する（年度キーで一度だけ。record.final.paid で二重払いを防ぐ）
export function payReward(state,year) {
  const rec=state.archive.records[`goal:${year}`],f=state.club.finance;
  if(!rec?.final||rec.final.paid||!f)return 0;
  rec.final.paid=true;f.budget+=rec.final.reward.amount;return rec.final.reward.amount;
}

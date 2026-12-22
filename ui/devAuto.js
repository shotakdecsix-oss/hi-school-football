// 開発メニューの日送り（?dev=1。B205）。通知の自動確認と試合の自動進行。通常の画面はこのファイルの処理を使わない。
import {stepDay,changeState,finishMatchState} from '../sim/session.js';
import {pendingReports,acknowledgeReport,seasonEnded} from '../sim/seasonReview.js';
import {needsResponse} from '../sim/advance.js';
import {dueMatch,prepareOfficial,eligibleFor,opponentId} from '../sim/competitions.js';
import {baseSetup,hasStartingEleven} from '../sim/friendly.js';
import {todayBreakthrough,acknowledgeBreakthrough} from '../sim/growthTracking.js';
import {proNews} from '../sim/careers.js';
import {successionPending,successionView,inheritAceNumber} from '../sim/succession.js';
import {setCaptain} from '../sim/captain.js';
import {ownPlayers,isActivePlayer} from '../sim/players.js';
import {talkNoticeOpen,introLine} from '../sim/talkView.js';
import {respondToTalk} from '../sim/clubTalk.js';
import {TALK_TOPICS} from '../sim/talk.js';
import {respondToArc} from '../sim/arcClub.js';
import {arcChoices} from '../sim/arc.js';
import {interruptMode,isPopupTalk} from '../sim/interrupts.js';
import {reserveTiredSubs} from '../sim/fatigueSuggest.js';
import {dateLabel} from '../sim/clock.js';
import {calculateToMinute} from './matchCalculation.js';

const KIND={growth:'週報',monthly:'月報',retirement:'引退',generation:'卒業・入部',recruiting:'勧誘',camp:'合宿の報告',campOpen:'合宿の案内',compEnd:'大会の終了',alumni:'卒業生の報告',talk:'部員の話',arc:'続きもの',injury:'怪我',suspension:'出場停止',league:'リーグ',sponsor:'スポンサー',vendor:'業者の訪問',yearEvent:'年間行事'};

// 通常の日送りが止まる理由（今日の通知と要対応。試合は含めない）。
export function stopNotices(state){
  const day=state.clock.day;
  return state.inbox.filter(e=>!e.done&&(e.need||e.day===day&&interruptMode(e)!=='home'&&(e.kind!=='talk'||talkNoticeOpen(state,e)&&!!introLine(state,e))))
    .map(e=>KIND[e.kind]||e.kind);
}
const matchLabel=(state,m)=>`${state.comps[m.comp].name} 対 ${state.schools[opponentId(state,m)].name}`;

// 通知を確認する。選択肢は画面の既定（次期主将は先頭の候補）、無ければ先頭を選ぶ。
export function autoNotices(state){
  let next=state,count=0;
  const apply=f=>{next=changeState(next,f);count++;};
  const ack=id=>apply(s=>acknowledgeReport(s,id));
  const today=kind=>next.inbox.filter(e=>e.kind===kind&&e.day===next.clock.day&&!e.done);
  const big=todayBreakthrough(next);
  if(big)apply(s=>acknowledgeBreakthrough(s,big.id));
  for(const e of pendingReports(next))ack(e.id);
  for(const kind of ['campOpen','compEnd','birthday'])for(const e of today(kind))ack(e.id);
  for(const id of proNews(next)?.ids??[])ack(id);
  if(successionPending(next)){
    const view=successionView(next);
    if(view.captain&&view.candidates.length)apply(s=>setCaptain(s,view.candidates[0].id));
    for(const {no} of view.numbers){
      // 画面の候補の並びの先頭（学年が上、背番号が小さい順）
      const to=ownPlayers(next).filter(isActivePlayer).sort((a,b)=>b.grade-a.grade||a.play.no-b.play.no)[0];
      try{apply(s=>inheritAceNumber(s,no,to?.id??null));}catch{apply(s=>inheritAceNumber(s,no,null));}
    }
  }
  const first=(choices,respond)=>{for(const c of choices){try{apply(s=>respond(s,c).state);return;}catch{}}};
  for(const e of today('talk'))if(isPopupTalk(e)&&talkNoticeOpen(next,e)&&introLine(next,e))
    first(TALK_TOPICS[e.params.topic].choices,(s,c)=>respondToTalk(s,e.id,c));
  for(const e of today('arc'))if(e.params.expires>next.clock.day){
    const run=next.club.arcs?.run.find(r=>r.type===e.params.type&&r.a===e.params.a&&r.b===e.params.b&&r.ep===e.params.ep);
    if(run)first(arcChoices(run.type,run.ep),(s,c)=>respondToArc(s,e.id,c));
  }
  return {state:next,count};
}

// 試合画面の「終了まで」と同じ計算をして、通常と同じ保存処理に渡す。client は MatchClient（send と close）。
export async function autoMatch(state,{client,autoSub}){
  const fixture=dueMatch(state);
  try{
    const setup=baseSetup(state,eligibleFor(state,fixture)),confirmed={...setup,selection:setup.selection.filter(Boolean)};
    if(!hasStartingEleven(confirmed.selection))throw new Error('スタメン11人がそろいません');
    const session=prepareOfficial(state,confirmed,fixture.id);
    session.practice=state.comps[fixture.comp].code==='friendly';
    const view=await client.send('start',{input:session.input,day:state.clock.day});
    const check=autoSub>0?async cur=>(await reserveTiredSubs(cur,{persons:state.persons,limit:autoSub,sub:(slot,bench)=>client.send('sub',{slot,bench})})).view:null;
    await calculateToMinute(view,session.input.rules,null,args=>client.send('advance',args),check);
    return finishMatchState(state,session,await client.send('result'));
  }finally{client.close();}
}

// 指定日まで進める。options の両方が false なら、通知と試合で止まる従来の日送りと同じ。
export async function devSeek({state,target,notices,matches,makeClient,autoSub,commit,cancelled=()=>false}){
  const count={notices:0,matches:0};
  const done=reason=>({reason:`${dateLabel(state.clock.day)}：${reason}`,state,...count});
  // 今日の分を自動で処理する。止まる理由があれば返す。first: 開始時点（残っている要対応は呼び出し側が確認済み）。
  const settle=async first=>{
    for(;;){
      if(notices){const r=autoNotices(state);state=r.state;count.notices+=r.count;
        if(needsResponse(state))return `自動で処理できない通知（${stopNotices(state).join('・')}）`;}
      else if(!first&&stopNotices(state).length)return `通知で停止（${stopNotices(state).join('・')}）`;
      const fixture=dueMatch(state);
      if(!fixture)return null;
      if(!matches)return `試合で停止（${matchLabel(state,fixture)}）`;
      if(cancelled())return '中止しました';
      try{state=await autoMatch(state,{client:makeClient(),autoSub});}
      catch(e){return `試合を自動で進められません（${matchLabel(state,fixture)}）：${e.message}`;}
      count.matches++;
    }
  };
  if(dueMatch(state)||needsResponse(state)){const why=await settle(true);await commit(state);if(why)return done(why);}
  while(state.clock.day<target){
    if(cancelled())return done('中止しました');
    const result=stepDay(state);
    if(!result.advanced)return done(result.reason);
    state=result.state;
    // 自動がどちらも無効で指定日に着いたときは、停止理由より先に完了を知らせる（従来どおり）
    const stop=(result.stop||dueMatch(state))&&!(state.clock.day>=target&&!notices&&!matches);
    const why=stop?await settle(false):null;
    await commit(state);
    if(why)return done(why);
    if(seasonEnded(state))return done('年度末で停止しました。閉じて、通常の画面から翌年度へ進めてください');
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  return done('指定日まで進めました');
}

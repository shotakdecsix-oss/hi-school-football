// B219: 3年の引退後の山場（新人戦・県リーグの昇降格）。画面用の読み取りだけ。状態は変えず、保存もしない。
import {calendar} from '../sim/clock.js';
import {seasonCompetitions,isOwnMatch,winnerOf,roundLabel} from '../sim/competitions.js';
import {leagueLines} from './leagueLines.js';

export const CRUNCH_LEFT=3; // 残りがこの試合数以下で、昇降格がまだ動くなら「かかる節」

export function leagueRace(state,comp) {
  const lines=leagueLines(comp);
  if(!lines)return null;
  const table=comp.table,i=table.findIndex(r=>r[0]===state.ownSchool);
  if(i<0)return null;
  const {up,down}=lines,rank=i+1,pts=table[i][7],total=(table.length-1)*2,left=total-table[i][1];
  // up.boundary=自動昇格の順位まで、down.boundary=自動残留の順位まで。compare は組間比較の順位。
  const top=up?up.compare??up.boundary:0,firstDown=down?down.compare??down.boundary+1:table.length+1;
  const done=comp.status==='complete';
  const zone=up&&rank<=up.boundary?'up':up&&rank===up.compare?'upCompare':down&&rank>down.boundary?'down':down&&rank===down.compare?'downCompare':'stay';
  const upAlive=top>0&&(rank<=top||pts+3*left>=table[top-1][7]);
  const chaser=table[firstDown-1];
  const downRisk=!!down&&(rank>=firstDown||!!chaser&&chaser[7]+3*(total-chaser[1])>=pts);
  const word=done
    ?{up:'昇格決定',upCompare:'昇格は年度末の組間比較',down:'降格決定',downCompare:'残留は年度末の組間比較',stay:'残留決定'}[zone]
    :{up:'昇格圏',upCompare:'昇格ボーダー（組間比較）',down:'降格圏',downCompare:'降格ボーダー（組間比較）',stay:down?'残留圏':'昇格圏の外'}[zone];
  let gap='';
  if(!done){
    if(downRisk&&rank>=firstDown)gap=`${firstDown-1}位まで勝点${table[firstDown-2][7]-pts}`;
    else if(upAlive)gap=rank>top?`${top}位まで勝点${table[top-1][7]-pts}`:table[top]?`${top+1}位と勝点差${pts-table[top][7]}`:'';
    else if(downRisk)gap=`${firstDown}位と勝点差${pts-chaser[7]}`;
  }
  const stake=!done&&left>0&&left<=CRUNCH_LEFT&&(upAlive||downRisk)
    ?upAlive&&downRisk?'昇格・残留がかかる':upAlive?'昇格がかかる':'残留がかかる':null;
  return {name:comp.name,rank,left,zone,word,gap,done,stake};
}

export function rookieRace(state,comp) {
  const own=state.ownSchool;
  if(!comp.teams.includes(own))return {name:comp.name,word:'出場なし',goal:null};
  const mine=comp.rounds.flat().map(id=>state.matches[id]).filter(m=>isOwnMatch(state,m));
  const lost=mine.find(m=>m.res&&winnerOf(m)!==own),next=mine.find(m=>!m.res);
  const reached=comp.rounds.length,total=Math.ceil(Math.log2(Math.max(2,comp.teams.length)));
  // 準決勝に残ると冬の地区大会の県予選に出る（sim/competitions.js ensureWinterCompetitions）
  const semi=mine.some(m=>m.round===total-1);
  const word=comp.champion===own?'優勝':lost?`${roundLabel(comp,lost.round)}で敗退`:next?`次は${roundLabel(comp,next.round)}`:reached?'次の組合せ待ち':'開幕前';
  return {name:comp.name,word,goal:semi?'冬の大会の出場権あり':lost?null:'ベスト4で冬の大会へ',
    next:next?calendar(next.day):null,champion:comp.champion===own,out:!!lost};
}

// ホームと引退の日に出す中身。3年が引退した年度か、昇降格がかかる節だけ。
export function autumnInfo(state) {
  const season=calendar(state.clock.day).season,comps=seasonCompetitions(state,season);
  const retired=!!state.archive.retired?.[season];
  const lg=comps.find(c=>c.code==='league'),cup=comps.find(c=>c.code==='rookie');
  const league=lg?leagueRace(state,lg):null;
  if(!retired&&!league?.stake)return null;
  return {retired,league,rookie:cup?rookieRace(state,cup):null};
}

// 大会終了のお知らせに添える、自校の一言（県リーグと新人戦だけ）。
export function ownAutumnResult(state,compId) {
  const comp=state.comps[compId];
  if(comp?.code==='league'){
    const r=leagueRace(state,comp);
    return r&&{tone:r.zone==='up'?'up':r.zone==='down'?'down':'stay',text:`自校は${r.rank}位・${r.word}`};
  }
  if(comp?.code==='rookie'&&comp.teams.includes(state.ownSchool)){
    const r=rookieRace(state,comp);
    return {tone:r.champion?'up':'stay',text:`自校は${r.word}${r.goal==='冬の大会の出場権あり'?'・冬の大会の出場権':''}`};
  }
  return null;
}

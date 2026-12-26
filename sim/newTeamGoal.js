// 新チームの目標（SHO 2026-12-26）。引退の日から、引退後の最初の公式戦まで選べる。部目標の targets に newTeam の印を付けて持つ。
// 予算の報酬の判定には入れない（yearGoals.js の rewardOf）。達成すると翌年度に勧誘する選手の入部の見込みが上がる（legacy.js）。
import {copyState} from './cold.js';
import {calendar} from './clock.js';
import {seasonCompetitions,isOwnMatch,winnerOf} from './competitions.js';
import {officialOwn,judgeTarget} from './yearGoals.js';
import {leagueLines} from '../ui/leagueLines.js';

const seasonOf=state=>calendar(state.clock.day).season;
export function retirementDay(state){
  const year=seasonOf(state);
  if(!state.archive.retired?.[year])return null;
  return state.inbox.find(e=>e.kind==='retirement'&&e.params.year===year)?.day??null;
}
export const newTeamGoalOf=state=>{const g=state.club.coach?.goal;return g&&g.year===seasonOf(state)?g.targets.find(t=>t.newTeam)??null:null;};
// ホームの目標カードに出す行。引退後は終わった4月の目標を隠す。新チームの目標は未達でも年度末まで残し、先に出す
export function homeGoalTargets(state){
  const g=state.club.coach?.goal;
  if(!g||g.year!==seasonOf(state))return [];
  const retired=retirementDay(state)!==null;
  return (g.targets||[]).filter(t=>t.newTeam||!retired||judgeTarget(state,t).status!=='missed').sort((a,b)=>!!b.newTeam-!!a.newTeam);
}
// 選べる期間: 引退してから、引退後の公式戦の結果が出るまで
export function newTeamGoalOpen(state){
  const day=retirementDay(state);
  return day!==null&&!officialOwn(state,day+1).length;
}
// まだ決まっていない（達成も未達も確定していない）県リーグの順位の線かどうか
function rankOpen(comp,own,value){
  const t=comp.table,row=t.find(r=>r[0]===own);if(!row)return false;
  const total=(t.length-1)*2,max=r=>r[7]+3*(total-r[1]);
  const above=t.filter(r=>r[0]!==own&&r[7]>max(row)).length; // 全勝しても届かない相手
  const threats=t.filter(r=>r[0]!==own&&max(r)>=row[7]).length; // 全敗すると抜かれうる相手
  return above<value&&threats>=value;
}
// 3月31日までに判定できて、まだ達成できる目標だけ
export function newTeamOptions(state){
  if(!newTeamGoalOpen(state))return [];
  const own=state.ownSchool,out=[];
  for(const c of seasonCompetitions(state).filter(c=>c.teams.includes(own)&&c.status!=='complete')){
    if(c.code==='league'){
      const lines=leagueLines(c),add=(key,label,value)=>{if(rankOpen(c,own,value))out.push({key,label,target:{comp:c.id,kind:'rank',value}});};
      if(lines?.up)add('up',`県リーグで昇格（${lines.up.boundary}位以内）`,lines.up.boundary);
      if(lines?.down)add('stay',`県リーグに残留（${lines.down.boundary}位以内）`,lines.down.boundary);
      if(!lines?.up&&!lines?.down)add('top3','県リーグで3位以内',3);
    } else if(c.code==='rookie'){
      const lost=Object.values(state.matches).some(m=>m.comp===c.id&&isOwnMatch(state,m)&&m.res&&winnerOf(m)!==own);
      for(const n of [8,4]){
        const target={comp:c.id,kind:'reach',value:n};
        if(!lost&&c.plan.days.length>=Math.log2(n)+2&&['pending','onTrack'].includes(judgeTarget(state,target).status))out.push({key:`best${n}`,label:`新人戦でベスト${n}`,target});
      }
    }
  }
  return out;
}
export function chooseNewTeamGoal(state,key){
  const option=newTeamOptions(state).find(o=>o.key===key);
  if(!option)throw new Error('目標を選べる期間は、引退後の最初の公式戦までです');
  const next=copyState(state),year=seasonOf(state),old=next.club.coach.goal;
  const goal=old&&old.year===year?old:{year,label:'',level:null,targets:[]};
  goal.targets=[...goal.targets.filter(t=>!t.newTeam),{...option.target,newTeam:true}];
  next.club.coach.goal=goal;return next;
}
export function targetLabel(state,t){
  const name=state.comps[t.comp]?.code==='league'?'県リーグ':state.comps[t.comp]?.code==='rookie'?'新人戦':state.comps[t.comp]?.name??'大会';
  return `${name} ${t.kind==='reach'?`ベスト${t.value}`:t.kind==='rank'?`${t.value}位以内`:`${t.value}勝`}`;
}

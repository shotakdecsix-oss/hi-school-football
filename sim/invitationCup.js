import {dayFromDate} from './clock.js';

export const INVITATION_NAMES=['強豪の招待杯','中堅の招待杯','交流の招待杯'];
export const INVITATION_GROUP_RULES={name:'招待杯・予選（80分）',half:40,et:0,pk:false,ko:false,subs:7,subTimes:7};
export const INVITATION_RANK_RULES={...INVITATION_GROUP_RULES,name:'招待杯・順位戦（80分・PK）',pk:true,ko:true};
export const invitationDays=season=>[25,26,27,28].map(d=>dayFromDate(season+1,3,d));

// 強さの近い8校をまとめ、前年の優勝校は1段上の招待杯へ移す。
// previous は school id -> 昨年の段（0=強豪、1=中堅、2=交流）。
export function invitationGroups(schools, previous={}) {
  if(!Array.isArray(schools)||schools.length===0||schools.length%8!==0||
    schools.some(s=>!s||typeof s.id!=='string'||!Number.isFinite(s.power))||
    new Set(schools.map(s=>s.id)).size!==schools.length)throw new Error('招待杯の参加校が不正です');
  const n=schools.length/8, counts=[Math.ceil(n/3),Math.ceil((n-Math.ceil(n/3))/2),0];
  counts[2]=n-counts[0]-counts[1];
  const sorted=schools.slice().sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
  // 県外の招待校は必ず強豪の段に配置する。
  const guests=sorted.filter(s=>s.guest), local=sorted.filter(s=>!s.guest);
  if(guests.length>counts[0]*8)throw new Error('招待校が強豪の組に入りきりません');
  const ranked=[...guests,...local];
  const tiers=[];let start=0;
  for(const count of counts){tiers.push(ranked.slice(start,start+count*8));start+=count*8;}
  const target=new Map(Object.entries(previous).filter(([,tier])=>Number.isInteger(tier)&&tier>=0&&tier<=2).map(([id,tier])=>[id,Math.max(0,tier-1)]));
  // 強豪から順に確保し、対象ではない最も弱い学校と交換する。
  for(let dest=0;dest<2;dest++)for(const school of sorted.filter(s=>target.get(s.id)===dest)){
    const origin=tiers.findIndex(t=>t.some(s=>s.id===school.id));
    if(origin<0||origin===dest)continue;
    const candidate=tiers[dest].slice().reverse().find(s=>!s.guest&&!target.has(s.id));
    if(!candidate)throw new Error('前年優勝校の招待先を確保できません');
    const at=tiers[dest].indexOf(candidate),from=tiers[origin].findIndex(s=>s.id===school.id);
    tiers[dest][at]=school;tiers[origin][from]=candidate;
  }
  return tiers.flatMap((tier,level)=>{
    const ordered=tier.slice().sort((a,b)=>b.power-a.power||a.id.localeCompare(b.id));
    const groups=Array.from({length:ordered.length/8},()=>({level,teams:[]}));
    const invited=level===0?ordered.filter(s=>s.guest):[];
    invited.forEach((s,i)=>groups[i%groups.length].teams.push(s.id));
    for(const school of ordered.filter(s=>!invited.includes(s))){
      const group=groups.find(g=>g.teams.length<8);group.teams.push(school.id);
    }
    return groups;
  });
}

// 4校の総当たり。各チーム1日1試合。
const PAIRS=[[[0,1],[2,3]],[[0,2],[3,1]],[[0,3],[1,2]]];
export function invitationRoundRobin(teams) {
  if(!Array.isArray(teams)||teams.length!==8||new Set(teams).size!==8)throw new Error('招待杯は8校です');
  return PAIRS.map(round=>[0,4].flatMap(offset=>round.map(([a,b])=>[teams[offset+a],teams[offset+b]])));
}

export function invitationTable(teams, matches) {
  if(!Array.isArray(teams)||teams.length!==4||new Set(teams).size!==4)throw new Error('予選は4校です');
  const rows=new Map(teams.map(id=>[id,{id,played:0,win:0,draw:0,loss:0,gf:0,ga:0,points:0}]));
  for(const m of matches){
    if(!m.res||!rows.has(m.home)||!rows.has(m.away))continue;
    const h=rows.get(m.home),a=rows.get(m.away),{h:hs,a:as}=m.res;
    h.played++;a.played++;h.gf+=hs;h.ga+=as;a.gf+=as;a.ga+=hs;
    if(hs===as){h.draw++;a.draw++;h.points++;a.points++;}
    else {const w=hs>as?h:a,l=hs>as?a:h;w.win++;w.points+=3;l.loss++;}
  }
  return [...rows.values()].sort((a,b)=>b.points-a.points||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||a.id.localeCompare(b.id));
}

export function invitationFinalPairs(teams,matches) {
  const a=invitationTable(teams.slice(0,4),matches),b=invitationTable(teams.slice(4),matches);
  if([...a,...b].some(row=>row.played!==3))throw new Error('予選の結果がそろっていません');
  return a.map((row,i)=>[row.id,b[i].id]);
}

const GUEST_NAMES=['東京・朝凪高校','千葉・青葉丘高校','埼玉・星川高校','静岡・潮見丘高校','山梨・白峰高校','茨城・緑野高校','長野・若峰高校','岐阜・青空高校'];
const GUEST_PREFS=['tokyo','chiba','saitama','shizuoka','yamanashi','ibaraki','nagano','gifu'];
// 招待杯専用のIDを使い、既存大会の採番と抽選に影響させない。
function invitationId(table,id) {
  if(Object.hasOwn(table,id))throw new Error(`招待杯のIDが重複しています: ${id}`);
  return id;
}
function guests(state,count) {
  const ids=[],ownPref=state.meta.start?.pref||'kanagawa';
  const candidates=GUEST_PREFS.map((pref,i)=>({pref,name:GUEST_NAMES[i]})).filter(x=>x.pref!==ownPref);
  for(let i=0;i<count;i++){
    let school=Object.values(state.schools).find(s=>s.invitationGuest===i+1);
    if(!school){const id=invitationId(state.schools,`invitation-school-${i+1}`);school=state.schools[id]={id,name:candidates[i].name,area:candidates[i].name.split('・')[0],
      pref:candidates[i].pref,kind:'private',detail:'lazy',roster:[],nationalGuest:true,invitationGuest:i+1,power:8.3-i*.1};}
    ids.push(school.id);
  }
  return ids;
}

// 初日より前にのみ組む。4日目は仮の対戦を予約し、予選後に対戦相手を確定する。
export function ensureInvitationCompetitions(state,profile,year,teams,powerOf) {
  if(!profile||profile.id==='kanagawa-test32-v1'||!Number.isInteger(profile.schoolCount)||profile.schoolCount<8)return [];
  const existing=Object.values(state.comps).filter(c=>c.code==='invitation'&&c.season===year&&c.profile===profile.id);
  if(existing.length)return existing;
  let days=invitationDays(year);
  const camp=state.club?.training?.camp;
  const overlaps=ds=>camp&&ds.some(day=>day>=camp.start&&day<camp.start+3);
  if(overlaps(days)){
    const choices=[24,26,27,28].map(start=>Array.from({length:4},(_,i)=>dayFromDate(year+1,3,start+i)));
    days=choices.find(ds=>ds[0]>=state.clock.day&&!overlaps(ds));
    if(!days)return [];
  }
  const ownPref=state.meta.start?.pref||'kanagawa';
  const local=Object.values(state.schools).filter(s=>!s.nationalGuest&&(s.pref||ownPref)===ownPref);
  if(state.clock.day>days[0]||local.length<profile.schoolCount)return [];
  const ids=[state.ownSchool,...local.map(s=>s.id).filter(id=>id!==state.ownSchool)].slice(0,profile.schoolCount);
  const extra=(8-ids.length%8)%8,all=[...ids,...guests(state,extra)],previous={};
  for(const c of Object.values(state.comps))if(c.code==='invitation'&&c.season===year-1&&c.status==='complete'&&c.champion)
    previous[c.champion]=c.invitation.level;
  const groups=invitationGroups(all.map(id=>({id,power:powerOf(state,id),guest:!!state.schools[id].invitationGuest})),previous),created=[];
  for(const [index,group] of groups.entries()){
    const id=invitationId(state.comps,`invitation-cup-${year}-${index}`),comp={id,code:'invitation',name:`${INVITATION_NAMES[group.level]} ${index+1}組`,kind:'league',season:year,level:0,
      teams:group.teams,rounds:[],table:group.teams.map(team=>[team,0,0,0,0,0,0,0]),status:'active',champion:null,profile:profile.id,
      invitation:{level:group.level,finalized:false},plan:{days:days.slice(),rules:{...INVITATION_GROUP_RULES},maxGrade:2,
        source:'',note:'架空の招待大会',profileLabel:profile.label,sourceYear:2026}};
    state.comps[id]=comp;created.push(comp);
    const rounds=invitationRoundRobin(group.teams);
    rounds.push(group.teams.slice(0,4).map((team,i)=>[team,group.teams[i+4]]));
    rounds.forEach((pairs,r)=>comp.rounds.push(pairs.map(([home,away],pair)=>{
      const mid=invitationId(state.matches,`invitation-match-${year}-${index}-${r}-${pair}`);state.matches[mid]={id:mid,comp:id,round:r+1,day:days[r],home,away,venue:'試験用会場',res:null,own:null,
        rules:{...(r===3?INVITATION_RANK_RULES:INVITATION_GROUP_RULES)},provisional:true};return mid;
    })));
  }
  return created;
}

const rowArray=r=>[r.id,r.played,r.win,r.draw,r.loss,r.gf,r.ga,r.points];
export const invitationPrize=rank=>rank===1?1:rank===2?.5:rank===3||rank===4?.2:0;
export function invitationResultPrize(state,year) {
  const c=Object.values(state.comps||{}).find(c=>c.code==='invitation'&&c.season===year&&c.status==='complete'&&c.teams.includes(state.ownSchool));
  if(!c)return 0;
  return invitationPrize(c.table.findIndex(row=>row[0]===state.ownSchool)+1);
}

export function settleInvitation(state,comp) {
  if(comp.status==='complete')return;
  const groupMatches=comp.rounds.slice(0,3).flat().map(id=>state.matches[id]);
  const a=invitationTable(comp.teams.slice(0,4),groupMatches),b=invitationTable(comp.teams.slice(4),groupMatches);
  comp.table=[...a,...b].map(rowArray);
  if(groupMatches.some(m=>!m.res))return;
  if(!comp.invitation.finalized){
    const pairs=invitationFinalPairs(comp.teams,groupMatches);
    comp.rounds[3].forEach((id,i)=>{state.matches[id].home=pairs[i][0];state.matches[id].away=pairs[i][1];state.matches[id].provisional=false;});
    comp.invitation.finalized=true;
  }
  const finalMatches=comp.rounds[3].map(id=>state.matches[id]);
  if(finalMatches.some(m=>!m.res))return;
  const allRows=new Map([...a,...b].map(r=>[r.id,r]));
  const standings=finalMatches.flatMap(m=>{
    const win=m.res.h!==m.res.a?m.res.h>m.res.a:m.res.pk?.[0]>m.res.pk?.[1];
    return win?[m.home,m.away]:[m.away,m.home];
  });
  comp.table=standings.map(id=>rowArray(allRows.get(id)));
  comp.champion=standings[0];comp.status='complete';
}

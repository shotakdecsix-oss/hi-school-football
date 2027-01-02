import { StandingsTable } from './standingsTable.js';
import {ScreenHelp} from './coachHelp.js';
import {LineIcon} from './lineIcon.js';
import {html,useState} from './vendor/preact-htm.js';
import {dateLabel,calendar} from '../sim/clock.js';
import {seasonCompetitions,opponentId} from '../sim/competitions.js';
import {ownFixtures,shortComp,changeFriendlyFrequency,practiceCandidates,bookPractice,manualPractices,cancelPractice,nextPracticeDay,competitionProgress,schoolDisplayName} from '../sim/coach.js';
import {competitionTitle} from './competitionTitle.js';
import {competitionStyle} from './competitionColors.js';
import {leagueLines,leagueZoneText} from './leagueLines.js';
import {invitationTable} from '../sim/invitationCup.js';
import {fixtureScore,ResultMark} from './resultOverlay.js';
import { TabRow } from './bars.js';
import { CupBracket } from './cupBracket.js';
import { ScheduleList } from './scheduleList.js';
import { seasonMilestones } from '../sim/yearCycle.js';
import { roundLabel, winnerOf } from '../sim/competitions.js';
import { hillSize, ownEntryRound } from '../sim/cupPath.js';
import { seedStatus } from '../sim/cupSeeding.js';


function SchoolBracket({state, comp}) {
  const name=id=>schoolDisplayName(state,id).replace(/(高等学校|高校)(?=（|$)/, '');
  const rounds=comp.plan.days.map((_,i)=>({label:roundLabel(comp,i+1),nodes:comp.bracket[i]?.map(node=>{
    if(node.bye)return {sides:[{id:node.bye,name:name(node.bye),score:'不戦勝'}],winner:node.bye};
    const m=state.matches[node.match], result=m.res&&fixtureScore(m), winner=m.res&&winnerOf(m);
    return {winner,sides:[m.home,m.away].map((id,k)=>({id,name:name(id),score:result?`${result.score[k]}${result.penalties?`(PK${result.penalties[k]})`:''}`:''}))};
  })}));
  const waiting=comp.teams.includes(state.ownSchool)&&!rounds.some(r=>r.nodes?.some(n=>n.sides.some(s=>s.id===state.ownSchool)));
  const entry=waiting?ownEntryRound(state,comp):-1, seed=seedStatus(state,comp);
  return html`<${CupBracket} rounds=${rounds} own=${state.ownSchool} ownLabel="自校" hillSize=${i=>hillSize(comp,i)} note=${seed?html`<p class="cup-note cup-seed">${seed.text}</p>`:null} entryNote=${entry>=0?html`<p class="cup-note">自校は${roundLabel(comp,entry+1)}から登場します。</p>`:null}/>`;
}

function FixtureResult({match,team}) {
  const {label,outcome}=fixtureScore(match,team);
  return html`<span class="fixture-score"><${ResultMark} outcome=${outcome}/> ${label}</span>`;
}

function LeagueMatrix({state,comp}) {
  const teams=comp.table.map(r=>r[0]), games=comp.rounds.flat().map(id=>state.matches[id]);
  const name=id=>schoolDisplayName(state,id);
  function cell(team,opponent) {
    if(team===opponent)return '—';
    const meetings=games.filter(m=>m.home===team&&m.away===opponent||m.home===opponent&&m.away===team);
    return meetings.map(m=>{
      if(!m.res)return html`<span>未</span>`;
      return html`<${FixtureResult} match=${m} team=${team}/>`;
    });
  }
  return html`<table class="compact-standings league-matrix"><thead><tr><th>学校</th>${teams.map(id=>html`<th scope="col">${name(id)}</th>`)}</tr></thead><tbody>${teams.map(id=>html`<tr class=${id===state.ownSchool?'own-row':''}><th scope="row">${name(id)}</th>${teams.map(other=>html`<td>${cell(id,other)}</td>`)}</tr>`)}</tbody></table>`;
}

// 手動の練習試合: 学校の一覧から相手を選ぶ。一覧には強さ（段位）・陣形・スタイル・主な指示だけを出す（選手の能力は出さない）。
export function PracticePicker({state,busy,onChange}) {
  const [sort,setSort]=useState('near'),[query,setQuery]=useState(''),[limit,setLimit]=useState(30),[error,setError]=useState('');
  const all=practiceCandidates(state),booked=manualPractices(state),next=nextPracticeDay(state);
  const list=all.filter(c=>!query||c.name.includes(query)).sort((a,b)=>sort==='strong'?b.power-a.power||a.id.localeCompare(b.id):sort==='weak'?a.power-b.power||a.id.localeCompare(b.id):0);
  const book=id=>{try{setError('');onChange(s=>bookPractice(s,id));}catch(e){setError(e.message);}};
  return html`<section class="practice-picker" aria-label="練習試合の相手を選ぶ"><h2>相手を選ぶ</h2>
    ${booked.map(m=>html`<p class="practice-booked" role="status">${dateLabel(m.day)} ${schoolDisplayName(state,opponentId(state,m))} との練習試合を予定中 <button disabled=${busy} onClick=${()=>onChange(s=>cancelPractice(s,m.id))}>取り消す</button></p>`)}
    <p class="muted">${next===null?'この先8週間に組める土曜日がありません。':`次に組める日 ${dateLabel(next)}`}</p>
    <div class="practice-tools"><label>並び<select aria-label="練習相手の並び" value=${sort} onChange=${e=>setSort(e.currentTarget.value)}><option value="near">自校に近い順</option><option value="strong">強い順</option><option value="weak">弱い順</option></select></label>
      <label>校名<input aria-label="校名で絞る" value=${query} onInput=${e=>{setQuery(e.currentTarget.value);setLimit(30);}} placeholder="校名の一部"/></label></div>
    ${error?html`<p class="error" role="alert">${error}</p>`:null}
    <ul class="practice-list">${list.slice(0,limit).map(c=>html`<li class="practice-row"><span class="practice-name"><b>${c.name}</b><small>（${c.rank}）</small></span><span class="practice-tac">${c.formation} · ${c.styleName}</span><button disabled=${busy||next===null||booked.length>0} onClick=${()=>book(c.id)}>組む</button></li>`)}</ul>
    ${list.length>limit?html`<button onClick=${()=>setLimit(limit+30)}>もっと見る（残り${list.length-limit}校）</button>`:null}${!list.length?html`<p class="empty-state">該当する学校がありません</p>`:null}
  </section>`;
}

function InvitationTable({state,comp}) {
  const games=comp.rounds.slice(0,3).flat().map(id=>state.matches[id]);
  const tables=[comp.teams.slice(0,4),comp.teams.slice(4)].map(group=>invitationTable(group,games));
  const finals=comp.rounds[3].map(id=>state.matches[id]);
  return html`<section aria-label="招待杯"><div class="invitation-standings">${tables.map((rows,i)=>html`<${StandingsTable} class="compact-standings" caption=${i?'B組':'A組'} label=${i?'B組順位表':'A組順位表'} rows=${rows.map((r,n)=>({key:r.id,class:r.id===state.ownSchool?'own-row':'',cells:[n+1,schoolDisplayName(state,r.id),r.played,r.win,r.draw,r.loss,r.gf-r.ga,r.points]}))}/>`)}</div><h3>${comp.status==='complete'?html`<${LineIcon} name="cups"/> 優勝 ${schoolDisplayName(state,comp.champion)}`:'順位決定戦'}</h3>${comp.invitation.finalized?html`<div>${finals.map((m,i)=>html`<p>${i*2+1}・${i*2+2}位 ${schoolDisplayName(state,m.home)} — ${schoolDisplayName(state,m.away)} ${m.res?`${m.res.h}–${m.res.a}${m.res.pk?`（PK ${m.res.pk.join('–')}）`:''}`:'予定'}</p>`)}</div>`:html`<p>予選後に対戦が決まります</p>`}</section>`;
}

function openingLabel(state,comp) {
  const day=comp.plan?.days?.[0];
  if(!Number.isSafeInteger(day)||day<0)return '開幕日未定';
  const d=calendar(day),now=calendar(state.clock.day);
  return `開幕予定 ${d.year===now.year?'':d.year+'/'}${d.month}/${d.date}`;
}
const progressLabel=(state,comp)=>{const p=competitionProgress(state,comp);return p==='未開幕'?openingLabel(state,comp):p;};
const SCHEDULE_ICONS={予定:'week',結果:'report',大会表:'cups',練習試合:'tech'};
export function SchedulePanel({state,busy,onPrepare,onReplay,onSummary,onChange}) {
  const [mode,setMode]=useState('予定'),[selected,setSelected]=useState(''),[table,setTable]=useState('順位表');
  const comps=seasonCompetitions(state).filter(c=>c.code!=='invitation'||c.teams.includes(state.ownSchool)),today=state.clock.day;
  const distance=c=>{const days=(c.plan?.days||[]).flat().filter(Number.isSafeInteger);return days.length?Math.min(...days.map(d=>d>=today?d-today:today-d+1000)):Infinity;};
  const comp=comps.find(c=>c.id===selected)||[...comps].sort((a,b)=>distance(a)-distance(b))[0];
  const lines=leagueLines(comp);
  const fixtures=ownFixtures(state).filter(m=>calendar(m.day).season===calendar(state.clock.day).season&&!!m.res===(mode==='結果')).sort((a,b)=>(a.day-b.day)*(mode==='結果'?-1:1));
  // B196: まだ組まれていない冬の大会と3年生の引退を、予定の日付の順に混ぜて出す
  const rows=mode==='予定'?[...fixtures,...seasonMilestones(state)].sort((a,b)=>a.day-b.day):fixtures;
  return html`<main class="coach-screen schedule-screen soft-ui"><${TabRow} current=${mode} onSelect=${setMode} items=${['予定','結果','大会表','練習試合'].map(t=>({id:t,label:html`<${LineIcon} name=${SCHEDULE_ICONS[t]}/> ${t}`}))}><${ScreenHelp} topic="大会"/></${TabRow}><div class="screen-body" style=${mode==='大会表'&&comp?competitionStyle(comp.code):null}><div class="home-competition-progress" aria-label="大会の状況">${comps.map(c=>html`<span style=${competitionStyle(c.code)}><em class="comp-tag">${shortComp(c)}</em> <b>${progressLabel(state,c)}</b></span>`)}</div>
    ${['予定','結果'].includes(mode)?html`<${ScheduleList} rows=${rows.map(m=>({key:m.id, class:m.milestone?`compact-fixture soft-card year-milestone${m.id==='national'?' comp-row':''}`:'compact-fixture soft-card comp-row', style:m.milestone?(m.id==='national'?competitionStyle('national'):null):competitionStyle(state.comps[m.comp].code), period:html`<time>${dateLabel(m.day).slice(5)}</time>`, content:m.milestone?html`<span class=${m.id==='national'?'match-badge comp-tag':'match-badge'}>${m.badge}</span><strong>${m.label}</strong><span>${m.note}</span>`:html`<span class="match-badge comp-tag">${shortComp(state.comps[m.comp])}</span><strong>${state.comps[m.comp]?.code==='invitation'&&m.round===4&&!state.comps[m.comp].invitation.finalized?'対戦相手未定':schoolDisplayName(state,opponentId(state,m))}</strong>${m.res?html`<${FixtureResult} match=${m} team=${state.ownSchool}/>`:m.day===state.clock.day?html`<span>今日</span>`:null}${m.res?html`<button onClick=${()=>onSummary(m)}>サマリ</button>`:null}<button disabled=${busy||(m.res?!m.own:m.day>state.clock.day)} onClick=${()=>m.res?onReplay(m):onPrepare(m)}>${m.res?'再生':'対戦準備'}</button>`}))} empty=${mode==='結果'?'まだ試合結果はありません':'予定はありません'}/>`:mode==='練習試合'?html`<section class="friendly-settings soft-card"><h2><${LineIcon} name="tech"/> 練習試合の自動設定</h2><label>頻度<select aria-label="練習試合の頻度" value=${state.club.coach.friendly} disabled=${busy} onChange=${e=>onChange(s=>changeFriendlyFrequency(s,e.currentTarget.value))}><option value="monthly">月1回</option><option value="weekly">毎週</option><option value="none">なし</option></select></label><p>公式戦のない土曜に組みます。</p></section><${PracticePicker} state=${state} busy=${busy} onChange=${onChange}/>`:comp?html`<div class="competition-controls"><select class="comp-select" aria-label="大会" value=${comp.id} onChange=${e=>{setSelected(e.currentTarget.value);setTable('順位表');}}>${comps.map(c=>html`<option value=${c.id}>${competitionTitle(c.name)}</option>`)}</select><span>${comp.status==='complete'?'終了':competitionProgress(state,comp)==='未開幕'?openingLabel(state,comp):'進行中'}</span>${comp.kind==='league'&&comp.code!=='invitation'?html`<div class="match-tabs">${['順位表','星取表'].map(v=>html`<button aria-pressed=${table===v} onClick=${()=>setTable(v)}>${v}</button>`)}</div>`:null}</div>
      ${comp.code==='invitation'?html`<${InvitationTable} state=${state} comp=${comp}/>`:comp.kind==='league'&&table==='星取表'?html`<${LeagueMatrix} state=${state} comp=${comp}/>`:comp.kind==='league'?html`${lines?html`<p class="league-line-legend">${[leagueZoneText(lines.up,'昇格'),leagueZoneText(lines.down,'降格')].filter(Boolean).join(' ／ ')}</p>`:null}<${StandingsTable} class="compact-standings" label="順位表" rows=${comp.table.map((r,i)=>({key:r[0],class:[r[0]===state.ownSchool?'own-row':'',lines?.up?.fixed&&i+1===lines.up.boundary?'league-up-line':'',lines?.down?.fixed&&i===lines.down.boundary?'league-down-line':'',lines?.up?.compare===i+1||lines?.down?.compare===i+1?'league-compare':''].filter(Boolean).join(' '),cells:[i+1,schoolDisplayName(state,r[0]),r[1],r[2],r[3],r[4],r[5]-r[6],r[7]]}))}/>`:html`<${SchoolBracket} key=${comp.id} state=${state} comp=${comp}/>`}
    `:html`<p>大会日程のない旧セーブです。</p>`}</div></main>`;
}

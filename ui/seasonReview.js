import {GuideMessage} from './guide.js';
import {weeklyTalkLine} from '../sim/talkView.js';
import {ArcEndingReport} from './arc.js';
import {arcEnding} from '../sim/arcView.js';
import {YearEventReport} from './yearEvent.js';
import {VendorVisitReport} from './vendorVisit.js';
import {SponsorReport} from './sponsor.js';
import {competitionTitle} from './competitionTitle.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {compEndText} from './compEndPopup.js';
import {LeagueVerdict} from './autumn.js';
import {campName} from '../sim/clubActivities.js';
import {CampSummary} from './campResult.js';
import {TraitGains} from './traitReadout.js';
import {starsLabel} from '../sim/playerPresentation.js';
import {Portrait} from './portrait.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {LEVELS,eventLabel,destinationOf} from '../sim/careers.js';
import {WHY_LABEL} from '../sim/suspensions.js';
import {breakthroughPhrases} from './breakthroughPopup.js';
import {yearAwards} from '../sim/yearAwards.js';
import {targetLabel} from '../sim/newTeamGoal.js';
import {GrowthPeriod,WeeklyGrowth,growthArrows} from './coachParts.js';
import {weekArrows} from '../sim/trainingFeel.js';
import {competitionProgress} from '../sim/coach.js';
import {html,useState} from './vendor/preact-htm.js';
import {dateLabel} from '../sim/clock.js';
import {MENUS} from '../sim/training.js';
import {seasonReview,periodSummary} from '../sim/seasonReview.js';
import {INJURIES} from '../sim/injuries.js';
import {careerLabel} from '../sim/generation.js';
import {Radar} from './players.js';
import {winnerOf} from '../sim/competitions.js';
import {weekMatches,ResultMark} from './resultOverlay.js';
import {primaryPosition} from '../sim/players.js';
import {transitionReason} from '../sim/seasonTransition.js';
import {ConversionReport} from './conversion.js';
import {judgeTarget,judgeExtra} from '../sim/yearGoals.js';
import {RetirementCeremony,matchLabel} from './ceremonies.js';
import {RetirementIntro} from './retirement.js';
import {LineIcon} from './lineIcon.js';
import {schoolKit} from '../data/kits.js';
import {WeekSteps} from './feel.js';
import {ReportReveal} from './hsReveal.js';
import { TabRow } from './bars.js';
import {SEASON_FOCUS} from '../sim/trainingSeason.js';
export const playTimeLabel=seconds=>`${Math.floor(seconds/3600)}時間${Math.floor(seconds%3600/60)}分`;
function Summary({summary,officialOnly=false}) {
  const t=summary.tally;
  return html`<p>${dateLabel(summary.from)} 〜 ${dateLabel(Math.max(summary.from,summary.to-1))}</p>
    <p><strong>${t.played}試合 · ${t.win}勝 ${t.draw}分 ${t.loss}敗</strong> ／ ${t.gf}得点 ${t.ga}失点</p>
    <p class="muted">PK戦は引き分けに含む（PK勝ち ${t.pkWin}・負け ${t.pkLoss}）。${officialOnly?'公式戦のみ。':'練習試合を含む。'}</p>`;
}
// 成長報告の冒頭: 期間と、伸びた選手の具体的な変化（伸びた選手から読み始める）
export function topChanges(changes,n=3) {
  const by=new Map();
  for(const [id,k,b,a] of changes) {
    if(a<=b)continue;
    if(!by.has(id))by.set(id,{id,total:0,abilities:new Map()});
    const row=by.get(id),gain=a-b;
    row.total+=gain;
    row.abilities.set(k,(row.abilities.get(k)||0)+gain);
  }
  return [...by.values()].sort((x,y)=>y.total-x.total||x.id.localeCompare(y.id)).slice(0,n)
    .map(({id,total,abilities})=>({id,total,list:[...abilities].sort(([k,a],[l,b])=>b-a||k-l).slice(0,2)}));
}
// B138: 週報の先頭に、今週の試合と大会の結果。
function WeekMatches({state,summary}) {
  const rows=weekMatches(state,summary.from,summary.to);
  if(!rows.length)return null;
  return html`<section class="week-matches" aria-label="今週の試合" style=${`--rc:${schoolKit(state.schools[state.ownSchool],state.ownSchool).main}`}><h3>今週の試合 <small>${rows.length}試合</small></h3><ul>${rows.map(r=>html`<li key=${r.id}><${ResultMark} outcome=${r.outcome}/><b>${r.label}</b><span>${r.opponent}</span><small>${r.date} · ${r.competition}</small>${r.progress?html`<strong>${r.progress}</strong>`:null}</li>`)}</ul></section>`;
}
function ReportHeadline({state,report,summary,changes}) {
  const [top]=topChanges(changes,1);
  const player=top&&state.persons[top.id], name=Array.isArray(player?.name)?player.name.join(' '):player?.name;
  const injured=state.inbox.filter(e=>e.kind==='injury'&&!e.params.recovered&&e.day>=summary.from&&e.day<=report.day&&e.params.until>report.day).length;
  const losses=summary.tally.loss+summary.tally.pkLoss;
  const caution=injured?`負傷離脱 ${injured}件`:losses?`敗戦 ${losses}試合`:null;
  const growth=name?`最も伸びた選手 ${name} ${Object.values(ABILITY_LABELS)[top.list[0][0]]}${report.kind==='growth'?weekArrows(state.inbox,report)(top.id,top.list[0][0]):growthArrows(top.list[0][1])}`:'能力の変化なし';
  const talkLine=report.kind==='growth'?weeklyTalkLine(state,report):null;
  return html`<p class="report-headline"><strong>${growth}</strong>${caution?html` ／ ${caution}`:null}</p>${talkLine?html`<p class="report-talk">${talkLine}</p>`:null}`;
}
function WeekChange({state,summary,changes,weekly,playerSnapshots,report}) {
  const top=topChanges(changes),labels=Object.values(ABILITY_LABELS),arrows=weekly?weekArrows(state.inbox,report):null;
  return html`<div class="week-change"><h3>${weekly?'今週':'今月'}の変化 <small>${dateLabel(summary.from)}〜${dateLabel(Math.max(summary.from,summary.to-1))}</small></h3>
    ${top.length?html`<ul>${top.map(t=>html`<li><${Portrait} player=${state.persons[t.id]} size=${28} mood=${2}/><b><${PlayerLabel} player=${state.persons[t.id]} grade=${true} snapshot=${playerSnapshots?.[t.id]}/></b><span>${t.list.map(([k,gain])=>`${labels[k]} ${arrows?arrows(t.id,k):growthArrows(gain)}`).join('　')}</span></li>`)}</ul>`:html`<p>変化なし</p>`}</div>`;
}
// 卒業生の報告のうち、サクセスで育てられる選手（B69。プロ入りした年の人。GK はサクセス未対応）
export function successTargets(state,report) {
  if(report?.kind!=='alumni')return [];
  return report.params.items.filter(it=>['gradpro','turnpro'].includes(it.note)&&state.persons[it.id]&&primaryPosition(state.persons[it.id])!=='GK').map(it=>it.id);
}
export function ReportScreen({state,report,busy,onChange,onAcknowledge,onAct,onPage,onSuccess,readOnly=false}) {
  const [tab,setTab]=useState('概要'),[group,setGroup]=useState('入部'),[member,setMember]=useState(null);
  if(!report)return null;
  if(report.kind==='trainingSeason'){
    const labels=Object.values(ABILITY_LABELS), focus=SEASON_FOCUS[report.params.focus];
    return html`<section class="period-report coach-report soft-ui" aria-label="鍛錬期の成長報告"><header><h2>${report.params.window==='winter'?'冬':'夏'}の鍛錬 · ${focus.name}</h2></header><div class="report-body" style="max-height:55vh"><p>能力の増加合計（押すと内訳）</p><div class="report-member-grid">${report.params.rows.map(({id,gains})=>html`<details key=${id}><summary>${Array.isArray(state.persons[id]?.name)?state.persons[id].name.join(" "):state.persons[id]?.name||id} +${(gains.reduce((a,b)=>a+b,0)/10).toFixed(1)}</summary><span>${gains.map((n,k)=>n?`${labels[k]} +${(n/10).toFixed(1)}`:'').filter(Boolean).join(' · ')||'変化なし'}</span></details>`)}</div></div><footer><button disabled=${busy} onClick=${()=>onAcknowledge(report.id)}>確認</button></footer></section>`;
  }
  if(report.kind==='yearEvent')return html`<${YearEventReport} state=${state} report=${report} onAcknowledge=${onAcknowledge} onPage=${onPage||(()=>onAcknowledge(report.id))}/>`;
  if(report.kind==='vendor')return html`<${VendorVisitReport} state=${state} report=${report} onAcknowledge=${onAcknowledge} onPage=${onPage||(()=>onAcknowledge(report.id))}/>`;
  if(report.kind==='sponsor')return html`<${SponsorReport} state=${state} report=${report} onAcknowledge=${onAcknowledge} onPage=${onPage||(()=>onAcknowledge(report.id))}/>`;
  if(report.kind==='arc'){const ending=arcEnding(state,report);return html`<section class="period-report coach-report soft-ui" aria-label="ニュースの本文"><header><h2><${LineIcon} name="story"/> 続きもの 結末</h2><small>${dateLabel(ending?.day??report.day)}</small></header><div class="report-body">${ending?html`<${ArcEndingReport} ending=${ending}/>`:html`<p>記録が残っていません。</p>`}</div><footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button></footer></section>`;} // B79-A4
  if(report.kind==='retirement'){
    const list=html`<${RetirementCeremony} key=${report.id} state=${state} report=${report} busy=${busy} readOnly=${readOnly} onChange=${onChange} onAcknowledge=${onAcknowledge}/>`;
    // 当日の報告だけ、一覧の前に場面を流す（ニュースから読み直すときは一覧だけ）
    return readOnly?list:html`<${RetirementIntro} key=${report.id} state=${state} report=${report}>${list}<//>`;
  }
  const targets=onSuccess?successTargets(state,report):[];
  const weekly=report.kind==='growth',monthly=report.kind==='monthly',generation=report.kind==='generation';
  const summary=weekly?report.params.summary:monthly?report.params:null,changes=weekly?report.params.changes:monthly?report.params.changes:[],ids=[...new Set(changes.map(c=>c[0]))];
  const playerSnapshots=weekly?report.params.playerSnapshots:undefined;
  const traitGains=weekly||monthly?(report.params.traits||[]):[];
  const ratings=weekly?(report.params.ratings||[]):[];
  const title={injury:report.params.recovered?'選手の復帰':'選手の怪我',camp:`${campName(report.day)}の報告`,alumni:'卒業生のキャリア',league:'県リーグの昇降格',suspension:'出場停止',compEnd:compEndText(state,report).title,birthday:'選手の誕生日',growth:'週次報告',monthly:'月次報告',generation:'卒業・新入生の入部',recruiting:'視察・勧誘の開始'}[report.kind]||'報告';
  const tabs=weekly||monthly?['概要','成長','練習',...(traitGains.length?['スキル']:[]),...(ratings.length?['評価の変動']:[])]:generation?['概要','メンバー']:['概要'];
  const members=generation?(group==='入部'?report.params.entrants:report.params.graduates):[];
  const detail = html`${tabs.length>1?html`<${TabRow} current=${tab} onSelect=${setTab} items=${tabs.map(t=>({id:t,label:t}))}/>`:null}${weekly||monthly||generation?html`<${LabelHelpLink}/>`:null}
    ${tab==='概要'&&weekly&&report.params.positionChanges?.length?html`<${ConversionReport} state=${state} report=${report}/>`:null}
    ${tab==='概要'?report.kind==='compEnd'?html`<dl class="comp-end-result"><div><dt>優勝</dt><dd>${compEndText(state,report).champion}</dd></div><div><dt>準優勝</dt><dd>${compEndText(state,report).runnerUp}</dd></div></dl>`:report.kind==='cupSeed'?html`<${GuideMessage}><p>${report.params.text}</p><//>`:report.kind==='birthday'?html`<div class="report-member-grid">${report.params.players.map(id=>html`<div><${Portrait} player=${state.persons[id]}/><b><${PlayerLabel} player=${state.persons[id]} grade=${true}/></b>${onAct&&report.day===state.clock.day?html`<button onClick=${()=>onAct(id)}>行動へ</button>`:null}</div>`)}</div><${GuideMessage}><p>当日は「行動」から誕生日を祝えますよ。</p><//>`:report.kind==='injury'?html`<${Portrait} player=${state.persons[report.params.id]} size=${68}/><h3><${PlayerLabel} player=${state.persons[report.params.id]} grade=${true}/></h3><${GuideMessage}><p>${report.params.recovered?'練習・試合に復帰しました！':`${INJURIES[report.params.kind].name}で離脱します。復帰予定は${dateLabel(report.params.until)}です。`}</p><//>`:report.kind==='league'?html`<h3>${report.params.year}年度 県リーグの結果</h3><${LeagueVerdict} params=${report.params}/><p>${report.params.from}で${report.params.rank}位。${{up:'昇格',down:'降格',stay:'残留'}[report.params.move]}です${report.params.move==='stay'?`（来季も${report.params.to}）`:`（来季は${report.params.to}）`}。</p>${report.params.k1Up.length||report.params.k1Down.length?html`<h4>K1の入れ替え</h4><ul class="alumni-news">${report.params.k1Up.map(id=>html`<li key=${id}>昇格: ${state.schools[id]?.name}</li>`)}${report.params.k1Down.map(id=>html`<li key=${id}>降格: ${state.schools[id]?.name}</li>`)}</ul>`:null}`:report.kind==='suspension'?html`<h3>次の試合は出場停止</h3><ul class="alumni-news">${report.params.items.map(it=>html`<li key=${it.id}><${PlayerLabel} player=${state.persons[it.id]} grade=${true}/>: ${WHY_LABEL[it.why]}（同じ大会の次の1試合）</li>`)}</ul><${GuideMessage}><p>出場停止の選手はスタメン・控えに入れられません。確認してくださいね。</p><//>`:report.kind==='alumni'?html`<h3>${report.params.year}年度 卒業生のキャリア</h3><ul class="alumni-news">${report.params.items.map(it=>html`<li key=${it.id}><${PlayerLabel} player=${state.persons[it.id]} grade=${true}/>（${it.age}歳）: ${eventLabel(it.note,state.archive.alumni?.[it.id]?.grad.role)}${['retire','work'].includes(it.note)?'':`（${destinationOf(state,it.id,report.params.year)||LEVELS[it.to]}）`}${targets.includes(it.id)?html` <b class="success-mark">サクセス対象</b>`:null}</li>`)}</ul>`:report.kind==='camp'?html`<${CampSummary} state=${state} report=${report}/>`:summary?html`<${WeekChange} state=${state} summary=${summary} changes=${changes} weekly=${weekly} playerSnapshots=${playerSnapshots} report=${report}/><${Summary} summary=${summary}/><div class="report-highlight"><b>${ids.length}人に成長の手応え</b>${traitGains.length?html`<p><button onClick=${()=>setTab('スキル')}>${traitGains.length}人のスキルを記録 · 詳しく見る</button></p>`:null}${report.params.breakthroughs?.map(({id,trigger})=>html`<p><strong><${PlayerLabel} player=${state.persons[id]} grade=${true} snapshot=${playerSnapshots?.[id]}/></strong>が${breakthroughPhrases[trigger]}飛躍しました。</p>`)}${ratings.length?html`<p>評価が変動した選手 ${ratings.length}人</p>`:null}<p>${ids.length?'「成長」から選手ごとの変化を見られます。':'練習を積み重ねています。能力の変化がない週もあります。'}</p></div>`:generation?html`<div class="generation-counts"><span>卒業<strong>${report.params.graduates.length}人</strong></span><span>入部<strong>${report.params.entrants.length}人</strong></span><span>声かけから<strong>${report.params.recruited?.length||0}人</strong></span></div><p>在校生は進級し、新入生が加わりました。卒業生の記録は「部」に残ります。</p>`:html`<${GuideMessage}><p>10月から来春のチームを考えましょう。「部」から、1日1行動で視察や声かけができます。推薦枠はなく、声かけは確約ではありません。進学先は本人が選びます。</p><//>`:tab==='スキル'?html`<${TraitGains} state=${state} gains=${traitGains}/>`:tab==='成長'?(playerSnapshots?html`<${WeeklyGrowth} state=${state} report=${report}/>`:html`<${GrowthPeriod} state=${state} through=${report.day}/>` ):tab==='評価の変動'?html`<div class="report-member-grid">${ratings.map(r=>html`<div><${Portrait} player=${state.persons[r.id]}/><span><b><${PlayerLabel} player=${state.persons[r.id]} grade=${true} snapshot=${playerSnapshots?.[r.id]}/></b><small>${starsLabel(r.from[0])} · ${r.from[1]} → ${starsLabel(r.to[0])} · ${r.to[1]}</small></span></div>`)}</div>`:tab==='練習'?html`<div class="report-menu-grid">${Object.entries(weekly?report.params.menus:summary.menus).map(([key,n])=>html`<article><b>${MENUS[key]?.name||'試合'}</b><span>${key==='match'?`${n}日・練習なし`:`${n*2}コマ`}</span></article>`)}</div>`:html`${generation?html`<div class="match-tabs">${['入部','卒業'].map(g=>html`<button aria-pressed=${group===g} onClick=${()=>{setGroup(g);}}>${g}</button>`)}</div>`:null}<div class="report-member-grid">${members.map(id=>html`<button aria-pressed=${member===id} onClick=${()=>setMember(id)}><${Portrait} player=${state.persons[id]} mood=${generation&&group==='入部'?2:undefined}/><b><${PlayerLabel} player=${state.persons[id]} grade=${true}/></b></button>`)}</div>${members.includes(member)?html`<section><h3><${PlayerLabel} player=${state.persons[member]} grade=${true}/> · ${primaryPosition(state.persons[member])}</h3>${generation&&group==='卒業'?html`<p>卒業後の進路：${careerLabel(state.persons[member])}</p>`:null}<${Radar} player=${state.persons[member]}/></section>`:null}`}
  `;
  return html`<${ReportReveal} state=${state} report=${report}><section class="period-report coach-report soft-ui" aria-label=${readOnly?'ニュースの本文':'定期報告'}>
    <header><h2><${LineIcon} name="report"/> ${title}</h2><small>${dateLabel(report.day)}${generation?html` · ${readOnly?'保存した報告':'上のボタンで確認して続けられます'}${playerSnapshots?' · 学年・調子は報告時点':''}`:null}</small></header>
    <div class="report-body">${weekly&&summary?html`<${WeekMatches} state=${state} summary=${summary}/>`:null}${weekly?html`<${WeekSteps} state=${state} report=${report}/>`:null}${summary?html`<${ReportHeadline} state=${state} report=${report} summary=${summary} changes=${changes}/>
      <details class="report-details"><summary>詳しく見る</summary>${detail}</details>`:detail}</div>
    ${readOnly?html`<footer><button onClick=${()=>onAcknowledge(report.id)}>ニュースへ戻る</button>${targets.length?html`<button class="primary success-open" disabled=${busy} onClick=${onSuccess}>サクセスで育てる</button>`:null}</footer>`:null}
  </section><//>`;
}

export const extraTitle=x=>({seniors:'3年生全員が公式戦に出る',grow:'選手を伸ばす',scout:'来年の穴を埋める視察',goals:'公式戦の得点力',rival:'ライバルに勝つ'}[x.kind]||'追加目標');
function YearAwards({state,review,live}) {
  const a=yearAwards(state,review,live),rec=t=>`${t.played}試合 ${t.win}勝${t.draw}分${t.loss}敗・得点${t.gf}`;
  return html`<section class="year-awards" aria-label="今年の表彰"><h3><${LineIcon} name="cups"/> 今年の表彰</h3>
    ${a.growth.length?html`<div class="award-row">${a.growth.map(r=>html`<article key=${r.id} class="soft-card"><${Portrait} player=${state.persons[r.id]} size=${56} mood=${2}/><small>一番伸びた選手</small><b><${PlayerLabel} player=${state.persons[r.id]}/></b>${r.to===undefined?null:html`<span>総合力 ${r.from.toFixed(1)} → ${r.to.toFixed(1)}</span>`}</article>`)}</div>`:null}
    ${a.scorer&&state.persons[a.scorer.id]?html`<p>チーム得点王 <b><${PlayerLabel} player=${state.persons[a.scorer.id]}/></b> ${a.scorer.g}得点</p>`:null}
    ${a.best?html`<p>今年の1試合 <b>${matchLabel(state,a.best)}</b></p>`:null}
    <p>今年 ${rec(a.tally)}</p>${a.prev?html`<p>前の年 ${rec(a.prev)}</p>`:null}
  </section>`;
}
export function SeasonReviewScreen({state,onClose,onExport,onNext,busy,record=null}) {
  const [tab,setTab]=useState('表彰'),review=record||seasonReview(state),reason=onNext?transitionReason(state):'';
  const goal=state.club.coach.goal?.year===review.year?state.club.coach.goal:state.archive.records[`goal:${review.year}`];
  const teamGoal=goal?.targets.find(t=>t.newTeam),teamDone=teamGoal&&(goal.final?.result.find(r=>r.newTeam)??judgeTarget(state,teamGoal,true)).status==='achieved';
  function assess(c){
    const target=goal?.targets.find(t=>t.comp===c.id&&!t.newTeam);
    if(!target)return '目標なし';
    const wins=Object.values(state.matches).filter(m=>m.comp===c.id&&winnerOf(m)===state.ownSchool).length;
    const achieved=target.kind==='reach'?judgeTarget(state,target,true).status==='achieved':target.kind==='rank'?c.rank>0&&c.rank<=target.value:wins>=target.value;
    return `目標 ${target.kind==='reach'?`ベスト${target.value}`:`${target.value}${target.kind==='rank'?'位以内':'勝'}`} · ${achieved?'達成':'未達'}`;
  }
  const extraLines=(goal?.extras||[]).map(x=>{const r=goal.final?.extras?.find(e=>e.id===x.id)||judgeExtra(state,x,!!goal.final);return `${extraTitle(x)} · ${{achieved:'達成',missed:'未達',void:'対象外（判定材料なし）',onTrack:'達成圏内',pending:'進行中'}[r.status]} ／ ${r.text}`;});
  const rw=goal?.final?.reward;if(rw?.amount>0)extraLines.push(`目標達成の追加支給 ${rw.amount}万円（${rw.items.map(i=>i.what).join('・')}。翌年度の予算に加算済み）`);
  const squad=state.archive.seasons.find(s=>s.year===review.year)?.squad||[];
  return html`<section class="period-report coach-report soft-ui" aria-label="年度末の振り返り"><header><h2><${LineIcon} name="week"/> ${review.year}年度の振り返り</h2><small>${record?'記録した年度の結果です':'確認後に卒業・入部して翌年度へ進めます'}</small></header><${TabRow} current=${tab} onSelect=${setTab} items=${['表彰','成績',...(record?['当時の部員']:[])].map(t=>({id:t,label:t}))}/><div class="report-body"><${LabelHelpLink}/>${tab==='成績'?html`<${Summary} summary=${record?periodSummary(state,review.summary.from,review.summary.to,true):review.summary} officialOnly=${true}/><div class="report-menu-grid">${review.competitions.map(c=>html`<article><b>${competitionTitle(c.name)}</b><span>${competitionProgress(state,state.comps[c.id])}</span><small>${assess(c)}</small></article>`)}</div>${extraLines.length?html`<div class="goal-extra-lines"><b>物語の目標</b>${extraLines.map(l=>html`<p>${l}</p>`)}</div>`:null}`:tab==='表彰'?html`${teamGoal?html`<div class=${`soft-card newteam-result ${teamDone?'done':''}`}><b>新チームの目標: ${targetLabel(state,teamGoal)}</b><span>${teamDone?'達成！ 翌年度に勧誘する選手の入部の見込みが上がります':'未達'}</span></div>`:null}<${YearAwards} state=${state} review=${review} live=${!record}/>`:html`<div class="report-member-grid">${squad.map(([id,no,pos,grade])=>html`<div><${Portrait} player=${state.persons[id]}/><span><b>${no} <${PlayerLabel} player=${state.persons[id]}/></b><small>${grade}年 · ${pos}</small></span></div>`)}</div>`}${reason?html`<p class="notice">${reason}</p>`:null}</div><footer class="actions"><button onClick=${onClose}>${record?'年度一覧へ':'ホームへ'}</button><button disabled=${busy} onClick=${onExport}>セーブを書き出す</button>${onNext?html`<button class="primary" disabled=${busy||!!reason} onClick=${onNext}>卒業・入部して翌年度へ</button>`:null}</footer></section>`;
}

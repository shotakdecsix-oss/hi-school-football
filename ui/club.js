import {html,useState} from './vendor/preact-htm.js';
import {KIT_PALETTE,KIT_PATTERNS,KIT_PRESETS,schoolKit,matchKits} from '../data/kits.js';
import {SeasonReviewScreen} from './seasonReview.js';
import {careerLabel} from '../sim/generation.js';
import {destinationOf} from '../sim/careers.js';
import {Portrait} from './portrait.js';
import {InteractionHistory} from './interactionHistory.js';
import {Radar} from './players.js';
import {primaryPosition} from '../sim/players.js';
import {birthdayLabel} from '../sim/birthdays.js';
import {officialPlayerStats} from '../sim/friendly.js';
import {emptyMatchStats} from '../sim/training.js';
import {shortComp,goalOptions,reachOptions,chooseGoal,goalProgress} from '../sim/coach.js';
import {extraCandidates,chooseExtra,reviseExtra,judgeExtra,judgeTarget,canRevise,newlyAchieved,markNotified} from '../sim/yearGoals.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {dateLabel} from '../sim/clock.js';
import {Operations} from './operations.js';
import {AlumniList} from './alumni.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';

const STATUS_LABEL={achieved:'達成確定',onTrack:'達成圏内',pending:'進行中',missed:'未達',void:'対象外'};
const NEXT_CHECK={rival:'次にその学校と公式戦で当たったあと',seniors:'次の公式戦のあと',grow:'毎日の練習のあと（確定した伸びだけ）',scout:'視察するたび（10〜3月）',goals:'次の公式戦のあと'};
function StatusBadge({status}) {return html`<em class=${`goal-status goal-${status}`}>${STATUS_LABEL[status]||status}</em>`;}
function ExtraCards({state,busy,onChange}) {
  const goal=state.club.coach.goal,x=goal.extras?.[0],cands=extraCandidates(state),revising=canRevise(state);
  const [pick,setPick]=useState(false);
  const list=(cb,label)=>html`<div class="story-goals">${cands.filter(c=>!x||c.id!==x.id).map(c=>html`<article><q>${c.line}</q><small>${c.speaker}</small><h4>${c.title}</h4><p>${c.note}</p>
    <button disabled=${busy} onClick=${async()=>{if(await onChange(s=>cb(s,c.id)))setPick(false);}}>${label}</button></article>`)}${!cands.length?html`<p class="muted">いまは候補がありません（前年度の公式戦が少ない・3年生がいない場合など）。</p>`:null}</div>`;
  if(!x||pick)return html`<section class="story-goal"><h3>物語の目標（任意・1件）</h3><p class="muted">部員・OBの声から選べます。選ばなくても進められます。${pick&&x?'選び直すと、変更前の目標は記録に残ります。':''}</p>${list(x?reviseExtra:chooseExtra,x?'この目標に変える':'引き受ける')}${pick?html`<button onClick=${()=>setPick(false)}>やめる</button>`:null}</section>`;
  const r=judgeExtra(state,x),cand=cands.find(c=>c.id===x.id);
  return html`<section class="story-goal"><h3>物語の目標</h3><article class=${`goal-card goal-${r.status}`}><header><b>${extraTitle(state,x)}</b><${StatusBadge} status=${r.status}/></header>
    <p>${r.text}</p><small>対象期間: ${dateLabel(x.startDay)}〜${dateLabel(x.deadlineDay)} ／ 根拠: ${r.reason||'試合・練習の記録'} ／ 次に確認: ${NEXT_CHECK[x.kind]}</small>
    ${r.status==='achieved'?html`<small>達成は確定です（年度末まで取り消されません）。</small>`:r.status==='onTrack'?html`<small>達成圏内です。確定ではありません。</small>`:null}
    ${goal.revision?html`<small>夏に見直し済み（変更前: ${goal.revision.from.kind}）${goal.revision.noReward?' ／ すでに条件を満たす値への変更のため報酬対象外':''}</small>`:null}
    ${revising?html`<button disabled=${busy} onClick=${()=>setPick(true)}>夏の見直し（1回だけ）</button>`:null}</article></section>`;
}
function extraTitle(state,x) {
  if(x.kind==='seniors')return '3年生全員が公式戦に出る';
  if(x.kind==='grow'){const p=state.persons[x.target.id];return `${p?p.name.join(' '):'選手'}の${ABILITY_LABELS[x.target.ab]}を伸ばす`;}
  if(x.kind==='rival')return `ライバル${state.schools[x.target.school]?.name||''}に勝つ`;
  if(x.kind==='scout')return `来年の穴を埋める候補を${x.target.n}人視察`;
  return `公式戦の得点力（1試合${x.target.perMatch.toFixed(1)}点以上）`;
}
function ClubGoals({state,busy,onChange}) {
  const [editing,setEditing]=useState(false),goal=state.club.coach.goal,fresh=newlyAchieved(state);
  if(!goal||editing)return html`<div class="goal-options"><h2>今季の部目標を選ぶ（結果の目標・学校）</h2><div>
    ${[...goalOptions(state),...reachOptions(state)].map(o=>html`<article><h3>${o.label}</h3>
      ${o.targets.map(t=>html`<p>${shortComp(state.comps[t.comp])} ${t.kind==='rank'?`${t.value}位以内`:t.kind==='reach'?`ベスト${t.value}`:`${t.value}勝`}</p>`)}
      <button disabled=${busy} onClick=${async()=>{if(await onChange(s=>chooseGoal(s,o.level)))setEditing(false);}}>この目標にする</button>
    </article>`)}
  </div></div>`;
  return html`<section class="goal-progress">${fresh.length?html`<aside class="goal-celebrate" role="status"><b>🎉 達成</b> ${fresh.map(x=>extraTitle(state,x)).join('、')} <button disabled=${busy} onClick=${()=>onChange(markNotified)}>確認した</button></aside>`:null}
    <header><h2>${goal.year}年度 · ${goal.label}の目標</h2><button onClick=${()=>setEditing(true)}>選び直す</button></header>
    <div>${goal.targets.map(t=>{const r=judgeTarget(state,t);return html`<article class=${`goal-${r.status}`}><b>${shortComp(state.comps[t.comp])} <${StatusBadge} status=${r.status}/></b><span>${r.text}</span></article>`;})}</div>
    <${ExtraCards} state=${state} busy=${busy} onChange=${onChange}/>
  </section>`;
}
function GraduateDetail({state,player,onClose}) {
  const stats=officialPlayerStats(state).get(player.id)||emptyMatchStats(),body=player.play.body;
  return html`<section class="coach-screen"><header class="screen-tabs"><button onClick=${onClose}>‹ 卒業生一覧</button><h2><${PlayerLabel} player=${player}/></h2></header>
    <div class="screen-body"><div class="person-profile"><${Portrait} player=${player} size=${96}/><div>
      <p>${primaryPosition(player)} · ${careerLabel(player)}</p>${destinationOf(state,player.id)?html`<p>現在の所属 ${destinationOf(state,player.id)}</p>`:null}<p>生年月日 ${birthdayLabel(player.born)}</p><p>${body.h}cm ／ ${body.foot==='left'?'左':'右'}利き</p>
      <p>高校での公式戦通算 ${stats.apps}試合 · ${stats.min}分 · ${stats.g}得点 · ${stats.a}アシスト</p>
    </div></div><${LabelHelpLink}/><${AlumniList} state=${state} onlyId=${player.id}/><${Radar} player=${player}/><${InteractionHistory} player=${player}/></div></section>`;
}
function KitSettings({state,busy,onChange}) {
  const kit=schoolKit(state.schools[state.ownSchool],state.ownSchool);
  const set=(key,v)=>onChange(s=>{const n=structuredClone(s),sc=n.schools[n.ownSchool],k={...schoolKit(sc,n.ownSchool)};if(v)k[key]=v;else delete k[key];sc.kit=k;return n;});
  const [pend,setPend]=useState(null);
  const preset=k=>onChange(s=>{const n=structuredClone(s);n.schools[n.ownSchool].kit=structuredClone(k);return n;});
  const swatch=(c,on,click,label)=>html`<button type="button" aria-label=${label||c} aria-pressed=${on} disabled=${busy} class=${`kit-swatch${on?' on':''}`} style=${`background:${c}`} onClick=${click}></button>`;
  const row=(key,label,auto)=>html`<div class="kit-row"><b>${label}</b><div class="kit-palette">${auto?html`<button type="button" aria-pressed=${!kit[key]} disabled=${busy} onClick=${()=>set(key,null)}>自動</button>`:null}${KIT_PALETTE.map(c=>swatch(c,kit[key]===c,()=>set(key,c)))}<input type="color" aria-label=${label+'を自由に選ぶ'} value=${kit[key]||'#ffffff'} disabled=${busy} onChange=${e=>set(key,e.currentTarget.value)}/></div></div>`;
  const pat=(key,sk,label)=>html`<div class="kit-row"><b>${label}</b> <select aria-label=${label} value=${kit[key]||''} disabled=${busy} onChange=${e=>{const v=e.currentTarget.value;set(key,v||null);if(v&&!kit[sk])set(sk,'#ffffff');}}>${KIT_PATTERNS.map(([v,n])=>html`<option value=${v}>${n}</option>`)}</select></div>${kit[key]?row(sk,label.replace('柄','')+'柄の2色目'):null}`;
  const pv=matchKits([kit,{main:'#3b7bf0',alt:'#ffffff'}],0)[0],pa=matchKits([{main:kit.alt,alt:kit.main,mainShorts:kit.altShorts,mainSocks:kit.altSocks,mainPat:kit.altPat,mainSub:kit.altSub},{main:'#3b7bf0',alt:'#ffffff'}],0)[0];
  const chip=(k,t)=>html`<span class="kit-chip"><span class="kit-shirt" style=${`background:${k.pat?(k.pat==='h'?`repeating-linear-gradient(180deg,${k.shirt} 0 .25rem,${k.sub} .25rem .5rem)`:k.pat==='v'?`repeating-linear-gradient(90deg,${k.shirt} 0 .3rem,${k.sub} .3rem .6rem)`:`linear-gradient(90deg,${k.shirt} 50%,${k.sub} 50%)`):k.shirt}`}></span><span class="kit-shorts" style=${`background:${k.shorts}`}></span><span class="kit-socks"><i style=${`background:${k.socks}`}></i><i style=${`background:${k.socks}`}></i></span><small>${t}</small></span>`;
  return html`<div class="kit-settings"><p class="muted">試合のユニフォームの色（見た目だけ）。パンツ・ソックスは「自動」のままでも構いません。相手と色が近いときは、アウェー側がアウェー用に替わります。</p>
    <div class="kit-presets"><b>定番の配色</b> ${KIT_PRESETS.map(p=>html`<button type="button" class=${pend===p.name?'kit-confirm':''} disabled=${busy} onClick=${()=>{if(pend===p.name){setPend(null);preset(p.kit);}else setPend(p.name);}}>${pend===p.name?'もう一度押すと置き換え':p.name}</button>`)}</div>
    <p class="kit-preview">${chip(pv,'ホーム')}${chip(pa,'アウェー')}</p>
    ${row('main','ホーム：シャツ')}${pat('mainPat','mainSub','ホーム：柄')}${row('mainShorts','ホーム：パンツ',true)}${row('mainSocks','ホーム：ソックス',true)}
    ${row('alt','アウェー：シャツ')}${pat('altPat','altSub','アウェー：柄')}${row('altShorts','アウェー：パンツ',true)}${row('altSocks','アウェー：ソックス',true)}</div>`;
}
export function ClubScreen({state,onExport,busy,onRecruit,onChange}) {
  const [selected,setSelected]=useState(null),[tab,setTab]=useState('年度'),[graduate,setGraduate]=useState(null);
  const record=state.archive.records[`season:${selected}`];
  if(record)return html`<${SeasonReviewScreen} state=${state} record=${record} onClose=${()=>setSelected(null)} onExport=${onExport} busy=${busy}/>`;
  if(graduate)return html`<${GraduateDetail} state=${state} player=${state.persons[graduate]} onClose=${()=>setGraduate(null)}/>`;
  const graduates=Object.values(state.persons).filter(p=>p.status==='graduate').sort((a,b)=>b.life.log.findLast(e=>e[1]==='graduation')[0]-a.life.log.findLast(e=>e[1]==='graduation')[0]||a.id.localeCompare(b.id));
  const years=state.archive.seasons.slice().reverse(),recruits=Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).map(([,r])=>r).sort((a,b)=>b.year-a.year);
  const items=tab==='年度'?years:tab==='卒業生'?graduates:recruits;
  return html`<section class="coach-screen club-screen"><header class="screen-tabs"><div class="match-tabs">${['年度','目標','卒業生','勧誘結果','ユニフォーム','運営'].map(t=>html`<button aria-pressed=${tab===t} onClick=${()=>{setTab(t);}}>${t}</button>`)}</div><button onClick=${onRecruit}>視察・勧誘へ</button></header><div class="screen-body">${tab==='運営'?html`<${Operations} state=${state} busy=${busy} onChange=${onChange}/>`:tab==='ユニフォーム'?html`<${KitSettings} state=${state} busy=${busy} onChange=${onChange}/>`:tab==='目標'?html`<${ClubGoals} state=${state} busy=${busy} onChange=${onChange}/>`:tab==='卒業生'?html`<${LabelHelpLink}/><div class="report-member-grid">${items.map(p=>html`<button onClick=${()=>setGraduate(p.id)}><${Portrait} player=${p}/><span><b><${PlayerLabel} player=${p}/></b><small>${p.life.log.findLast(e=>e[1]==='graduation')[0]}年度卒 · ${careerLabel(p)}</small>${destinationOf(state,p.id)?html`<small class="alumni-destination">現在の所属 ${destinationOf(state,p.id)}</small>`:null}</span></button>`)}</div>`:html`<div class="fixture-pages">${items.map(r=>html`<article class="compact-fixture"><b>${r.year}年度</b>${tab==='年度'?html`<span>当時の部員 ${r.squad.length}人</span><button onClick=${()=>setSelected(r.year)}>振り返り</button>`:html`<span>声かけ${r.invited.length}人 · 入部${r.joined.length}人 · 他の進路${r.declined.length}人</span>`}</article>`)}</div>`}${tab!=='運営'&&tab!=='目標'&&tab!=='ユニフォーム'&&!items.length?html`<p class="empty-state">年度を終えると、ここに記録が残ります。</p>`:null}</div></section>`;
}

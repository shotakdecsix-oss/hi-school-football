import {NewTeamGoal} from './newTeamGoal.js';
import {retirementDay} from '../sim/newTeamGoal.js';
import {copyState} from '../sim/cold.js';
import {ScreenHelp} from './coachHelp.js';
import {html,useState} from './vendor/preact-htm.js';
import {KIT_PATTERNS,KIT_PRESETS,schoolKit,matchKits} from '../data/kits.js';
import {SeasonReviewScreen} from './seasonReview.js';
import {careerLabel} from '../sim/generation.js';
import {destinationOf,isProAlumni} from '../sim/careers.js';
import {Portrait} from './portrait.js';
import {InteractionHistory} from './interactionHistory.js';
import {Radar} from './players.js';
import {primaryPosition} from '../sim/players.js';
import {birthdayLabel} from '../sim/birthdays.js';
import {officialPlayerStats} from '../sim/friendly.js';
import {emptyMatchStats} from '../sim/training.js';
import {shortComp,goalOptions,reachOptions,chooseGoal,goalProgress} from '../sim/coach.js';
import {judgeExtra,judgeTarget,newlyAchieved,markNotified,tierOf,REWARD_TIER,REWARD_STORY_CAP,REWARD_CAP} from '../sim/yearGoals.js';
import {Q} from './dashboard.js';
import {ABILITY_LABELS} from './abilityLabels.js';
import {dateLabel} from '../sim/clock.js';
import {Operations} from './operations.js';
import {LineIcon} from './lineIcon.js';
import {GraduateCards,RecruitResult} from './clubCollections.js';
import {AlumniList} from './alumni.js';
import {HonorsTab} from './honors.js';
import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import { TabRow } from './bars.js';

// 選択画面専用。校IDから他校の配色を決める KIT_PALETTE は拡張しない。
const KIT_COLOR_GROUPS = [
  ['赤・えんじ', ['#ff947f','#e8453c','#bb1827','#8c1d2f']],
  ['オレンジ・茶', ['#ffbb77','#f28c28','#c35215','#6b4a2b']],
  ['黄', ['#fff1a0','#ffcf33','#e7ab17','#a27613']],
  ['黄緑・緑', ['#d3ec93','#91c835','#2fa84f','#126440','#074632']],
  ['水色・青緑', ['#c7edff','#8fd3ff','#47b6e9','#18a0a8','#08636b']],
  ['青・紺', ['#8daaff','#3b7bf0','#2a56c6','#1f2d6b','#121b39']],
  ['紫・ピンク', ['#e2cbff','#7b3fc4','#4b247e','#ffb6d4','#e85d9b','#a81464']],
  ['白・グレー・黒', ['#ffffff','#f2f2f2','#9aa3ad','#515860','#1d1d1d','#080808']],
  ['蛍光', ['#efff00','#9dff00','#39ff14','#00ffff','#ff6a00','#ff32bf']]
];
const KIT_COLOR_FIELDS = [
  ['シャツ',''], ['柄の2色目','Sub'], ['パンツ','Shorts'], ['ソックス','Socks']
];

const CLUB_ICONS={年度:'week',目標:'target',実績:'cups',卒業生:'player',勧誘結果:'report',ユニフォーム:'team',運営:'wallet'};
const STATUS_LABEL={achieved:'達成確定',onTrack:'達成圏内',pending:'進行中',missed:'未達',void:'対象外'};
const NEXT_CHECK={rival:'次にその学校と公式戦で当たったあと',seniors:'次の公式戦のあと',grow:'毎日の練習のあと（確定した伸びだけ）',scout:'視察するたび（10〜3月）',goals:'次の公式戦のあと'};
function StatusBadge({status}) {return html`<em class=${`goal-status goal-${status}`}>${STATUS_LABEL[status]||status}</em>`;}
// 物語の目標（B101）: 出ている候補を全部自動で追う。1件1行（絵・短い名前・★・ゲージ・印）。押すと詳しく
const STORY_ICON={seniors:'player',grow:'stairs',scout:'report',goals:'ball',rival:'flag'};
const STORY_MARK={achieved:'✓',onTrack:'▲',pending:'●',missed:'×',void:'－'};
function storyShort(state,x) {
  if(x.kind==='seniors')return '3年生全員出場';
  if(x.kind==='grow'){const p=state.persons[x.target.id];return `${p?p.name[0]:'選手'}の${ABILITY_LABELS[x.target.ab]}`;}
  if(x.kind==='scout')return `候補${x.target.n}人視察`;
  if(x.kind==='rival')return `${state.schools[x.target.school]?.name||'ライバル'}に勝つ`;
  return `得点${x.target.perMatch.toFixed(1)}/試合`;
}
const storyRatio=(x,r)=>r.status==='achieved'?1:r.total>0&&r.value>0?Math.min(1,r.value/r.total):0;
function StoryGoals({state}) {
  const goal=state.club.coach.goal,xs=goal?.extras||[];
  if(!xs.length)return html`<section class="story-goal"><h3><${LineIcon} name="talk"/> 物語の目標</h3><p class="muted">いまは候補がありません。</p></section>`;
  const rs=xs.map(x=>judgeExtra(state,x)),done=rs.filter(r=>r.status==='achieved').length;
  return html`<section class="story-goal"><h3><${LineIcon} name="talk"/> 物語の目標 <b class="story-count">${done}/${xs.length}</b>
    <${Q} title="物語の目標"><p>部員・OBの声から、今年度の目標を全部同時に追います（選ぶ必要はありません）。行を押すと詳しく出ます。</p>
      <p>✓達成 ▲順調 ●これから ×届かず －対象外。達成は年度末に確定し、★の数で翌年度の予算に加算（★1=${REWARD_TIER[1]*100}%・★2=${REWARD_TIER[2]*100}%・★3=${REWARD_TIER[3]*100}%。物語の合計は${REWARD_STORY_CAP*100}%、結果の目標と合わせて年間予算の${REWARD_CAP*100}%まで）。未達の減点はありません。</p>
      ${goal.revision?html`<p>この年度は夏に見直し済み（変更前: ${goal.revision.from.kind}）${goal.revision.noReward?'。すでに条件を満たす値への変更のため報酬対象外':''}。</p>`:null}<//></h3>
    <ul class="story-rows">${xs.map((x,i)=>{const r=rs[i],tier=tierOf(x);
      return html`<li key=${x.id} class=${`goal-${r.status}`}><details><summary aria-label=${`${extraTitle(state,x)} 難しさ${tier} ${STATUS_LABEL[r.status]||r.status}`}>
        <${LineIcon} name=${STORY_ICON[x.kind]||'target'}/><span class="story-name">${storyShort(state,x)}</span><span class="story-tier" aria-hidden="true">${'★'.repeat(tier)}</span>
        <i class="story-gauge" aria-hidden="true"><b style=${{width:`${Math.round(storyRatio(x,r)*100)}%`}}></b></i><em class="story-mark" aria-hidden="true">${STORY_MARK[r.status]||'●'}</em></summary>
        <div class="story-detail"><header><b>${extraTitle(state,x)}</b><${StatusBadge} status=${r.status}/></header><p>${r.text}</p>
          <small>対象期間: ${dateLabel(x.startDay)}〜${dateLabel(x.deadlineDay)} ／ 根拠: ${r.reason||'試合・練習の記録'} ／ 次に確認: ${NEXT_CHECK[x.kind]}</small>
          ${r.status==='achieved'?html`<small>達成は確定です（年度末まで取り消されません）。</small>`:r.status==='onTrack'?html`<small>達成圏内です。確定ではありません。</small>`:null}</div></details></li>`;})}</ul></section>`;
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
  const club=(goal?.targets||[]).filter(t=>!t.newTeam),hideMissed=retirementDay(state)!==null;
  const shown=club.filter(t=>!hideMissed||judgeTarget(state,t).status!=='missed'); // 引退後は終わった目標を出さない（判定には残る）
  const team=html`<${NewTeamGoal} state=${state} busy=${busy} onChange=${onChange}/>`;
  // 引退後は4月用の選択肢を出さない（敗退した大会が入るため）。選び直しのボタンも出さない
  if(hideMissed&&!club.length)return html`<div class="goal-options">${team}<${StoryGoals} state=${state}/></div>`;
  if(!club.length||editing&&!hideMissed)return html`<div class="goal-options">${team}<h2><${LineIcon} name="target"/> 今季の部目標を選ぶ（結果の目標・学校）</h2><div>
    ${[...goalOptions(state),...reachOptions(state)].map(o=>html`<article class="soft-card"><h3>${o.label}</h3>
      ${o.targets.map(t=>html`<p>${shortComp(state.comps[t.comp])} ${t.kind==='rank'?`${t.value}位以内`:t.kind==='reach'?`ベスト${t.value}`:`${t.value}勝`}</p>`)}
      <button disabled=${busy} onClick=${async()=>{if(await onChange(s=>chooseGoal(s,o.level)))setEditing(false);}}>この目標にする</button>
    </article>`)}
  </div><${StoryGoals} state=${state}/></div>`;
  return html`<section class="goal-progress">${fresh.length?html`<aside class="goal-celebrate" role="status"><b>🎉 達成</b> ${fresh.map(x=>extraTitle(state,x)).join('、')} <button disabled=${busy} onClick=${()=>onChange(markNotified)}>確認した</button></aside>`:null}
    <header><h2><${LineIcon} name="target"/> ${goal.year}年度 · ${goal.label}の目標</h2>${hideMissed?null:html`<button onClick=${()=>setEditing(true)}>選び直す</button>`}</header>
    ${team}<div>${shown.map(t=>{const r=judgeTarget(state,t);return html`<article class=${`soft-card goal-${r.status}`}><b>${shortComp(state.comps[t.comp])} <${StatusBadge} status=${r.status}/></b><span>${r.text}</span></article>`;})}</div>
    <${StoryGoals} state=${state}/>
  </section>`;
}
function GraduateDetail({state,player,onClose}) {
  const stats=officialPlayerStats(state).get(player.id)||emptyMatchStats(),body=player.play.body;
  return html`<section class="coach-screen graduate-detail soft-ui"><${TabRow}><button onClick=${onClose}>‹ 卒業生一覧</button><h2><${PlayerLabel} player=${player}/></h2></${TabRow}>
    <div class="screen-body"><div class="person-profile soft-card"><${Portrait} player=${player} size=${96}/><div>
      <p>${primaryPosition(player)} · ${careerLabel(player)}</p>${destinationOf(state,player.id)?html`<p>現在の所属 ${destinationOf(state,player.id)}</p>`:null}<p>生年月日 ${birthdayLabel(player.born)}</p><p>${body.h}cm ／ ${body.foot==='left'?'左':'右'}利き</p>
      <p>高校での公式戦通算 ${stats.apps}試合 · ${stats.min}分 · ${stats.g}得点 · ${stats.a}アシスト</p>
    </div></div><${LabelHelpLink}/><${AlumniList} state=${state} onlyId=${player.id}/><${Radar} player=${player}/><${InteractionHistory} player=${player}/></div></section>`;
}
function KitSettings({state,busy,onChange}) {
  const kit=schoolKit(state.schools[state.ownSchool],state.ownSchool);
  const [pend,setPend]=useState(null),[side,setSide]=useState('main'),[part,setPart]=useState('');
  const key=side+part, label=(side==='main'?'ホーム':'アウェー')+'の'+KIT_COLOR_FIELDS.find(([,value])=>value===part)[0];
  const preset=k=>onChange(s=>{const n=copyState(s);n.schools[n.ownSchool].kit=structuredClone(k);return n;});
  const update=edit=>onChange(s=>{
    const n=copyState(s),sc=n.schools[n.ownSchool],k=schoolKit(sc,n.ownSchool);
    edit(k);
    sc.kit=k;
    return n;
  });
  const setColor=value=>{
    if(typeof value!=='string'||!/^#[0-9a-f]{6}$/i.test(value))return;
    return update(k=>{k[key]=value.toLowerCase();});
  };
  const changePattern=value=>{
    if(!value&&part==='Sub')setPart('');
    return update(k=>{
      if(value){k[side+'Pat']=value;k[side+'Sub']??='#ffffff';}
      else delete k[side+'Pat'];
    });
  };
  const pv=matchKits([kit,{main:'#3b7bf0',alt:'#ffffff'}],0)[0],pa=matchKits([{main:kit.alt,alt:kit.main,mainShorts:kit.altShorts,mainSocks:kit.altSocks,mainPat:kit.altPat,mainSub:kit.altSub},{main:'#3b7bf0',alt:'#ffffff'}],0)[0];
  const chip=(k,t)=>html`<span class="kit-chip"><span class="kit-shirt" style=${`background:${k.pat?(k.pat==='h'?`repeating-linear-gradient(180deg,${k.shirt} 0 .25rem,${k.sub} .25rem .5rem)`:k.pat==='v'?`repeating-linear-gradient(90deg,${k.shirt} 0 .3rem,${k.sub} .3rem .6rem)`:`linear-gradient(90deg,${k.shirt} 50%,${k.sub} 50%)`):k.shirt}`}></span><span class="kit-shorts" style=${`background:${k.shorts}`}></span><span class="kit-socks"><i style=${`background:${k.socks}`}></i><i style=${`background:${k.socks}`}></i></span><small>${t}</small></span>`;
  return html`<div class="kit-settings"><p class="muted">両校のシャツの色が近いときは、アウェー側が着替えます。</p>
    <details><summary>定番の配色</summary><div class="kit-presets">
      ${KIT_PRESETS.map(p=>html`<button type="button" class=${pend===p.name?'kit-confirm':''} disabled=${busy} onClick=${()=>{if(pend===p.name){setPend(null);preset(p.kit);}else setPend(p.name);}}>${pend===p.name?'もう一度押すと置き換え':p.name}</button>`)}</div></details>
    <div class="kit-editor">
      <div class="kit-controls soft-card">
        <div class="kit-preview" aria-label="ユニフォームの見本">
          ${[['main',pv,'ホーム'],['alt',pa,'アウェー']].map(([value,look,title])=>html`<button type="button" aria-pressed=${side===value}
            onClick=${()=>{setSide(value);if(part==='Sub'&&!kit[value+'Pat'])setPart('');}}>${chip(look,title)}</button>`)}
        </div>
        <label>シャツの柄 <select value=${kit[side+'Pat']||''} disabled=${busy} onChange=${e=>changePattern(e.currentTarget.value)}>
          ${KIT_PATTERNS.map(([value,name])=>html`<option value=${value}>${name}</option>`)}
        </select></label>
        <div class="kit-parts" aria-label="編集する部分">${KIT_COLOR_FIELDS.filter(([,value])=>value!=='Sub'||kit[side+'Pat']).map(([name,value])=>html`
          <button type="button" aria-pressed=${part===value} onClick=${()=>setPart(value)}>${name}</button>`)}</div>
      </div>
      <div class="kit-colors soft-card">
        <div class="kit-color-current">
          <b>${label}</b><output>${kit[key]?.toUpperCase()||'自動'}</output>
          <label>自由な色 <input type="color" aria-label=${label+'の自由な色'} value=${kit[key]||(side==='main'?pv:pa)[part.toLowerCase()]||'#ffffff'}
            disabled=${busy} onChange=${e=>setColor(e.currentTarget.value)}/></label>
          ${part==='Shorts'||part==='Socks'?html`<button type="button" aria-pressed=${!kit[key]} disabled=${busy}
            onClick=${()=>update(k=>{delete k[key];})}>自動</button>`:null}
        </div>
        <div class="kit-palette">${KIT_COLOR_GROUPS.map(([group,colors])=>html`<div class="kit-color-group" role="group" aria-label=${group}>
          <small>${group}</small><div>${colors.map(c=>html`<button type="button" aria-label=${group+' '+c} title=${group+' '+c}
            aria-pressed=${kit[key]?.toLowerCase()===c} disabled=${busy} class="kit-swatch" style=${{background:c}} onClick=${()=>setColor(c)}></button>`)}</div>
        </div>`)}</div>
      </div>
    </div></div>`;
}
export const clubTab={next:null}; // 他の画面から開くときの最初のタブ（1回だけ使う）
// B117: 最初のタブは、年度の記録が無い間は「目標」（SHO 2026-12-10）
export function ClubScreen({state,onExport,busy,onRecruit,onChange}) {
  const [selected,setSelected]=useState(null),[tab,setTab]=useState(()=>{const t=clubTab.next||(state.archive.seasons.length?'年度':'目標');clubTab.next=null;return t;}),[graduate,setGraduate]=useState(null),[proOnly,setProOnly]=useState(false);
  const record=state.archive.records[`season:${selected}`];
  if(record)return html`<${SeasonReviewScreen} state=${state} record=${record} onClose=${()=>setSelected(null)} onExport=${onExport} busy=${busy}/>`;
  if(graduate)return html`<${GraduateDetail} state=${state} player=${state.persons[graduate]} onClose=${()=>setGraduate(null)}/>`;
  const graduates=Object.values(state.persons).filter(p=>p.status==='graduate').sort((a,b)=>b.life.log.findLast(e=>e[1]==='graduation')[0]-a.life.log.findLast(e=>e[1]==='graduation')[0]||a.id.localeCompare(b.id));
  const years=state.archive.seasons.slice().reverse(),recruits=Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).map(([,r])=>r).sort((a,b)=>b.year-a.year);
  const items=tab==='年度'?years:tab==='卒業生'?(proOnly?graduates.filter(p=>state.archive.alumni?.[p.id]&&isProAlumni(state.archive.alumni[p.id])):graduates):recruits;
  return html`<section class="coach-screen club-screen soft-ui"><${TabRow} current=${tab} onSelect=${setTab} items=${['目標','実績','年度','卒業生','勧誘結果','ユニフォーム','運営'].map(t=>({id:t,label:html`<${LineIcon} name=${CLUB_ICONS[t]}/> ${t}`}))}><${ScreenHelp} topic="部"/><button onClick=${onRecruit}>視察・勧誘へ</button></${TabRow}>
<div class="screen-body">
${tab==='運営'?html`<${Operations} state=${state} busy=${busy} onChange=${onChange}/>`:null}
${tab==='ユニフォーム'?html`<${KitSettings} state=${state} busy=${busy} onChange=${onChange}/>`:null}
${tab==='目標'?html`<${ClubGoals} state=${state} busy=${busy} onChange=${onChange}/>`:null}
${tab==='実績'?html`<${HonorsTab} state=${state}/>`:null}
${tab==='卒業生'?html`<${LabelHelpLink}/><div class="match-tabs" aria-label="卒業生の絞り込み">${[[false,'全員'],[true,'プロ入り']].map(([v,t])=>html`<button key=${t} aria-pressed=${proOnly===v} onClick=${()=>setProOnly(v)}>${t}</button>`)}</div><${GraduateCards} state=${state} players=${items} onSelect=${setGraduate}/>${!items.length?html`<p class="empty-state">${proOnly?'プロ入りした卒業生はまだいません。':'卒業生はまだいません。'}</p>`:null}`:null}
${tab==='勧誘結果'?html`<div class="fixture-pages">${items.map(r=>html`<${RecruitResult} key=${r.year} state=${state} r=${r}/>` )}</div>`:null}
${tab==='年度'?html`<div class="fixture-pages">${items.map(r=>html`<article class="compact-fixture soft-card"><b>${r.year}年度</b><span>当時の部員 ${r.squad.length}人${r.captain&&state.persons[r.captain]?` · 主将 ${state.persons[r.captain].name.join(' ')}`:''}</span><button onClick=${()=>setSelected(r.year)}>振り返り</button>${r.squad.length?html`<details class="season-numbers"><summary>背番号</summary><small>${r.squad.slice().sort((a,b)=>a[1]-b[1]).map(([id,no])=>`${no} ${state.persons[id]?.name.join(' ')??''}`).join(' ／ ')}</small></details>`:null}</article>`)}</div>`:null}
${['年度','勧誘結果'].includes(tab)&&!items.length?html`<p class="empty-state"><${LineIcon} name=${CLUB_ICONS[tab]}/> 年度を終えると、ここに記録が残ります。</p>`:null}</div></section>`;
}

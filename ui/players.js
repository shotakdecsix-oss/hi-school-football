import {PlayerCard,usePlayerPreview,PlayerPreviewDialog} from './playerCard.js';
import {ScreenHelp} from './coachHelp.js';
import {TraitDetails} from './traitReadout.js';
import {CohesionDetails} from './cohesionReadout.js';
import {playerMood,fmgrBoostOf,teamMoodBoostOf} from '../sim/playerMood.js';
import {personalityNote} from '../sim/personality.js';
import {MoodReadout,MANAGER_NOTE,motivationLabel,dissatisfactionLabel,fatigueLabel} from './playerMood.js';
import {Portrait} from './portrait.js';
import {DepthScreen} from './depth.js';
import {ShirtNumbersBoard} from './shirtNumbers.js';
import {LineIcon} from './lineIcon.js';
import {usePlayerTypeReference,PlayerLabel,LabelHelpLink,formArrow,formPercent,playerTypeShort} from './playerLabel.js';
import {injured,INJURIES} from '../sim/injuries.js';
import {banOf} from '../sim/suspensions.js';
import {orderedPlayers} from '../sim/coach.js';
import {baseSetup,officialPlayerStats,slotPositions} from '../sim/friendly.js';
import { html, useState, useRef, useLayoutEffect, useEffect } from './vendor/preact-htm.js';
import {calendar,dateLabel} from '../sim/clock.js';
import {birthdayLabel} from '../sim/birthdays.js';
import {FocusPicker} from './focusPicker.js';
import {GrowthChart,abilityGroupValue} from './growthChart.js';
import {growthArrows} from './coachParts.js';
import {playerGrowthReadout,prefectureAbilityReadout} from '../sim/growthReadout.js';
import {EXPERIENCE_LABELS} from '../sim/youthAbility.js';
import {PlayerActions} from './playerActions.js';
import {ConversionPanel} from './conversion.js';
import {CONVERSION_GOAL,isConversionPosition} from '../sim/conversion.js';
import {TraitChips} from './personalInstr.js';
import {TalkHistory} from './talk.js';
import {InteractionHistory} from './interactionHistory.js';
import {usePreference} from './preferences.js';
import {emptyMatchStats,POSITION_TICKS_PER_LEVEL} from '../sim/training.js';
import {regPosition,regGrowFactor,setRegPosition,K_REG_GROW,K_REG_DAYS} from '../sim/regPosition.js';
import {RegBadge} from './regBadge.js';
import { AB } from '../engine/abil.js';
import { ownPlayers, primaryPosition, POSITIONS,isActivePlayer ,changeShirtNumber,shirtNumberHolder,MAX_EDITABLE_SHIRT_NUMBER} from '../sim/players.js';
import { setCaptain,isCaptain } from '../sim/captain.js';

import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
export {ABILITY_LABELS} from './abilityLabels.js';
import {specialOf,familyOf} from '../sim/playerTypes.js';
import {abilityValues,sortPlayers,FIELD_AXES,GK_AXES,squadRatings,starsLabel,annualGrowth,playerType,rankName} from '../sim/playerPresentation.js';
export const radarValues=abilityValues;
const form = formArrow;
const axes=[[0,-1],[.7071,-.7071],[1,0],[.7071,.7071],[0,1],[-.7071,.7071],[-1,0],[-.7071,-.7071]];
const points = scale => axes.map(([x, y]) => `${100 + x * 62 * scale},${88 + y * 62 * scale}`).join(' ');
export function Radar({player,values=radarValues(player),comparison,compact=false,label}) {
  const shape = series=>series.map(({ value }, i) => `${100 + axes[i][0] * 62 * value / 20},${88 + axes[i][1] * 62 * value / 20}`).join(' ');
  const description=label??(comparison?'両校のフィールド選手10人の平均能力':values.map(v=>`${v.label}${Math.round(v.value)}`).join('、'));
  const plot=html`<svg class=${compact?'candidate-radar':null} viewBox="-16 -8 232 200" role="img" aria-label=${description}>
    ${[[1,'#198b4b'],[.8,'#71a62f'],[.6,'#c4b22b'],[.4,'#b77c21'],[.2,'#963629']].map(([n,color])=>html`<polygon points=${points(n)} fill=${color} stroke="#e8f2e220"/>`)}
    ${axes.map(([x, y]) => html`<line x1="100" y1="88" x2=${100 + x * 62} y2=${88 + y * 62} stroke="#e8f2e220" />`)}
    <polygon points=${shape(values)} fill=${comparison?'#67ead344':'#fff1'} stroke=${comparison?'#67ead3':'#fff'} stroke-width="2" />
    ${comparison?html`<polygon points=${shape(comparison)} fill="#ffbc6633" stroke="#ffbc66" stroke-width="2" stroke-dasharray="4 2"/>`:null}
    ${values.map((v, i) => html`<text x=${100 + axes[i][0] * 88} y=${92 + axes[i][1] * 78} text-anchor="middle" fill="#e8f2e2" font-size="10">${v.label}</text>`)}
    </svg>`;
  if(compact)return plot;
  return html`<figure class="radar">${plot}<figcaption>世界共通の20段階 · ${comparison?'フィールド選手10人の平均':primaryPosition(player) === 'GK' ? 'GK専用の8軸' : '8軸・能力群の平均'}</figcaption></figure>`;
}
export function Bar({ label, n, text = n, growth }) {
  const shown=growth!==undefined&&typeof text==='number'?text:n;
  return html`<div class="ability-bar"><span>${label}</span><span class="bar-track"><span style=${{ width: `${Math.max(0,Math.min(20,shown)) * 5}%` }} /></span><b><span class=${abilityValueClass(n)}>${text}</span>${growth===undefined?null:html` <${GrowthDelta} value=${growth}/>`}</b></div>`;
}
function GrowthDelta({value}) {
  return html`<small class="annual-delta" data-change=${Math.sign(value)}>${value<0?'':'+'}${value.toFixed(1)}</small>`;
}
function PlayerGrowthReadout({state,player}) {
  const growth=playerGrowthReadout(state,player), cohort=prefectureAbilityReadout(state,player);
  const delta=growth?Math.round(growth.delta):0;
  const arrow=delta<0?'↓':growthArrows(delta);
  return html`<div class="player-growth-readout">
    ${growth?html`<span><b>${growth.from}から</b> 総合力 ${arrow} ${delta===0?'変化なし':`${delta>0?'+':''}${(delta/10).toFixed(1)}`}</span>`:html`<span>総合力の伸びは初回計測後に表示</span>`}
    ${cohort?html`<span title="他校の選手と同じ能力生成で、各校1人ずつを基準にした推定"><b>県内の目安</b> ${cohort.grade}年の${cohort.position}の約${cohort.percent}%より上</span>`:null}
  </div>`;
}
function GrowthHistory({state,player}) {
  const [individual,setIndividual]=useState(false);
  const groups=primaryPosition(player)==='GK'?GK_AXES:FIELD_AXES;
  const options=individual?Object.keys(AB).map(key=>[ABILITY_LABELS[key],[key]]):groups;
  // 同じ日は後に届いた報告から巻き戻す（合宿の報告は週報より先に届く）。
  const reports=state.inbox.filter(r=>r.kind==='growth'&&r.params.changes.some(row=>row[0]===player.id)||r.kind==='camp'&&r.params.gains?.[player.id]).reverse().sort((a,b)=>b.day-a.day);
  const ab=player.play.ab.slice(), points=[{day:state.clock.day,ab:ab.slice()}];
  for(const report of reports) {
    if(report.day!==points.at(-1).day)points.push({day:report.day,ab:ab.slice()});
    if(report.kind==='camp')for(const [k,gain] of report.params.gains[player.id])ab[k]-=gain;
    else for(const [id,k,from] of report.params.changes) if(id===player.id)ab[k]=from;
  }
  if(reports.length) {
    const first=reports.at(-1),from=first.params.summary?.from??Math.max(0,first.day-(first.kind==='camp'?3:7));
    points.push({day:from,ab:ab.slice()});
  }
  points.reverse();
  const chartOptions=options.map(([name,keys])=>[name,p=>abilityGroupValue(p,keys)]);
  return html`<section class="player-growth"><div class="match-tabs">${['カテゴリ','個別能力'].map((name,i)=>html`<button aria-pressed=${individual===!!i} onClick=${()=>setIndividual(!!i)}>${name}</button>`)}</div>
    <${GrowthChart} key=${individual?'abilities':'categories'} points=${points} options=${chartOptions}/>
  </section>`;
}
// 選手詳細のタブ。長い氏名でも右端（気持ち・人物）に気づけるよう、選択中を見える位置へ寄せ、続きがあるときは右端に › を出す。
const ROSTER_ICONS={状態:'pulse',能力:'target',スタッツ:'table',気持ち:'talk',選手層:'team',背番号:'kit'};
const DETAIL_ICONS={...ROSTER_ICONS,適性:'instr',スキル:'trait',連携:'team',成長:'train',人物:'player'};
const DETAIL_TABS=['能力','適性','スキル','連携','スタッツ','成長','気持ち','人物'];
function DetailTabs({detail,setDetail}) {
  const ref=useRef(null),[more,setMore]=useState(false);
  const measure=()=>{const e=ref.current;if(e)setMore(e.scrollWidth>e.clientWidth+e.scrollLeft+2);};
  useEffect(()=>{const e=ref.current;if(!e)return;const b=e.querySelector('[aria-pressed=true]');if(b&&b.scrollIntoView)e.scrollLeft=Math.max(0,b.offsetLeft-e.clientWidth/2+b.offsetWidth/2);measure();},[detail]);
  useEffect(()=>{measure();});
  return html`<div class=${`match-tabs soft-tabs detail-tabs${more?' more-right':''}`} ref=${ref} onScroll=${measure}>${DETAIL_TABS.map(t=>html`<button aria-pressed=${detail===t} onClick=${()=>setDetail(t)}><${LineIcon} name=${DETAIL_ICONS[t]}/> ${t}</button>`)}${more?html`<span class="tabs-more" aria-hidden="true">›</span>`:null}</div>`;
}
function CaptainToggle({state,player,busy,onChange}) {
  const on=isCaptain(state,player.id);
  if(!on&&!isActivePlayer(player))return null;
  return html`<div class="captain-toggle"><button type="button" disabled=${busy} onClick=${()=>onChange(s=>setCaptain(s,on?null:player.id))}>${on?'主将を外す':'主将にする'}</button>${on?html` <b>主将</b>`:null}</div>`;
}
function ShirtNumberEditor({state,player,busy,onChange,onConfirm}) {
  const [value,setValue]=useState(null);
  const no=Number(value);
  const valid=/^[0-9]{1,2}$/.test(value??'')&&no>=1&&no<=MAX_EDITABLE_SHIRT_NUMBER;
  const submit=async e=>{
    e.preventDefault();
    if(!valid||busy||no===player.play.no)return;
    const other=shirtNumberHolder(state,no,player.id);
    if(other&&!await onConfirm(`${no}番は${other.name.join(' ')}が使用中です。${player.play.no}番と${no}番を入れ替えますか？`))return;
    if(await onChange(s=>changeShirtNumber(s,player.id,no,other?.id??null)))setValue(null);
  };
  return html`<div class="shirt-number-edit">${value===null?html`<button type="button" disabled=${busy} onClick=${()=>setValue(String(player.play.no))}>背番号を変更</button>`:html`
    <form onSubmit=${submit}>
      <label>背番号（1〜${MAX_EDITABLE_SHIRT_NUMBER}）<input inputMode="numeric" maxLength="2" value=${value}
        onInput=${e=>setValue(e.currentTarget.value)} disabled=${busy}/></label>
      <button disabled=${busy||!valid||no===player.play.no}>保存</button>
      <button type="button" disabled=${busy} onClick=${()=>setValue(null)}>取り消す</button>
    </form>`}</div>`;
}
export const normalizePlayerName = name => name.normalize('NFKC').replace(/\s/gu,'')
  .replace(/[ァ-ヶヽヾ]/gu,kana=>String.fromCharCode(kana.charCodeAt(0)-0x60));

function RegPicker({player,state,busy,onChange}) {
  const reg=regPosition(player),main=primaryPosition(player);
  return html`<div class="reg-picker soft-card"><label>登録ポジション <select aria-label="登録ポジション" value=${reg||''} disabled=${busy}
      onChange=${e=>{const pos=e.currentTarget.value;onChange(s=>setRegPosition(s,player.id,pos||null));}}>
      <option value="">未設定（本職 ${main}）</option>${POSITIONS.map(pos=>html`<option value=${pos}>${pos}（適性 ${player.play.pos[pos]}/20）</option>`)}</select></label>
    <small>${reg?`${reg} の出場で適性の伸び ${regGrowFactor(player,reg,state.clock.day).toFixed(2)}倍（${K_REG_DAYS/7}週で${K_REG_GROW}倍）${player.play.pos[reg]>=20?'・適性は上限':''}。自動選出で優先。`:`登録すると、その位置の出場で適性が伸びやすくなり、自動選出で優先されます。`}</small></div>`;
}
function AptitudeDetails({player,state,busy,onChange,onConfirm}) {
  const main=primaryPosition(player);
  const ready=POSITIONS.filter(pos=>pos!==main&&isConversionPosition(pos)&&player.play.pos[pos]>=CONVERSION_GOAL);
  return html`<p>本職 <strong>${main} ${player.play.pos[main]}/20</strong>
    ${main!=='GK'&&ready.length?` · 起用可能 ${ready.join('・')}`:''}</p>
    ${isActivePlayer(player)?html`<${RegPicker} player=${player} state=${state} busy=${busy} onChange=${onChange}/>`:null}
    <div class="focus-positions">${POSITIONS.map(pos=>{
      const n=player.play.pos[pos],ticks=player.play.positionExperience?.[pos];
      const text=ticks?`${n}（あと${Math.ceil((POSITION_TICKS_PER_LEVEL-ticks)/regGrowFactor(player,pos,state.clock.day)/1200)}分）`:n;
      return html`<${Bar} label=${pos} n=${n} text=${text}/>`;
    })}</div>
    <small>公式戦・練習試合で、その位置の出場が180分に達するごとに適性が上がります。</small>
    ${isActivePlayer(player)?html`<${ConversionPanel} player=${player} state=${state} busy=${busy} onChange=${onChange} onConfirm=${onConfirm}/>`:null}`;
}
// 選手一覧（状態）の1行に添える高校レベル評価（S〜G の1文字）と二つ名の略称。判定は sim/playerPresentation.js のまま、ここは表示だけ。
function RankBadge({rating}) {
  const rank=Number.isFinite(rating?.score)&&rating.rank?rating.rank:null;
  const label=rank?`高校レベル評価 ${rank}（${rankName(rank)}）`:'高校レベル評価 なし';
  return html`<span class="squad-rank" data-rank=${rank||'none'} role="img" aria-label=${label} title=${label}>${rank||'－'}</span>`;
}
function NicknameMark({player,reference}) {
  const full=playerTypeShort(player,reference)?playerType(player,reference):'';
  // 能力のデータが欠けて系統が決まらない選手は出さない（null や undefined の文字を見せない）
  if(!full||/^(null|undefined) /.test(full))return null;
  const short=playerTypeShort(player,reference);
  return html`<span class="squad-nick" aria-label=${`二つ名 ${full}`} title=${`二つ名 ${full}`}>${short}</span>`;
}
export function PlayersScreen({state,busy,onChange,onConfirm}) {
  const quick=usePlayerPreview();
  const typeReference = usePlayerTypeReference();
  const [mode,setMode]=usePreference('players.mode','状態'),[order,setOrder]=usePreference('players.order','学年'),[filter,setFilter]=usePreference('players.filter','全員');
  const [sort,setSort]=usePreference('players.sort',null),[direction,setDirection]=usePreference('players.direction',-1);
  const [query,setQuery]=useState(''),[selected,setSelected]=useState(null),[detail,setDetail]=useState('能力'),[abilityGroup,setAbilityGroup]=useState(0);
  const [includeRetired,setIncludeRetired]=usePreference('players.retired',false),[statsYear,setStatsYear]=usePreference('players.statsYear','current');
  const growth=mode==='能力'||selected?annualGrowth(state):new Map();
  const delta=(id,keys)=>keys.reduce((sum,key)=>sum+(growth.get(id)?.[AB[key]]??0),0)/keys.length/10;
  const year=calendar(state.clock.day).season;
  const totals=mode==='スタッツ'||detail==='スタッツ'?officialPlayerStats(state,statsYear==='all'?null:statsYear==='current'?year:+statsYear):new Map();
  const stats=p=>totals.get(p.id)||emptyMatchStats();
  const statsPeriod=html`<label>公式戦 <select aria-label="スタッツの集計期間" value=${statsYear} onChange=${e=>setStatsYear(e.currentTarget.value)}><option value="current">今季</option><option value="all">通算</option>${state.archive.seasons.slice().reverse().map(s=>html`<option value=${s.year}>${s.year}年度</option>`)}</select></label>`;
  const list=useRef(null),scroll=useRef(0);
  useLayoutEffect(()=>{if(!selected&&list.current)list.current.scrollTop=scroll.current;},[selected]);
  const setup=baseSetup(state),all=ownPlayers(state),status=p=>!isActivePlayer(p)?'引退':injured(p,state.clock.day)?'離脱中':banOf(state,p.id)?'出場停止':setup.selection.slice(0,11).includes(p.id)?'スタメン':setup.selection.slice(11).includes(p.id)?'控え':'メンバー外';
  const positions=slotPositions(setup.formation,setup.shape);
  const selectionLabel=p=>{const s=status(p),i=setup.selection.indexOf(p.id);if(i<0)return s;
    const slot=i<11?`先発 ${positions[i]}`:`控え${i-10}`;
    return s==='離脱中'||s==='出場停止'?`${slot}・${s}`:slot;};
  const ratings=squadRatings(all);
  const search=normalizePlayerName(query);
  const ordered=orderedPlayers(all.filter(p=>(includeRetired||isActivePlayer(p))&&(filter==='全員'||status(p)===filter)&&(!search||normalizePlayerName(p.name.join('')).includes(search)||normalizePlayerName(p.kana?.join('')??'').includes(search))),order==='★が多い順'?'学年':order),players=sort?sortPlayers(ordered,sort,direction,p=>['スタメン','控え','メンバー外','離脱中','引退'].indexOf(status(p)),p=>mode==='気持ち'?playerMood(p,state.clock.day):stats(p)):order==='★が多い順'?ordered.sort((a,b)=>(ratings[b.id].stars??0)-(ratings[a.id].stars??0)||ratings[b.id].score-ratings[a.id].score):ordered,player=all.find(p=>p.id===selected);
  const ratingLabel=p=>{const r=ratings[p.id];return r.stars===null?rankName(r.rank):`${starsLabel(r.stars)} · ${rankName(r.rank)}`;};
  const columns=mode==='気持ち'?[['モチベーション','motivation'],['不満','dissatisfied'],['主な理由','reason']]:mode==='能力'?FIELD_AXES.map(([name],i)=>[name,`axis:${i}`]):mode==='スタッツ'?[['出場','apps'],['分','min'],['評価','rating'],['G','g'],['A','a']]:[['選考','status'],['調子','form'],['疲労','fatigue']];
  const sortHead=(label,key)=>html`<button disabled=${key==='rating'||key==='reason'} aria-label=${`${label}で並べ替え`} onClick=${()=>{setSort(key);setDirection(sort===key?-direction:['name','status'].includes(key)?1:-1);}}>${label}${sort===key?(direction===1?' ↑':' ↓'):''}</button>`;
  return html`<main class="coach-screen squad-screen soft-ui">${player?html`<header class="screen-tabs"><button onClick=${()=>setSelected(null)}>‹ 選手一覧</button><strong><${PlayerLabel} player=${player}/> · ${player.grade}年 ${primaryPosition(player)} <${RegBadge} player=${player}/></strong><${DetailTabs} detail=${detail} setDetail=${setDetail}/><${ScreenHelp} topic="選手詳細"/></header><div class="screen-body player-focus" key=${selected+detail}>
    <header class="soft-card"><${Portrait} player=${player} size=${72}/><div><strong><${PlayerLabel} player=${player} number=${true} grade=${true}/></strong><small>${player.kana?.join(' ')} · ${status(player)}</small><span title="能力値は世界共通の20段階。高校ランクは日本の高校年代を基準にした評価です。">${ratingLabel(player)} · 総合 <span class=${abilityValueClass(ratings[player.id].score/10)}>${(ratings[player.id].score/10).toFixed(1)}</span> / 20</span><span>${fatigueLabel(player.play.cond.fatigue)} · 調子 ${form(player)}</span>${injured(player,state.clock.day)?html`<span>${INJURIES[player.play.cond.injury.kind].name} · 復帰予定 ${dateLabel(player.play.cond.injury.until)}</span>`:null}<div class="player-profile-actions">${isActivePlayer(player)?html`<${ShirtNumberEditor} key=${player.id} state=${state} player=${player} busy=${busy} onChange=${onChange} onConfirm=${onConfirm}/>`:null}<${CaptainToggle} key=${'c'+player.id} state=${state} player=${player} busy=${busy} onChange=${onChange}/></div></div></header><${LabelHelpLink}/>
    ${['能力','成長'].includes(detail)?html`<${PlayerGrowthReadout} state=${state} player=${player}/>`:null}
    ${['能力','詳細'].includes(detail)?html`<p class="annual-delta-note">能力値と直近1年間の伸び</p>`:null}${detail==='スキル'?html`<${TraitDetails} player=${player} state=${state}/>`:detail==='連携'?html`<${CohesionDetails} state=${state} player=${player}/>`:detail==='能力'?html`<div class="focus-abilities soft-card"><${Radar} player=${player}/><div>${radarValues(player).map((v,i)=>html`<${Bar} label=${v.label} n=${v.value} text=${Math.round(v.value)} growth=${delta(player.id,(primaryPosition(player)==='GK'?GK_AXES:FIELD_AXES)[i][1])}/>`) }<button class="detail-ability-button" onClick=${()=>setDetail('詳細')}>個別能力を見る</button></div></div>`:detail==='詳細'?html`<div class="ability-groups"><div class="match-tabs">${['技術','判断・気質','身体','GK'].map((g,i)=>html`<button aria-pressed=${abilityGroup===i} onClick=${()=>setAbilityGroup(i)}>${g}</button>`)}</div><div class="individual-abilities">${Object.keys(AB).slice([0,10,20,27][abilityGroup],[10,20,27,32][abilityGroup]).map(k=>html`<${Bar} label=${ABILITY_LABELS[k]} n=${player.play.ab[AB[k]]/10} text=${Math.round(player.play.ab[AB[k]]/10)} growth=${delta(player.id,[k])}/>` )}</div></div>`:detail==='適性'?html`<${AptitudeDetails} key=${player.id} player=${player} state=${state} busy=${busy} onChange=${onChange} onConfirm=${onConfirm}/>`:detail==='気持ち'?html`<${MoodReadout} player=${player} day=${state.clock.day} boost=${teamMoodBoostOf(state)}/>${isActivePlayer(player)?html`<${PlayerActions} key=${player.id} player=${player} state=${state} busy=${busy} onChange=${onChange} onConversion=${()=>setDetail('適性')}/>`:null}<${InteractionHistory} player=${player}/>`:detail==='成長'?html`${isActivePlayer(player)?html`<${FocusPicker} player=${player} busy=${busy} onChange=${onChange}/>`:null}<${GrowthHistory} key=${player.id} state=${state} player=${player}/>`:detail==='スタッツ'?html`${statsPeriod}<div class="stat-tiles">${[['出場試合',stats(player).apps],['出場時間',`${stats(player).min}分`],['平均評価','未集計'],['得点',stats(player).g],['アシスト',stats(player).a]].map(([label,n])=>html`<article><span>${label}</span><strong>${n}</strong></article>`)}</div>`:html`<div class="person-profile soft-card"><${Portrait} player=${player} size=${120}/><div><h2><${PlayerLabel} player=${player}/></h2><p>${player.grade}年 · ${primaryPosition(player)} · ${status(player)}</p><p>タイプ: ${playerType(player, typeReference)}${specialOf(player)?`（系統: ${familyOf(player)}）`:''}</p><p class="personality-note"><b>性格: ${personalityNote(player).name}</b> ${personalityNote(player).note}</p><p>生年月日 ${birthdayLabel(player.born)}</p>${EXPERIENCE_LABELS[player.play.development?.experience]?html`<p>${EXPERIENCE_LABELS[player.play.development.experience]}</p>`:null}<p>${player.play.body.h}cm / ${player.play.body.w}kg · ${player.play.body.foot==='left'?'左':'右'}利き</p><p><${TraitChips} player=${player}/></p><p>${isActivePlayer(player)?'現役の部員':'引退済み・在学中'}</p></div></div><${TalkHistory} player=${player} state=${state}/>`}
  </div>`:html`<header class="screen-tabs"><div class="match-tabs soft-tabs">${['状態','能力','スタッツ','気持ち','選手層','背番号'].map(t=>html`<button aria-pressed=${mode===t} onClick=${()=>{setMode(t);setSort(null);}}><${LineIcon} name=${ROSTER_ICONS[t]}/> ${t}</button>`)}</div><span>部員${all.length}人</span><${ScreenHelp} topic="選手"/>${mode==='選手層'||mode==='背番号'?null:html`<input aria-label="選手を名前で検索" value=${query} placeholder="名前・読みで検索" onInput=${e=>{setQuery(e.currentTarget.value);}}/>`}</header><div class="screen-body" key="list" ref=${list}>${mode==='選手層'?html`<${DepthScreen} state=${state}/>`:mode==='背番号'?html`<${ShirtNumbersBoard} state=${state} busy=${busy} onChange=${onChange} onConfirm=${onConfirm}/>`:html`<div class="squad-filters"><${LabelHelpLink}/><label>並び順<select aria-label="部員の並び順" value=${order} onChange=${e=>{setOrder(e.currentTarget.value);setSort(null);}}><option value="学年">上級生から</option><option value="位置">GK → FW</option><option>★が多い順</option></select></label><label>選考<select aria-label="選考で絞り込む" value=${filter} onChange=${e=>{setFilter(e.currentTarget.value);}}>${['全員','スタメン','控え','メンバー外','離脱中',...(includeRetired?['引退']:[])].map(v=>html`<option>${v}</option>`)}</select></label><label><input type="checkbox" checked=${includeRetired} onChange=${e=>{setIncludeRetired(e.currentTarget.checked);if(!e.currentTarget.checked&&filter==='引退')setFilter('全員');}}/>引退者も表示</label>${mode==='スタッツ'?statsPeriod:mode==='能力'?html`<small>能力値と直近1年間の伸び</small>`:mode==='気持ち'?html`<small>選手をタップして働きかける${teamMoodBoostOf(state)>0?` ・モチベーションは${MANAGER_NOTE.slice(1,-1)}`:''}</small>`:null}</div><div class=${`squad-table mode-${mode}`}><div class="squad-table-head">${sortHead('選手','name')}${columns.map(([label,key])=>sortHead(label,key))}</div>${players.map(p=>{const mood=mode==='気持ち'?playerMood(p,state.clock.day,teamMoodBoostOf(state)):null;return html`<button ...${quick.bind(p,{level:(ratings[p.id].score/10).toFixed(1),rank:ratings[p.id].rank,stars:ratings[p.id].stars})} onClick=${()=>{scroll.current=list.current.scrollTop;setSelected(p.id);setDetail(mode==='気持ち'?'気持ち':'能力');}}><span class="squad-identity"><${PlayerCard} player=${p} compact=${mode==='状態'} grade=${true} conditions=${mode!=='状態'} level=${(ratings[p.id].score/10).toFixed(1)} rank=${ratings[p.id].rank} stars=${ratings[p.id].stars}><${RegBadge} player=${p}/> ${mode==='状態'?null:html`<${NicknameMark} player=${p} reference=${typeReference}/>`}</${PlayerCard}></span>${mood?html`<b>${motivationLabel(mood.motivation)}</b><b>${dissatisfactionLabel(mood.dissatisfied)}</b><span>${mood.concerns[0]?.label||'—'}${mood.driveDays?' · 奮起中':''}</span>`:mode==='能力'?abilityValues(p,false).map((v,i)=>html`<span class="axis-cell"><small>${v.label}</small><b class=${abilityValueClass(v.value)}>${Math.round(v.value)}</b><${GrowthDelta} value=${delta(p.id,FIELD_AXES[i][1])}/></span>`):mode==='スタッツ'?[stats(p).apps,stats(p).min,'—',stats(p).g,stats(p).a].map(n=>html`<b>${n}</b>`):html`<span title=${selectionLabel(p)}><span class="selection-wide">${selectionLabel(p)}</span><span class="selection-short"><${LineIcon} name=${status(p)==='スタメン'?'team':status(p)==='控え'?'transfer':'player'}/> ${status(p)==='メンバー外'?'外':status(p)==='スタメン'?'先発':status(p)}</span></span><span>${form(p)} <small>${formPercent(p)}%</small></span><span title=${fatigueLabel(p.play.cond.fatigue)}><meter min="0" max="100" value=${p.play.cond.fatigue} aria-label=${`疲労 ${Math.round(p.play.cond.fatigue)}/100 ${fatigueLabel(p.play.cond.fatigue)}`}/></span>`}</button>`;})}</div>${mode==='スタッツ'?html`<small>時間＝分、評価は未集計、G＝得点、A＝アシスト</small>`:null}`}</div>`}<${PlayerPreviewDialog} preview=${quick.preview} onClose=${quick.close}/></main>`;
}

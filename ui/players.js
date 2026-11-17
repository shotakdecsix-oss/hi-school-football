import {playerMood} from '../sim/playerMood.js';
import {MoodReadout,motivationLabel,dissatisfactionLabel,fatigueLabel} from './playerMood.js';
import {Portrait} from './portrait.js';
import {injured,INJURIES} from '../sim/injuries.js';
import {orderedPlayers} from '../sim/coach.js';
import {baseSetup,officialPlayerStats} from '../sim/friendly.js';
import { html, useState, useRef, useLayoutEffect } from './vendor/preact-htm.js';
import {calendar,dateLabel} from '../sim/clock.js';
import {birthdayLabel} from '../sim/birthdays.js';
import {focusOptions,setPlayerFocus} from '../sim/trainingFocus.js';
import {emptyMatchStats} from '../sim/training.js';
import { AB } from '../engine/abil.js';
import { ownPlayers, primaryPosition, POSITIONS,isActivePlayer } from '../sim/players.js';

import {ABILITY_LABELS} from './abilityLabels.js';
export {ABILITY_LABELS} from './abilityLabels.js';
import {abilityValues,sortPlayers,FIELD_AXES,GK_AXES,squadRatings,starsLabel} from '../sim/playerPresentation.js';
export const radarValues=abilityValues;
const form = p => p.play.cond.form > 0 ? '↑' : p.play.cond.form < 0 ? '↓' : '→';
const axes=[[0,-1],[.7071,-.7071],[1,0],[.7071,.7071],[0,1],[-.7071,.7071],[-1,0],[-.7071,-.7071]];
const points = scale => axes.map(([x, y]) => `${100 + x * 62 * scale},${88 + y * 62 * scale}`).join(' ');
export function Radar({ player }) {
  const values = radarValues(player);
  const shape = values.map(({ value }, i) => `${100 + axes[i][0] * 62 * value / 20},${88 + axes[i][1] * 62 * value / 20}`).join(' ');
  return html`<figure class="radar"><svg viewBox="-16 -8 232 200" role="img" aria-label=${values.map(v => `${v.label}${Math.round(v.value)}`).join('、')}>
    ${[[1,'#198b4b'],[.8,'#71a62f'],[.6,'#c4b22b'],[.4,'#b77c21'],[.2,'#963629']].map(([n,color])=>html`<polygon points=${points(n)} fill=${color} stroke="#e8f2e220"/>`)}
    ${axes.map(([x, y]) => html`<line x1="100" y1="88" x2=${100 + x * 62} y2=${88 + y * 62} stroke="#e8f2e220" />`)}
    <polygon points=${shape} fill="#fff1" stroke="#fff" stroke-width="2" />
    ${values.map((v, i) => html`<text x=${100 + axes[i][0] * 88} y=${92 + axes[i][1] * 78} text-anchor="middle" fill="#e8f2e2" font-size="10">${v.label}</text>`)}
    </svg><figcaption>20段階 · ${primaryPosition(player) === 'GK' ? 'GK専用の8軸' : '8軸・能力群の平均'}</figcaption></figure>`;
}
function Bar({ label, n, text = n }) {
  return html`<div class="ability-bar"><span>${label}</span><span class="bar-track"><span style=${{ width: `${n * 5}%` }} /></span><b>${text}</b></div>`;
}
function GrowthHistory({state,player}) {
  const [individual,setIndividual]=useState(false),[axis,setAxis]=useState(null);
  const groups=primaryPosition(player)==='GK'?GK_AXES:FIELD_AXES;
  const options=individual?Object.keys(AB).map(key=>[ABILITY_LABELS[key],[key]]):groups;
  const reports=state.inbox.filter(r=>r.kind==='growth'&&r.params.changes.some(row=>row[0]===player.id)).sort((a,b)=>b.day-a.day);
  const ab=player.play.ab.slice(), points=[{day:state.clock.day,ab:ab.slice()}];
  for(const report of reports) {
    const changes=report.params.changes.filter(row=>row[0]===player.id);
    if(report.day!==points.at(-1).day)points.push({day:report.day,ab:ab.slice()});
    for(const [,k,from] of changes) ab[k]=from;
  }
  if(reports.length) {
    const first=reports.at(-1),from=first.params.summary?.from??Math.max(0,first.day-7);
    points.push({day:from,ab:ab.slice()});
  }
  points.reverse();
  const first=points[0],last=points.at(-1),x=day=>44+336*(day-first.day)/Math.max(1,last.day-first.day),y=n=>156-7*n;
  const series=options.map(([name,keys],i)=>({name,i,color:`hsl(${i*137.508%360} 76% 69%)`,
    values:points.map(p=>keys.reduce((n,key)=>n+p.ab[AB[key]],0)/keys.length/10)}));
  const visible=axis===null?series:[series[axis]],label=axis===null?'全項目':series[axis].name;
  return html`<section class="growth-history"><div class="match-tabs">${['カテゴリ','個別能力'].map((name,i)=>html`<button aria-pressed=${individual===!!i} onClick=${()=>{setIndividual(!!i);setAxis(null);}}>${name}</button>`)}</div>
    <div class="growth-legend"><button aria-pressed=${axis===null} onClick=${()=>setAxis(null)}>全項目</button>
      ${series.map(s=>html`<button aria-pressed=${axis===s.i} onClick=${()=>setAxis(axis===s.i?null:s.i)}><i style=${{background:s.color}}/>${s.name}</button>`)}
    </div>
    ${points.length===1?html`<p>成長記録はまだありません</p>`:html`<svg viewBox="0 0 400 174" role="img" aria-label=${label+'の成長曲線'}>
      ${[0,5,10,15,20].map(n=>html`<g><line x1="44" x2="380" y1=${y(n)} y2=${y(n)} stroke="#6b8474"/><text x="32" y=${y(n)+4} text-anchor="end" fill="currentColor" font-size="10">${n}</text></g>`)}
      ${visible.map(s=>html`<polyline fill="none" stroke=${s.color} stroke-width=${axis===null?1.4:2.4} points=${points.map((p,i)=>`${x(p.day)},${y(s.values[i])}`).join(' ')}><title>${s.name}</title></polyline>`)}
    </svg><p class="growth-range"><span>${dateLabel(first.day)}</span><span>${dateLabel(last.day)}</span></p>`}
  </section>`;
}
function FocusPicker({player,busy,onChange}) {
  return html`<label class="player-focus-picker">個人の重点テーマ
    <select aria-label="個人の重点テーマ" value=${player.play.focus||''} disabled=${busy}
      onChange=${e=>{const value=e.currentTarget.value;onChange(s=>setPlayerFocus(s,player.id,value||null));}}>
      <option value="">設定なし</option>
      <optgroup label="カテゴリ">${focusOptions(player).map(o=>html`<option value=${o.id}>${o.label}</option>`)}</optgroup>
      <optgroup label="個別能力">${Object.keys(AB).map(key=>html`<option value=${'ability:'+key}>${ABILITY_LABELS[key]}</option>`)}</optgroup>
    </select>
    <small>通常練習に参加すると、選んだ能力が伸びやすくなります。</small>
  </label>`;
}
export function PlayersScreen({state,onAct,busy,onChange}) {
  const [mode,setMode]=useState('状態'),[order,setOrder]=useState('学年'),[filter,setFilter]=useState('全員'),[query,setQuery]=useState(''),[selected,setSelected]=useState(null),[detail,setDetail]=useState('能力'),[abilityGroup,setAbilityGroup]=useState(0),[sort,setSort]=useState(null),[direction,setDirection]=useState(-1);
  const [includeRetired,setIncludeRetired]=useState(false),[statsYear,setStatsYear]=useState('current');
  const year=calendar(state.clock.day).season;
  const totals=mode==='スタッツ'||detail==='スタッツ'?officialPlayerStats(state,statsYear==='all'?null:statsYear==='current'?year:+statsYear):new Map();
  const stats=p=>totals.get(p.id)||emptyMatchStats();
  const statsPeriod=html`<label>公式戦 <select aria-label="スタッツの集計期間" value=${statsYear} onChange=${e=>setStatsYear(e.currentTarget.value)}><option value="current">今季</option><option value="all">通算</option>${state.archive.seasons.slice().reverse().map(s=>html`<option value=${s.year}>${s.year}年度</option>`)}</select></label>`;
  const list=useRef(null),scroll=useRef(0);
  useLayoutEffect(()=>{if(!selected&&list.current)list.current.scrollTop=scroll.current;},[selected]);
  const setup=baseSetup(state),all=ownPlayers(state),status=p=>!isActivePlayer(p)?'引退':injured(p,state.clock.day)?'離脱中':setup.selection.slice(0,11).includes(p.id)?'先発':setup.selection.slice(11).includes(p.id)?'控え':'メンバー外';
  const ratings=squadRatings(all);
  const ordered=orderedPlayers(all.filter(p=>(includeRetired||isActivePlayer(p))&&(filter==='全員'||status(p)===filter)&&p.name.join('').includes(query.replaceAll(' ',''))),order==='★が多い順'?'学年':order),players=sort?sortPlayers(ordered,sort,direction,p=>['先発','控え','メンバー外','離脱中','引退'].indexOf(status(p)),p=>mode==='気持ち'?playerMood(p,state.clock.day):stats(p)):order==='★が多い順'?ordered.sort((a,b)=>(ratings[b.id].stars??0)-(ratings[a.id].stars??0)||ratings[b.id].score-ratings[a.id].score):ordered,player=all.find(p=>p.id===selected);
  const ratingLabel=p=>{const r=ratings[p.id];return r.stars===null?`高校 ${r.rank}`:`${starsLabel(r.stars)} · 高校 ${r.rank}`;};
  const columns=mode==='気持ち'?[['モチベーション','motivation'],['不満','dissatisfied'],['主な理由','reason']]:mode==='能力'?FIELD_AXES.map(([name],i)=>[name,`axis:${i}`]):mode==='スタッツ'?[['出場','apps'],['分','min'],['評価','rating'],['G','g'],['A','a']]:[['選考','status'],['調子','form'],['疲労','fatigue']];
  const sortHead=(label,key)=>html`<button disabled=${key==='rating'||key==='reason'} aria-label=${`${label}で並べ替え`} onClick=${()=>{setSort(key);setDirection(sort===key?-direction:['name','status'].includes(key)?1:-1);}}>${label}${sort===key?(direction===1?' ↑':' ↓'):''}</button>`;
  return html`<main class="coach-screen squad-screen">${player?html`<header class="screen-tabs"><button onClick=${()=>setSelected(null)}>‹ 選手一覧</button><strong>${player.name.join(' ')} · ${player.grade}年 ${primaryPosition(player)}</strong><div class="match-tabs">${['能力','適性','スタッツ','成長','気持ち','人物'].map(t=>html`<button aria-pressed=${detail===t} onClick=${()=>setDetail(t)}>${t}</button>`)}</div></header><div class="screen-body player-focus" key=${selected+detail}>
    <header><${Portrait} player=${player} size=${72}/><div><strong>${player.play.no} ${player.name.join(' ')}</strong><small>${player.kana.join(' ')} · ${status(player)}</small><span>${ratingLabel(player)} · 総合 ${(ratings[player.id].score/10).toFixed(1)} / 20</span><span>${fatigueLabel(player.play.cond.fatigue)} · 調子 ${form(player)}</span>${injured(player,state.clock.day)?html`<span>${INJURIES[player.play.cond.injury.kind].name} · 復帰予定 ${dateLabel(player.play.cond.injury.until)}</span>`:null}</div></header>
    ${detail==='能力'?html`<div class="focus-abilities"><${Radar} player=${player}/><div>${radarValues(player).map(v=>html`<${Bar} label=${v.label} n=${v.value} text=${Math.round(v.value)}/>`) }<button class="detail-ability-button" onClick=${()=>setDetail('詳細')}>個別能力を見る</button></div></div>`:detail==='詳細'?html`<div class="ability-groups"><div class="match-tabs">${['技術','判断・気質','身体','GK'].map((g,i)=>html`<button aria-pressed=${abilityGroup===i} onClick=${()=>setAbilityGroup(i)}>${g}</button>`)}</div><div class="individual-abilities">${Object.keys(AB).slice([0,10,20,27][abilityGroup],[10,20,27,32][abilityGroup]).map(k=>html`<${Bar} label=${ABILITY_LABELS[k]} n=${player.play.ab[AB[k]]/10} text=${Math.round(player.play.ab[AB[k]]/10)}/>` )}</div></div>`:detail==='適性'?html`<div class="focus-positions">${POSITIONS.map(pos=>html`<${Bar} label=${pos} n=${player.play.pos[pos]}/>`)}</div>`:detail==='気持ち'?html`<${MoodReadout} player=${player} day=${state.clock.day}/>${isActivePlayer(player)?html`<button onClick=${()=>onAct(player.id)}>この選手に働きかける</button>`:null}`:detail==='成長'?html`${isActivePlayer(player)?html`<${FocusPicker} player=${player} busy=${busy} onChange=${onChange}/>`:null}<${GrowthHistory} key=${player.id} state=${state} player=${player}/>`:detail==='スタッツ'?html`${statsPeriod}<div class="stat-tiles">${[['出場試合',stats(player).apps],['出場時間',`${stats(player).min}分`],['平均評価','未集計'],['得点',stats(player).g],['アシスト',stats(player).a]].map(([label,n])=>html`<article><span>${label}</span><strong>${n}</strong></article>`)}</div>`:html`<div class="person-profile"><${Portrait} player=${player} size=${120}/><div><h2>${player.name.join(' ')}</h2><p>${player.grade}年 · ${primaryPosition(player)} · ${status(player)}</p><p>生年月日 ${birthdayLabel(player.born)}</p><p>${player.play.body.h}cm / ${player.play.body.w}kg · ${player.play.body.foot==='left'?'左':'右'}利き</p><p>${isActivePlayer(player)?'現役の部員':'引退済み・在学中'}</p></div></div>`}
  </div>`:html`<header class="screen-tabs"><div class="match-tabs">${['状態','能力','スタッツ','気持ち'].map(t=>html`<button aria-pressed=${mode===t} onClick=${()=>{setMode(t);setSort(null);}}>${t}</button>`)}</div><span>部員${all.length}人</span><input aria-label="選手を名前で検索" value=${query} placeholder="名前で検索" onInput=${e=>{setQuery(e.currentTarget.value);}}/></header><div class="screen-body" key="list" ref=${list}><div class="squad-filters"><label>並び順<select aria-label="部員の並び順" value=${order} onChange=${e=>{setOrder(e.currentTarget.value);setSort(null);}}><option value="学年">上級生から</option><option value="位置">GK → FW</option><option>★が多い順</option></select></label><label>選考<select aria-label="選考で絞り込む" value=${filter} onChange=${e=>{setFilter(e.currentTarget.value);}}>${['全員','先発','控え','メンバー外','離脱中',...(includeRetired?['引退']:[])].map(v=>html`<option>${v}</option>`)}</select></label><label><input type="checkbox" checked=${includeRetired} onChange=${e=>{setIncludeRetired(e.currentTarget.checked);if(!e.currentTarget.checked&&filter==='引退')setFilter('全員');}}/>引退者も表示</label>${mode==='スタッツ'?statsPeriod:null}</div><div class=${`squad-table mode-${mode}`}><div class="squad-table-head">${sortHead('選手','name')}${columns.map(([label,key])=>sortHead(label,key))}</div>${players.map(p=>{const mood=mode==='気持ち'?playerMood(p,state.clock.day):null;return html`<button onClick=${()=>{scroll.current=list.current.scrollTop;setSelected(p.id);setDetail('能力');}}><span class="squad-identity"><${Portrait} player=${p}/><span><b>${p.play.no} ${p.name.join(' ')}</b><small>${p.grade}年 ${primaryPosition(p)} · ${ratingLabel(p)}</small></span></span>${mood?html`<b>${motivationLabel(mood.motivation)}</b><b>${dissatisfactionLabel(mood.dissatisfied)}</b><span>${mood.concerns[0]?.label||'—'}${mood.driveDays?' · 奮起中':''}</span>`:mode==='能力'?abilityValues(p,false).map(v=>html`<span class="axis-cell"><small>${v.label}</small><b>${Math.round(v.value)}</b></span>`):mode==='スタッツ'?[stats(p).apps,stats(p).min,'—',stats(p).g,stats(p).a].map(n=>html`<b>${n}</b>`):html`<span>${status(p)}</span><span>${form(p)}</span><span><meter min="0" max="100" value=${p.play.cond.fatigue}/>${fatigueLabel(p.play.cond.fatigue)}</span>`}</button>`;})}</div>${mode==='スタッツ'?html`<small>時間＝分、評価は未集計、G＝得点、A＝アシスト</small>`:null}</div>`}</main>`;
}

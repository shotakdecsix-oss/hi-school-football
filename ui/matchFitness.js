import {PlayerLabel,LabelHelpLink} from './playerLabel.js';
import {html,useState} from './vendor/preact-htm.js';
import {substitutionReadout} from '../sim/matchReadout.js';
import {Fitness} from './substitutions.js';
import {slotPositions} from '../sim/friendly.js';
import {INJURY_LABEL} from '../sim/matchEvents.js';

export function MatchFitness({view,onChoose,persons,names=['自校','相手']}) {
  const [team,setTeam]=useState(0);if(!view)return html`<p>準備中…</p>`;
  const data=substitutionReadout(view.input,view.frame,view.events,team),positions=slotPositions(view.input.teams[team].formation,view.input.teams[team].shape);
  const available=data.current.filter(r=>r.slot>0&&r.card!==2&&!r.out&&r.fitness),average=available.length?Math.round(available.reduce((n,r)=>n+r.fitness.percent,0)/available.length):null;
  const watch=data.current.filter(r=>r.card!==2&&!r.out&&r.fitness&&r.fitness.percent<=50).sort((a,b)=>a.fitness.percent-b.fitness.percent);
  return html`<section class="match-fitness"><div class="match-tabs">${names.map((name,i)=>html`<button aria-pressed=${team===i} onClick=${()=>setTeam(i)}>${name}</button>`)}</div>${onChoose?html`<${LabelHelpLink}/>`:null}<p>フィールドプレーヤーの平均 ${average??'―'}% · 退場者を除く</p>${onChoose?html`<p class="muted">50%以下は交代の確認候補。位置・残り時間・警告も見て判断します。</p>`:null}
    ${onChoose&&team===0&&watch.length?html`<div class="fitness-watch">${watch.map(r=>html`<button disabled=${r.pending} onClick=${()=>onChoose(r.slot)}><${PlayerLabel} player=${persons?.[r.player.id]||r.player} name=${`${r.player.no} ${r.player.name}`} grade=${true}/> ${r.fitness.percent}% · ${r.pending?'予約中':'交代を比較'}</button>`)}</div>`:null}
    ${data.current.map(r=>html`<article class="match-fitness-row"><b>${positions[r.slot]} <${PlayerLabel} player=${persons?.[r.player.id]||r.player} name=${`${r.player.no} ${r.player.name}`} grade=${true}/></b><small>${r.minutes}分${r.card===2?' · 退場':r.card===1?' · 警告1枚':''}${r.injury?` · ${INJURY_LABEL[r.injury]}${r.out?'・離脱':'・続行'}`:r.down?' · 倒れています':''}${r.pending?' · 予約中':''}</small>${r.card===2||r.out?null:html`<${Fitness} value=${r.fitness}/><small>最高速度 ${r.fitness?.speed??'―'}% · 加速 ${r.fitness?.acceleration??'―'}%（万全時比）</small>`}</article>`)}
  </section>`;
}

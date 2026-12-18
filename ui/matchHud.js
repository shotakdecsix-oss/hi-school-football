import {html,useEffect,useRef,useState} from './vendor/preact-htm.js';
import {EVENT} from '../sim/matchSession.js';
import {slotPositions} from '../sim/friendly.js';
import {lineupStrength} from '../sim/matchOutlook.js';
import {NationFlag} from './nationFlag.js';

// 試合入力と途中集計を表示する。集計は試合ワーカーから一定間隔で読む。
export function MatchHud({view,names,colors,clock,load,onStats,nationIds}) {
  const [poss,setPoss]=useState(null),loader=useRef(load);loader.current=load;
  const bucket=Math.floor((view.frame.t||0)/2400);
  useEffect(()=>{let active=true;
    const data=view.stats?Promise.resolve(view.stats):loader.current?.();
    data?.then(s=>{if(active&&s?.poss)setPoss(s.poss);}).catch(()=>{});
    return()=>{active=false;};
  },[bucket,view.finished]);
  const teams=view.input.teams,levels=teams.map(t=>lineupStrength(t.players.map(p=>p.ab),slotPositions(t.formation,t.shape)));
  const sum=poss?.reduce((a,b)=>a+b,0)||0,share=sum?Math.round(poss[0]/sum*100):null;
  const shots=view.shots??view.events.reduce((a,e)=>{if(e[1]===EVENT.SHOT&&e[2]>=0&&e[2]<2)a[e[2]]++;return a;},[0,0]);
  const recent=[0,0],until=view.frame.t;
  for(let i=view.events.length-1;i>=0;i--){const e=view.events[i];if(e[0]<until-6000)break;if(e[1]===EVENT.SHOT&&e[2]>=0&&e[2]<2)recent[e[2]]++;}
  return html`<div class="match-hud" aria-label="試合情報">
    <section class="hud-panel hud-score"><div class="hud-teams">${names.map((n,i)=>html`<span>${nationIds?.[i]
      ? html`<${NationFlag} id=${nationIds[i]} name=${n}/>` : html`<i style=${{background:colors?.[i]?.shirt||'#64748b'}}/>`}<b>${n}</b><small>戦力 ${levels[i].toFixed(1)}</small></span>`)}</div>
      <strong class="hud-result">${view.frame.score.join(' – ')}</strong><time>${clock}</time></section>
    <button class="hud-panel hud-stats" onClick=${onStats} aria-label="試合スタッツを開く">
      <span>シュート <b>${shots.join(' – ')}</b></span><span>支配率 <b>${share===null?'—':share+'% – '+(100-share)+'%'}</b></span>
      <small>直近の流れ · シュート ${recent.join(' – ')}</small>
    </button>
  </div>`;
}

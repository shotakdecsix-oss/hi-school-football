import {html} from './vendor/preact-htm.js';
import {yearCycle,QUARTERS} from '../sim/yearCycle.js';
import {calendar} from '../sim/clock.js';
import {LineIcon} from './lineIcon.js';
// 一年のサイクル（B112-b）: 4つの帯のどこにいるかと、次の2件だけ。説明は「？」へ。
const SHORT={summerCamp:['camp','夏合宿'],springCamp:['camp','春合宿'],winterBreak:['rest','冬休み'],recruitOpen:['player','勧誘開始'],recruitClose:['player','勧誘締切'],result:['player','勧誘結果'],captain:['player','主将検討'],career:['report','進路発表'],review:['target','振り返り'],transition:['next','年度更新'],match:['cups','試合']};
export function YearCycle({state}) {
  const {quarter,events}=yearCycle(state),idx=QUARTERS.indexOf(quarter),show=events.slice(0,1);
  return html`<section class="home-card year-cycle" aria-label="四半期"><header><span class="home-eyebrow"><${LineIcon} name="week"/>四半期</span><b class="home-quarter-badge">Q${idx+1}</b></header><strong class="home-quarter-name">${quarter.name}</strong>
    <ol class="year-quarters" aria-label=${`一年の4つの区切り、いまは${quarter.name}`}>${QUARTERS.map((q,i)=>html`<li class=${i===idx?'on':i<idx?'past':''} aria-hidden="true"></li>`)}</ol>
    <ul class="year-next">${show.map(e=>{const [icon,w]=SHORT[e.id]||['next',e.label];const word=e.id==='match'?e.label.replace('の試合','')+'戦':w;
      return html`<li aria-label=${`${e.date} ${e.label}`}><time>${calendar(e.day).month}/${calendar(e.day).date}</time><${LineIcon} name=${icon}/><span class="home-word">${word}</span></li>`;})}</ul>
    <details class="home-q"><summary aria-label="一年のサイクルの説明"><span aria-hidden="true">？</span></summary><div class="home-q-body"><p>${quarter.theme}</p>${events.map(e=>html`<p>${calendar(e.day).month}/${calendar(e.day).date} ${e.label}</p>`)}</div></details></section>`;
}

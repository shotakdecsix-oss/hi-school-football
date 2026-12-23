import {html} from './vendor/preact-htm.js';
import {calendar} from '../sim/clock.js';
import {opponentId} from '../sim/competitions.js';
import {ownFixtures,shortComp,schoolDisplayName} from '../sim/coach.js';
import {ownPlayers,isActivePlayer} from '../sim/players.js';
import {fixtureScore,ResultMark} from './resultOverlay.js';
import {LineIcon} from './lineIcon.js';

// 1行に収め字数を抑えるため、校名の「高校」とランクの（X）を省く（全名は title と読み上げに残す）。
const brief=name=>name.replace(/高校(（[A-Z]）)?$/,'');
// B166 高校ホームの下の段と体調カード: 疲労上位・直近の結果・順位。どれも保存された値を読むだけ。
export function FatigueTop({state,word}) {
  const top=ownPlayers(state).filter(isActivePlayer).map(p=>({p,f:Math.round(p.play.cond.fatigue)}))
    .filter(x=>x.f>0).sort((a,b)=>b.f-a.f||a.p.play.no-b.p.play.no).slice(0,3);
  if(!top.length)return null;
  return html`<ul class="home-tired" aria-label="疲労の多い選手">${top.map(({p,f})=>{
    const name=Array.isArray(p.name)?p.name.join(' '):p.name;
    return html`<li key=${p.id} title=${`${name} ${word(f)}`} aria-label=${`${name} ${word(f)}`}><span>${Array.isArray(p.name)?p.name[0]:p.name}</span><i aria-hidden="true"><b style=${{width:`${Math.max(4,Math.min(100,f))}%`}}></b></i></li>`;})}</ul>`;
}
export function RecentResults({state,onNavigate}) {
  const rows=ownFixtures(state).filter(m=>m.res).sort((a,b)=>b.day-a.day||b.id.localeCompare(a.id)).slice(0,2);
  return html`<section class="home-card home-results" aria-label="直近の結果"><header><span class="home-eyebrow"><${LineIcon} name="report"/>結果</span><button class="home-link" aria-label="大会で結果を見る" onClick=${()=>onNavigate('大会')}>›</button></header>
    ${rows.length?html`<ul class="home-rows">${rows.map(m=>{const r=fixtureScore(m,state.ownSchool),opp=schoolDisplayName(state,opponentId(state,m)),c=calendar(m.day);
      return html`<li key=${m.id} aria-label=${`${c.month}月${c.date}日 ${shortComp(state.comps[m.comp])} ${opp} ${r.label}`}><time>${c.month}/${c.date}</time><${ResultMark} outcome=${r.outcome}/><b>${r.label}</b><span title=${opp}>${brief(opp)}</span></li>`;})}</ul>`
      :html`<p class="home-none-row">まだ試合なし</p>`}</section>`;
}
// 今年度の県リーグの、自校とその前後（3校）。開幕前は順位を付けない。
export function LeagueStanding({state}) {
  const comp=state.comps[state.schools[state.ownSchool].league],table=comp?.season===calendar(state.clock.day).season?comp.table:null;
  const at=table?.findIndex(r=>r[0]===state.ownSchool)??-1,started=at>=0&&table.some(r=>r[1]>0);
  const from=started?Math.max(0,Math.min(at-1,table.length-3)):0;
  return html`<section class="home-card home-standing" aria-label="県リーグの順位"><header><span class="home-eyebrow"><${LineIcon} name="table"/>順位</span></header>
    ${started?html`<ol class="home-rows">${table.slice(from,from+3).map((r,i)=>{const name=schoolDisplayName(state,r[0]);
      return html`<li key=${r[0]} class=${r[0]===state.ownSchool?'own':''} aria-current=${r[0]===state.ownSchool?'true':null}><time>${from+i+1}</time><span title=${name}>${brief(name)}</span><b>${r[7]}点</b></li>`;})}</ol>`
      :html`<p class="home-none-row">開幕前</p>`}</section>`;
}

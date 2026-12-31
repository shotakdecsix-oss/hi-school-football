import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {fitnessPlanning,readiness} from '../sim/fitnessPlanning.js';
import {slotPositions} from '../sim/friendly.js';
import {dateLabel} from '../sim/clock.js';
import {Portrait} from './portrait.js';

export function FitnessPlanning({state,setup}) {
  const {recent,fixtures}=fitnessPlanning(state),positions=slotPositions(setup.formation,setup.shape);
  return html`<section class="fitness-planning">
    <div class="fitness-calendar">${fixtures.map((m,i)=>html`<span>${dateLabel(m.day)} · ${m.day===state.clock.day?'今日':`あと${m.day-state.clock.day}日`}${i?m.day-fixtures[i-1].day===1?' · 連戦':` · 中${m.day-fixtures[i-1].day-1}日`:''}</span>`)}</div>
    <div class="fitness-table-scroll"><table class="fitness-table"><caption>疲労が高い順</caption><thead><tr><th>選手</th><th>疲労</th><th>動き</th><th>スタミナ</th><th>7日間</th><th>休めば</th></tr></thead><tbody>${setup.selection.map((id,i)=>({id,i})).filter(row=>row.id).sort((a,b)=>state.persons[b.id].play.cond.fatigue-state.persons[a.id].play.cond.fatigue||a.i-b.i).map(({id,i})=>{const p=state.persons[id],r=readiness(p),load=recent.get(id);return html`<tr><th><${Portrait} player=${p}/><span><${PlayerLabel} player=${p} number=${true}/><small>${i<11?positions[i]:'控え'} · ${p.grade}年</small></span></th><td><meter min="0" max="100" value=${r.fatigue} aria-label=${`${p.name.join(' ')}の蓄積疲労`}/>${r.fatigue}</td><td>${r.factor}%</td><td>${r.stamina.toFixed(1)}</td><td>${load?.minutes??0}分<small>${load?`${state.clock.day-load.lastDay}日前`:'—'}</small></td><td>${r.afterRest}</td></tr>`;})}</tbody></table></div>

  </section>`;
}

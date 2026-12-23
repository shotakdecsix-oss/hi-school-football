import {PlayerLabel} from './playerLabel.js';
import {html} from './vendor/preact-htm.js';
import {fitnessPlanning,readiness} from '../sim/fitnessPlanning.js';
import {slotPositions} from '../sim/friendly.js';
import {dateLabel} from '../sim/clock.js';
import {REST_RECOVERY,matchFatigueIncrease} from '../sim/training.js';
import {Portrait} from './portrait.js';

export function FitnessPlanning({state,setup}) {
  const {recent,fixtures}=fitnessPlanning(state),positions=slotPositions(setup.formation,setup.shape);
  return html`<section class="fitness-planning"><h3>体調と連戦の確認</h3>
    <div class="fitness-calendar">${fixtures.map((m,i)=>html`<span>${dateLabel(m.day)} · ${m.day===state.clock.day?'今日':`あと${m.day-state.clock.day}日`}${i?` · 前の予定から${m.day-fixtures[i-1].day}日`:''}</span>`)}</div>
    <div class="fitness-table-scroll"><table class="fitness-table"><caption>先発・控え · 疲労が高い順 · 直近7日の出場</caption><thead><tr><th>選手／選考</th><th>蓄積疲労</th><th>疲労係数</th><th>スタミナ</th><th>直近出場</th><th>終日休養なら</th></tr></thead><tbody>${setup.selection.map((id,i)=>({id,i})).filter(row=>row.id).sort((a,b)=>state.persons[b.id].play.cond.fatigue-state.persons[a.id].play.cond.fatigue||a.i-b.i).map(({id,i})=>{const p=state.persons[id],r=readiness(p),load=recent.get(id);return html`<tr><th><${Portrait} player=${p}/><span><${PlayerLabel} player=${p} number=${true}/><small>${i<11?positions[i]:'控え'} · ${p.grade}年</small></span></th><td><meter min="0" max="100" value=${r.fatigue} aria-label=${`${p.name.join(' ')}の蓄積疲労`}/>${r.fatigue}/100</td><td>${r.factor}%</td><td>${r.stamina.toFixed(1)}/20</td><td>${load?.minutes??0}分<small>${load?`最後の出場から${state.clock.day-load.lastDay}日`:'出場記録なし'}</small></td><td>${r.afterRest}/100</td></tr>`;})}</tbody></table></div>
    <p>試合中の体力は100%から始まります。日々の疲労は開始前の能力に反映され、さらに試合中の消耗が重なります。スタミナ能力が高い選手は消耗を抑えます。</p><p class="muted">疲労の能力係数は、速さ・スタミナ・判断など対象能力にかかる疲労分だけの値です。調子・意欲・適性は別に反映します。「終日休養なら」は疲労が${REST_RECOVERY}下がる場合の目安で、今後の予定を変更する操作ではありません。</p>
    <p>交代は体力50%以下の選手を確認候補にし、残り時間・位置適性・警告も見て判断します。80分出場で蓄積疲労は${matchFatigueIncrease(80)}前後の加算（GK・CBは少なめ、よく走る位置は多め、スタミナが高いほど少なめ）。おすすめ練習は公式戦翌日の回復を優先します。連戦では控えにも出場を分け、手動の練習予定と個別休養の設定を確認してください。</p>
  </section>`;
}

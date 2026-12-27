// 新チームの目標の選択と、今の状態（引退の日・部の目標）。中身は sim/newTeamGoal.js。
import {html} from './vendor/preact-htm.js';
import {newTeamOptions,newTeamGoalOf,newTeamGoalOpen,chooseNewTeamGoal,targetLabel} from '../sim/newTeamGoal.js';
import {judgeTarget} from '../sim/yearGoals.js';

export function NewTeamGoal({state,busy,onChange}) {
  const goal=newTeamGoalOf(state),options=onChange?newTeamOptions(state):[];
  if(!goal&&!options.length)return null;
  const same=o=>goal&&o.target.comp===goal.comp&&o.target.kind===goal.kind&&o.target.value===goal.value;
  return html`<section class="soft-card newteam-goal" aria-label="新チームの目標"><h3>新チームの目標</h3>
    ${goal?html`<p><b>${targetLabel(state,goal)}</b> · ${judgeTarget(state,goal).text}</p>`:html`<p>1つ選べます（任意）。達成すると、翌年度に勧誘する選手の入部の見込みが上がります。</p>`}
    ${options.length?html`<div class="newteam-options">${options.map(o=>html`<button key=${o.key} disabled=${busy} aria-pressed=${!!same(o)} onClick=${()=>onChange(s=>chooseNewTeamGoal(s,o.key))}>${o.label}</button>`)}</div>
      <small>引退後の最初の公式戦の結果が出るまで選び直せます。</small>`:goal&&!newTeamGoalOpen(state)?html`<small>公式戦が始まったので、変更できません。</small>`:null}
  </section>`;
}

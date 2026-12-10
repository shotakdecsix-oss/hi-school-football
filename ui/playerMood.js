import {html} from './vendor/preact-htm.js';
import {playerMood,moodTrainingFactor,moodMatchFactor} from '../sim/playerMood.js';

export const motivationLabel=n=>n>=80?'とても意欲的':n>=60?'意欲的':n>=40?'落ち着いている':n>=20?'意欲が低い':'意欲を失っている';
export const dissatisfactionLabel=n=>n===0?'なし':n<25?'少し気になっている':n<60?'不満がある':'強い不満';
export const fatigueLabel=n=>n>=70?'疲労が大きい':n>=50?'疲れ気味':n>=25?'少し疲れている':'余裕あり';
export const effectArrow=factor=>{
  const amount=Math.abs(Math.round((factor-1)*100));
  return amount<1?'→':(factor>1?'⬆️':'⬇️').repeat(amount>=25?3:amount>=10?2:1);
};
import {moodNote} from '../sim/personality.js';
export const MANAGER_NOTE='（マネージャー・主将の効果を含む）';
export function MoodReadout({player,day,boost=0}) {
  const mood=playerMood(player,day,boost),note=moodNote(player,day);
  return html`<div class="player-mood"><p class="mood-line"><b>${note.name}</b> ${note.line}${note.tip?html` <small>${note.tip.text}</small>`:null}</p><p>モチベーション <b>${motivationLabel(mood.motivation)}</b>${boost>0?html` <small>${MANAGER_NOTE}</small>`:null}</p>
    <p>不満 <b>${dissatisfactionLabel(mood.dissatisfied)}</b></p>
    ${mood.concerns.length?html`<ul>${mood.concerns.map(c=>html`<li>${c.label}</li>`)}</ul>`:html`<p>不満はありません。</p>`}
    ${mood.driveDays?html`<p><strong>奮起中 · 残り${mood.driveDays}日</strong></p>`:null}
    <small>気持ちによる練習効率 ${effectArrow(moodTrainingFactor(player,day,boost))} ／ 試合の判断・集中など ${effectArrow(moodMatchFactor(player,boost))}</small>
  </div>`;
}

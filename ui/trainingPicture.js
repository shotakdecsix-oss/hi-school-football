import {html} from './vendor/preact-htm.js';
import {sessionLabel,sessions,INTENSITIES} from '../sim/training.js';
import {dateLabel} from '../sim/clock.js';
import {GrowthList} from './coachParts.js';
import {TrainingScene} from './trainingScene.js';

// 公開プロパティと呼び出し元は維持し、説明用の絵だけを差し替える。
export function TrainingPicture({menu,animated=false,intensity='normal'}) {
  return html`<${TrainingScene} menu=${menu} animated=${animated} intensity=${intensity} label=${`${sessionLabel({menu})}の図`}/>`;
}
export function TrainingAnimation({day,plan,state,changes=[],restCount=0,nextOfficial,onDismiss}) {
  return html`<div class="training-animation" onClick=${event=>{event.stopPropagation();onDismiss();}}><section><div role="status" aria-live="polite"><span class="eyebrow">TRAINING DAY</span><h2>${dateLabel(day)}</h2><div class="animation-sessions">${(plan.automatic?sessions(plan).slice(0,1):sessions(plan)).map((entry,i)=>html`<figure><figcaption>${plan.winterBreak?'年末年始の休養':plan.camp?'合宿':plan.automatic?'試合日（通常練習なし）':`${i?'午後':'午前'} · ${sessionLabel(entry)}`} ${['rest','match'].includes(entry.menu)?'':'・'+INTENSITIES[entry.intensity].name}</figcaption><${TrainingPicture} menu=${entry.menu} intensity=${entry.intensity} animated=${true}/></figure>`)}</div>${changes.length?html`<${GrowthList} state=${state} changes=${changes}/>`:html`<p>${sessions(plan).every(e=>e.menu==='rest')?'コンディションを整えています':'今日の練習を終えました'}</p>`}${restCount?html`<p>疲労による個別休養 ${restCount}人</p>`:null}<p>次の公式戦 ${nextOfficial}</p></div><button type="button" class="primary advance-button">タップで閉じる</button></section></div>`;
}

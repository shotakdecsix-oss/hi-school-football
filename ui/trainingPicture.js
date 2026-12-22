import {html} from './vendor/preact-htm.js';
import {sessionLabel,sessions,INTENSITIES} from '../sim/training.js';
import {dateLabel} from '../sim/clock.js';
import {DayFeel} from './feel.js';
import {TrainingScene} from './trainingScene.js';
import {schoolKit} from '../data/kits.js';
import {baseSetup} from '../sim/friendly.js';

// 公開プロパティと呼び出し元は維持し、説明用の絵だけを差し替える。
// 練習の絵に出す自校の選手と色（ホームと同じ）
export function ownScene(state) {
  return {players:baseSetup(state).selection.slice(0,6).map(id=>state.persons[id]).filter(Boolean),kit:schoolKit(state.schools[state.ownSchool],state.ownSchool)};
}
export function TrainingPicture({menu,animated=false,intensity='normal',winterBreak=false,players,kit}) {
  return html`<${TrainingScene} menu=${menu} animated=${animated} intensity=${intensity} winterBreak=${winterBreak} players=${players} kit=${kit} label=${`${winterBreak?'年末年始の休養':sessionLabel({menu})}の図`}/>`;
}
export function TrainingAnimation({day,plan,state,feel=[],restCount=0,nextOfficial,onDismiss}) {
  const own=ownScene(state);
  return html`<div class="training-animation" onClick=${event=>{event.stopPropagation();onDismiss();}}><section><div role="status" aria-live="polite"><span class="eyebrow">TRAINING DAY</span><h2>${dateLabel(day)}</h2><div class="animation-sessions">${(plan.automatic?sessions(plan).slice(0,1):sessions(plan)).map((entry,i)=>html`<figure><figcaption>${plan.winterBreak?'年末年始の休養':plan.camp?'合宿':plan.automatic?'試合日（通常練習なし）':`${i?'午後':'午前'} · ${sessionLabel(entry)}`} ${['rest','match'].includes(entry.menu)?'':'・'+INTENSITIES[entry.intensity].name}</figcaption><${TrainingPicture} menu=${entry.menu} intensity=${entry.intensity} winterBreak=${!!plan.winterBreak} animated=${true} players=${own.players} kit=${own.kit}/></figure>`)}</div>${feel.length?html`<${DayFeel} state=${state} rows=${feel}/>`:html`<p>${sessions(plan).every(e=>e.menu==='rest')?'コンディションを整えています':'今日の練習を終えました'}</p>`}${restCount?html`<p>疲労による個別休養 ${restCount}人</p>`:null}<p>次の公式戦 ${nextOfficial}</p></div><button type="button" class="primary advance-button">進める →</button></section></div>`;
}

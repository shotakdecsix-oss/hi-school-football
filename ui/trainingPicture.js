import {html} from './vendor/preact-htm.js';
import {sessionLabel,sessions,INTENSITIES} from '../sim/training.js';
import {dateLabel} from '../sim/clock.js';
import {GrowthList} from './coachParts.js';

export function TrainingPicture({menu,animated=false,intensity='normal'}) {
  const running=['running','physical'].includes(menu),game=['match','scrimmage'].includes(menu);
  return html`<svg class=${`training-picture ${animated?'animated':''} menu-${menu} intensity-${intensity}`} viewBox="0 0 180 100" role="img" aria-label=${`${sessionLabel({menu})}の図`}><rect x="1" y="1" width="178" height="98" rx="8" fill="#174e37"/>
    ${menu==='rest'?html`<path d="M35 75V35 M35 65h110v10 M40 45h25v20h-25 M65 50h75v15" fill="none" stroke="#c6dcbc" stroke-width="5"/><text x="88" y="36" fill="#ffcf33" font-size="25">Z z</text>`:menu==='physical'?html`<path class="exercise-player" d="M48 40h84 M48 22v36 M38 29v22 M132 22v36 M142 29v22 M70 78l15-24h10l15 24" fill="none" stroke="#c6dcbc" stroke-width="7"/><circle cx="90" cy="24" r="9" fill="#ffcf33"/>`:menu==='running'?html`<path d="M35 20h110q25 0 25 30t-25 30H35Q10 80 10 50t25-30Z" fill="none" stroke="#b8d7bd70" stroke-width="3"/><g class="exercise-player"><circle cx="88" cy="27" r="8" fill="#ffcf33"/><path d="m88 38-7 21-18 18 M81 59l25 18 M85 44l-20 6 M85 44l19 9 13-12" stroke="#d0e4bd" fill="none" stroke-width="5"/></g>`:html`
    <path d="M8 8h164v84H8z M90 8v84" fill="none" stroke="#c5e2ca60"/><circle cx="90" cy="50" r="14" fill="none" stroke="#c5e2ca50"/>
    ${['shoot','setplay'].includes(menu)?html`<path d="M151 32h20v36h-20z M151 42h20 M151 56h20 M160 32v36" fill="none" stroke="#e4eddf" stroke-width="2"/><path class="exercise-path" d="M52 70 162 48" stroke="#ffcf33" stroke-width="2" stroke-dasharray="4 4"/>`:html`<path class="exercise-path" d="M42 73 90 24 133 73Z" fill="none" stroke="#ffcf33" stroke-dasharray="4 4" stroke-width="2"/>`}
    ${menu==='basic'?html`${[57,84,111].map(x=>html`<path d=${`M${x} 54l-5 12h10Z`} fill="#f9a653"/>`)}`:menu==='defense'?html`<path d="M75 34h14v15l-7 8-7-8z M105 34h14v15l-7 8-7-8z" fill="#8fd3ff" stroke="#ddf2ff"/>`:menu==='tactics'?html`<path d="M60 20v60 M120 20v60 M25 50h130" stroke="#abd5f0" stroke-dasharray="3 3"/><text x="100" y="45" font-size="13" fill="#fff">↗</text>`:null}
    ${menu==='setplay'?html`<path d="M16 25V8l14 5-14 5" stroke="#ffcf33" fill="#ffcf33"/>`:null}
    ${[[42,73],[90,24],[133,73]].map(([x,y],i)=>html`<g class=${`exercise-player player-${i}`}><circle cx=${x} cy=${y-8} r="4" fill="#ead6b7"/><path d=${`M${x-6} ${y-3}h12l3 13h-18Z`} fill=${game&&i===1?'#f57565':i===1?'#ffcf33':'#9cdb8d'}/><path d=${`M${x-3} ${y+10}v8 M${x+3} ${y+10}v8`} stroke="#d6e4c9" stroke-width="3"/></g>`)}<circle class="exercise-ball" cx="51" cy="81" r="4" fill="#fff" stroke="#193025"/>`}
  </svg>`;
}
export function TrainingAnimation({day,plan,state,changes=[]}) {
  return html`<div class="training-animation" role="status" aria-live="polite"><section><span class="eyebrow">TRAINING DAY</span><h2>${dateLabel(day)}</h2><div class="animation-sessions">${(plan.automatic?sessions(plan).slice(0,1):sessions(plan)).map((entry,i)=>html`<figure><figcaption>${plan.automatic?'試合日（通常練習なし）':i?'午後':'午前'} · ${sessionLabel(entry)} ${['rest','match'].includes(entry.menu)?'':'・'+INTENSITIES[entry.intensity].name}</figcaption><${TrainingPicture} menu=${entry.menu} intensity=${entry.intensity} animated=${true}/></figure>`)}</div>${changes.length?html`<${GrowthList} state=${state} changes=${changes}/>`:html`<p>${sessions(plan).every(e=>e.menu==='rest')?'コンディションを整えています':'次の成長判定に向けて練習を積み重ねています'}</p>`}<small>自動で次の日へ進みます</small></section></div>`;
}

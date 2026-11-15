import {html} from './vendor/preact-htm.js';
import {sessionLabel,sessions} from '../sim/training.js';
import {dateLabel} from '../sim/clock.js';

// 練習内容を示す図。試合エンジンのプレー再生とは別の説明用アニメーション。
export function TrainingPicture({menu,animated=false}) {
  const rest=menu==='rest',run=['running','physical'].includes(menu),shoot=['shoot','setplay'].includes(menu);
  return html`<svg class=${`training-picture ${animated?'animated':''} menu-${menu}`} viewBox="0 0 160 92" role="img" aria-label=${`${sessionLabel({menu})}の図`}>
    <rect x="1" y="1" width="158" height="90" rx="8" fill="#174e37"/><path d="M8 8h144v76H8z M80 8v76 M8 30h20v32H8 M152 30h-20v32h20" fill="none" stroke="#c5e2ca60"/><circle cx="80" cy="46" r="13" fill="none" stroke="#c5e2ca60"/>
    ${rest?html`<path d="M44 60h72 M50 60V38h60v22" stroke="#accbb7" fill="none" stroke-width="4"/><text x="78" y="35" fill="#ffcf33" font-size="20">Z z</text>`:html`
      <path class="exercise-path" d=${run?'M38 24h84v44H38z':shoot?'M40 62Q82 54 142 46':'M42 60 80 24 116 62Z'} stroke="#ffcf33" stroke-dasharray="4 4" fill="none"/>
      ${[[42,60],[80,24],[116,62]].map(([x,y],i)=>html`<g class=${`exercise-player player-${i}`}><circle cx=${x} cy=${y} r="7" fill=${i===1?'#ffcf33':'#a4e383'}/><circle cx=${x} cy=${y-10} r="3" fill="#ead6b7"/></g>`)}
      <circle class="exercise-ball" cx="49" cy="53" r="3.5" fill="#fff" stroke="#152a20"/>
      ${['defense','tactics','match','scrimmage'].includes(menu)?html`<path d="M56 42h48 M56 48h48" stroke="#8fd3ff" stroke-width="4"/>`:null}`}
  </svg>`;
}
export function TrainingAnimation({day,plan}) {
  return html`<div class="training-animation" role="status" aria-live="polite"><section><span class="eyebrow">TRAINING DAY</span><h2>${dateLabel(day)}</h2><div class="animation-sessions">${sessions(plan).map((entry,i)=>html`<figure><figcaption>${i?'午後':'午前'} · ${sessionLabel(entry)}</figcaption><${TrainingPicture} menu=${entry.menu} animated=${true}/></figure>`)}</div><p class="muted">今日のメニューを実施しています</p></section></div>`;
}

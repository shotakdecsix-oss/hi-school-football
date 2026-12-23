import {html} from './vendor/preact-htm.js';
import {calendar} from '../sim/clock.js';
import {powerOf} from '../sim/competitions.js';
import {highSchoolRank} from '../sim/playerPresentation.js';
import {emblemOf} from '../data/emblem.js';
import {Emblem} from './emblem.js';

// 次の公式戦はホームの「次の公式戦」カードだけに出す（B166）。
export function HomeBarInfo({state,trial=false}) {
  const day=state.clock.day,c=calendar(day),school=state.schools[state.ownSchool];
  const rank=highSchoolRank(powerOf(state,state.ownSchool)*10);
  return html`<div class="home-bar-date"><small>${trial?'確認用 · ':''}${c.season}年度</small><strong>${c.month}月${c.date}日（${'日月火水木金土'[c.weekday]}）</strong></div>
    <span class="home-bar-arrow" aria-hidden="true">→</span>
    <div class="home-bar-school" title=${`${school.name}（${rank}）`}><${Emblem} emblem=${emblemOf(school,state.ownSchool)} size=${24}/><strong>${school.name}</strong><b aria-label=${`自校ランク ${rank}`}>${rank}</b></div>`;
}

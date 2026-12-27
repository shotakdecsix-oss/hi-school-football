// 卒業生の来訪の画面。一大イベントと同じ見た目（bigEvent.css）を使う。判定は sim/alumniVisit.js。
import { html, useEffect, useMemo, useRef } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { schoolPortraitKit } from './schoolPortraitKit.js';
import { ABILITY_LABELS } from './abilityLabels.js';
import { AB } from '../engine/abil.js';
import { primaryPosition } from '../sim/players.js';
import { visitView } from '../sim/alumniVisit.js';

const KEYS = Object.keys(AB);
const abilityName = k => ABILITY_LABELS[KEYS.find(n => AB[n] === k)];
const full = p => p.name.join(' ');
const JOB = { universityFootball: '大学', communityFootball: '社会人チーム' };

export function AlumniVisitDialog({ state, notice, result, busy, error, onChoose, onLater, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const view = useMemo(() => result ? null : visitView(state, notice), [state, notice, result]);
  if (!result && !view) return null;
  const alumnus = result?.alumnus ?? view.alumnus;
  return html`<dialog ref=${dialog} class=${`big-event alumni-visit ${result ? 'result great' : 'omen'}`} aria-label="卒業生の来訪" data-visit="1" onCancel=${e => { e.preventDefault(); if (!busy) (result ? onClose : onLater)(); }}>
    <span class="big-rays" aria-hidden="true"></span>
    <div class="big-stage">
      <figure class="big-hero"><span class="big-ring" aria-hidden="true"></span>
        <${Portrait} player=${alumnus} size=${150} mood=${2} kit=${schoolPortraitKit(state, alumnus)}/>
        <figcaption><b>${full(alumnus)}</b><small>${view ? `${view.gradYear}年度卒・${view.age}歳・${view.pro ? 'プロ' : JOB[view.role] ?? 'サッカー継続'}・` : ''}${primaryPosition(alumnus)}</small></figcaption></figure>
      <div class="big-body">
        <header><span class="big-kicker">卒業生の来訪</span><h2>${result ? '弟子入りの成果' : '誰に教えてもらう？'}</h2></header>
        ${view ? html`<p class="big-omen">「${view.keys.map(abilityName).join('と')}なら教えられるぞ」</p>
          <div class="big-choices">${view.pupils.map((x, i) => html`<button key=${x.player.id} style=${{ '--i': Math.min(i, 6) }} disabled=${busy} onClick=${() => onChoose(x.player.id)}>
            <b>${full(x.player)}</b> <small>${x.player.grade}年・${primaryPosition(x.player)}　${x.gains.map(([k, now, n]) => `${abilityName(k)} ${(now / 10).toFixed(1)}→${((now + n) / 10).toFixed(1)}`).join('　')}</small></button>`)}</div>
          ${error ? html`<p class="talk-error" role="alert">${error}</p>` : null}
          <div class="big-foot"><small>あと${view.days}日</small><button class="big-later" disabled=${busy} onClick=${onLater}>あとで</button></div>`
        : html`<p class="big-text">${full(result.player)}は、${full(result.alumnus)}の指導を受けた。</p>
          <ul class="big-gains">${result.gains.map(([k, n], i) => html`<li key=${k} style=${{ '--i': i }}>${abilityName(k)} <b>+${(n / 10).toFixed(1)}</b></li>`)}</ul>
          <div class="big-foot"><small></small><button class="big-later" autofocus disabled=${busy} onClick=${onClose}>閉じる</button></div>`}
      </div>
    </div>
  </dialog>`;
}

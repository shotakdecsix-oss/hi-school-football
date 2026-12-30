import { GuideMessage } from './guide.js';
// 卒業生の来訪の画面。一大イベントと同じ見た目（bigEvent.css）を使う。判定は sim/alumniVisit.js。
import { html, useEffect, useMemo, useRef } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { schoolPortraitKit } from './schoolPortraitKit.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { rankName, starsLabel } from '../sim/playerPresentation.js';
import { AB } from '../engine/abil.js';
import { primaryPosition } from '../sim/players.js';
import { visitView } from '../sim/alumniVisit.js';

const KEYS = Object.keys(AB);
const abilityName = k => ABILITY_LABELS[KEYS.find(n => AB[n] === k)];
const full = p => p.name.join(' ');
const num = v => (v / 10).toFixed(1);
const JOB = { universityFootball: '大学', communityFootball: '社会人チーム' };

export function AlumniVisitDialog({ state, notice, result, busy, error, onChoose, onLater, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const view = useMemo(() => result ? null : visitView(state, notice), [state, notice, result]);
  if (!result && !view) return null;
  const alumnus = result?.alumnus ?? view.alumnus;
  return html`<dialog ref=${dialog} class=${`big-event alumni-visit ${result ? `result ${result.great ? 'great' : 'good'}` : 'omen'}`} aria-label="卒業生の来訪" data-visit="1" onCancel=${e => { e.preventDefault(); if (!busy) (result ? onClose : onLater)(); }}>
    <span class="big-rays" aria-hidden="true"></span>
    <div class="big-stage">
      <figure class="big-hero"><span class="big-ring" aria-hidden="true"></span>
        <${Portrait} player=${alumnus} size=${150} mood=${2} kit=${schoolPortraitKit(state, alumnus)}/>
        <figcaption><b>${full(alumnus)}</b><small>${view ? `${view.gradYear}年度卒・${view.age}歳・${view.pro ? 'プロ' : JOB[view.role] ?? 'サッカー継続'}・` : ''}${primaryPosition(alumnus)}</small></figcaption></figure>
      <div class="big-body">
        <header><span class="big-kicker">卒業生の来訪</span><h2>${result ? '弟子入りの成果' : '誰に教えてもらう？'}</h2>
          ${view ? html`<small class="visit-days">あと${view.days}日</small><button class="big-later" disabled=${busy} onClick=${onLater}>あとで</button>` : null}</header>
        ${view ? html`<${GuideMessage}><p>卒業生が教えに来てくれました。期限までに、教わる部員を選んでくださいね。</p><//><p class="big-omen">「${view.keys.map(abilityName).join('と')}なら教えられるぞ」</p>
          <div class="big-choices">${view.pupils.map((x, i) => html`<button key=${x.player.id} style=${{ '--i': Math.min(i, 6) }} disabled=${busy} onClick=${() => onChoose(x.player.id)}>
            <span class="visit-line"><b>${full(x.player)}</b><small>${x.player.grade}年・${x.pos}</small>
              <span class="visit-abs" title=${`高校レベル評価 ${x.rank}（${rankName(x.rank)}）`}><small>総合</small> <b class=${abilityValueClass(x.score / 10)}>${num(x.score)}</b> <em>${x.rank}</em></span></span>
            <span class="visit-line"><small class="visit-rel"><i title="部内相対評価">${starsLabel(x.stars)}</i> 部内${x.teamRank}/${view.teamCount}位・${x.pos} ${x.posRank}/${x.posCount}位</small></span>
            <span class="visit-line visit-ab">${x.now.map(([k, v]) => html`<small key=${k}>${abilityName(k)} <b class=${abilityValueClass(v / 10)}>${num(v)}</b></small>`)}</span></button>`)}</div>
          ${error ? html`<p class="talk-error" role="alert">${error}</p>` : null}`
        : html`${result.great ? html`<p class="big-stamp">大きく伸びた！</p>` : null}
          <p class="big-text">${full(result.player)}は、${full(result.alumnus)}の指導${result.great ? 'で何かをつかんだ。' : 'を受けた。'}</p>
          <ul class="big-gains">${result.gains.map(([k, n], i) => html`<li key=${k} style=${{ '--i': i }}>${abilityName(k)} ${num(result.player.play.ab[k] - n)}→<b>${num(result.player.play.ab[k])}</b></li>`)}</ul>
          <div class="big-foot"><small></small><button class="big-later" autofocus disabled=${busy} onClick=${onClose}>閉じる</button></div>`}
      </div>
    </div>
  </dialog>`;
}

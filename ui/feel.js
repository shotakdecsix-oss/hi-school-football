// 高校モードの手応えの表示（B72）。見せ方はサクセス（ui/successFeel.js）にそろえる。値は sim/trainingFeel.js。
import { html } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { PlayerLabel } from './playerLabel.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { starsLabel } from '../sim/playerPresentation.js';
import { weekSteps } from '../sim/trainingFeel.js';
import { remain } from './successFeel.js';

const labels = () => Object.values(ABILITY_LABELS);
const SHOWN = 6;

export function DayFeel({ state, rows }) {
  return html`<ul class="hs-day-feel">${rows.map((r) => {
    const p = state.persons[r.id], name = labels()[r.k], now = Math.floor(r.value / 10);
    return html`<li key=${r.id} class=${r.step ? 'up' : ''}><${Portrait} player=${p} size=${34}/>
      <div><b><${PlayerLabel} player=${p} grade=${true}/></b>
        <span>${name} <strong class=${abilityValueClass(now)}>${now}</strong></span>
        <i class="sx-fbar" role="meter" aria-label=${`${name}の次の数値まで`} aria-valuenow=${Math.floor(r.to * 100)} aria-valuemin="0" aria-valuemax="100">
          <b style=${{ width: `${r.from * 100}%` }}></b><em style=${{ left: `${r.from * 100}%`, width: `${Math.max(0, r.to - r.from) * 100}%` }}></em></i>
        <small>${r.step ? '能力アップ！' : r.reached ? '週明けに能力アップ' : `次の数値まで あと${remain(r.to)}%`}</small></div></li>`;
  })}</ul>`;
}

const Step = ({ state, row, snapshot }) => {
  const p = state.persons[row.id];
  return html`<li><${Portrait} player=${p} size=${40}/><div><b><${PlayerLabel} player=${p} grade=${true} snapshot=${snapshot}/></b>
    ${row.rank ? html`<strong>高校ランク ${row.rank[0]} → ${row.rank[1]}</strong>` : null}
    ${row.stars ? html`<strong>${starsLabel(row.stars[0])} → ${starsLabel(row.stars[1])}</strong>` : null}
    ${row.steps.map(([k, a, b]) => html`<span key=${k}>${labels()[k]} ${a} → <em class=${abilityValueClass(b)}>${b}</em></span>`)}</div></li>`;
};
export function WeekSteps({ state, report }) {
  const { changes, ratings, playerSnapshots } = report.params;
  const rows = weekSteps(changes, ratings).filter((r) => state.persons[r.id]);
  if (!rows.length) return null;
  const list = (part) => html`<ul class="hs-steps">${part.map((r) => html`<${Step} key=${r.id} state=${state} row=${r} snapshot=${playerSnapshots?.[r.id]}/>`)}</ul>`;
  return html`<section class="hs-step-block"><h3>能力アップ！ <small>${rows.length}人</small></h3>
    ${list(rows.slice(0, SHOWN))}
    ${rows.length > SHOWN ? html`<details><summary>ほか${rows.length - SHOWN}人の能力アップ</summary>${list(rows.slice(SHOWN))}</details>` : null}</section>`;
}

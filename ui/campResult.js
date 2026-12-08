// 合宿の結果の表示（B105）。値は sim/campReport.js。
import { html } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { PlayerLabel } from './playerLabel.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { starsLabel } from '../sim/playerPresentation.js';
import { campName } from '../sim/clubActivities.js';
import { campResult } from '../sim/campReport.js';

const value = (n) => (n / 10).toFixed(1);

export function CampRows({ row }) {
  const labels = Object.values(ABILITY_LABELS);
  return html`${row.rank ? html`<p class="camp-rating">高校ランク ${row.rank[0]} → ${row.rank[1]}</p>` : null}
    ${row.stars ? html`<p class="camp-rating">${starsLabel(row.stars[0])} → ${starsLabel(row.stars[1])}</p>` : null}
    ${row.rows.length ? html`<ul class="camp-rows">${row.rows.map(([k, a, b]) => html`<li key=${k}>${labels[k]} ${value(a)} → <b class=${abilityValueClass(b / 10)}>${value(b)}</b></li>`)}</ul>`
    : html`<p>大きな成長の手応えがあります。</p>`}`;
}
export function CampSummary({ state, report }) {
  const list = campResult(state, report), { attended } = report.params;
  const up = list.filter((r) => r.rank || r.stars).length;
  return html`<h3>${campName(report.day)}を終えました</h3>
    <p><b>全日参加 ${attended}人 ／ 飛躍 ${list.length}人</b>${up ? `（うち${up}人は評価も上がりました）` : ''}。参加した部員は、3日間の練習でもいつもより大きく伸びています。</p>
    ${list.length ? html`<ul class="breakthrough-players">${list.map((row) => html`<li key=${row.id}><${Portrait} player=${state.persons[row.id]} size=${44}/>
      <div><b><${PlayerLabel} player=${state.persons[row.id]} grade=${true}/></b><${CampRows} row=${row}/></div></li>`)}</ul>` : null}`;
}

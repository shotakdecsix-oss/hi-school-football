// Jリーグモードの記録画面（P5）: 季ごとの年表・歴代最多・卒業生の得点。絵と数字を優先し、説明は「？」。
import { html } from './vendor/preact-htm.js';
import { divisionOf } from '../sim/pro/consts.js';
import { clubRecords, seasonGrads } from '../sim/pro/records.js';
import { ownRank } from '../sim/pro/state.js';
import { Help, Dot } from './proParts.js';
import { LineIcon } from './lineIcon.js';

const J = (level) => `J${divisionOf(level)}`;
const Cell = ({ label, value, note }) => html`<div class="pro-rec"><small>${label}</small><b>${value}</b>${note ? html`<small>${note}</small>` : null}</div>`;

export function Records({ state }) {
  const hist = state.history ?? [], rec = clubRecords(hist), now = seasonGrads(state.players);
  const grads = rec.gradGoals + now.g;
  const gradCell = html`<div class="pro-rec" role="img" aria-label=${`卒業生の得点 ${grads}`}><small>卒業生の得点</small><b>${grads}</b><small>${now.n}人在籍</small></div>`;
  const won = (h) => [h.rank === 1 ? `${J(h.level)}優勝` : null, ...(h.cups ?? []).filter((c) => c.status === '優勝').map((c) => c.name)].filter(Boolean).join('・');
  return html`<div class="sx-body pro-home pro-records">
    <div class="pro-strip"><h3><${LineIcon} name="cups"/> 歴代 <small>${rec.seasons}季</small></h3><${Help}>終わった季の記録です（今季は季末に入ります）。順位は部が上なほど上。卒業生＝高校のセーブから来た選手。カップ戦の得点はリーグの成績に数えません。<//></div>
    <div class="pro-recgrid">${rec.seasons ? html`
      <${Cell} label="最高順位" value=${`${J(rec.rank.level)} ${rec.rank.rank}位`} note=${`${rec.rank.season}季目`}/>
      <${Cell} label="優勝" value=${`${rec.titles}＋${rec.cupTitles}`} note="リーグ＋カップ"/>
      <${Cell} label="昇格" value=${rec.promoted}/>
      <${Cell} label="最多勝ち点" value=${rec.points.value} note=${`${rec.points.season}季目`}/>
      <${Cell} label="最多チーム得点" value=${rec.goals.value} note=${`${rec.goals.season}季目`}/>
      <${Cell} label="個人最多得点" value=${rec.scorer ? rec.scorer.value : '-'} note=${rec.scorer ? `${rec.scorer.name}` : null}/>
      ${gradCell}` : html`<p class="pro-empty"><${LineIcon} name="cups"/> まだ記録がありません</p>${gradCell}`}</div>
    <section class="card pro-scroll"><h3>年表</h3><table class="pro-table pro-years"><thead><tr><th>季</th><th>部</th><th>順位</th><th>昇降格</th><th>優勝</th><th>卒業生得点</th></tr></thead><tbody>
      <tr class="own-row"><td>${state.season}</td><td>${J(state.club.level)}</td><td>${state.round ? `${ownRank(state)}位` : '開幕前'}</td><td><small>今季</small></td><td></td><td></td></tr>
      ${[...hist].reverse().slice(0, 6).map((h) => html`<tr key=${h.season}><td>${h.season}</td><td>${J(h.level)}</td><td><b>${h.rank}位</b></td>
        <td>${h.to > h.level ? html`<span class="pro-mark m1">⬆ 昇格</span>` : h.to < h.level ? html`<span class="pro-mark m-1">⬇ 降格</span>` : '残留'}</td>
        <td>${won(h) ? html`🏆 ${won(h)}` : '—'}</td><td>${h.grads?.g ? h.grads.g : '—'}</td></tr>`)}</tbody></table></section></div>`;
}

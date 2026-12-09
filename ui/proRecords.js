// Jリーグモードの記録画面（P5）: 季ごとの年表・歴代最多・卒業生の得点。絵と数字を優先し、説明は「？」。
import { html } from './vendor/preact-htm.js';
import { divisionOf } from '../sim/pro/consts.js';
import { clubRecords, seasonGrads } from '../sim/pro/records.js';
import { ownRank } from '../sim/pro/state.js';
import { Help, Dot } from './proParts.js';
import { LineIcon } from './lineIcon.js';

const J = (level) => `J${divisionOf(level)}`;
const Cell = ({ icon, label, value, note }) => html`<div class="pro-rec"><span aria-hidden="true">${icon}</span><b>${value}</b><small>${label}${note ? html`<br/>${note}` : null}</small></div>`;

export function Records({ state }) {
  const hist = state.history ?? [], rec = clubRecords(hist), now = seasonGrads(state.players);
  const grads = rec.gradGoals + now.g;
  return html`<div class="sx-body sx-two"><section class="card pro-records">
      <h3><${LineIcon} name="cups"/> 歴代 <small>${rec.seasons}季</small><${Help}>終わった季の記録です（今季は季末に入ります）。順位は部が上なほど上。🎓＝高校のセーブから来た卒業生。カップ戦の得点はリーグの成績に数えません。<//></h3>
      ${rec.seasons ? html`<div class="pro-recgrid">
        <${Cell} icon="🥇" label="最高" value=${`${J(rec.rank.level)} ${rec.rank.rank}位`} note=${`${rec.rank.season}季目`}/>
        <${Cell} icon="🏆" label="優勝" value=${`${rec.titles}＋${rec.cupTitles}`} note="リーグ＋カップ"/>
        <${Cell} icon="⬆" label="昇格" value=${rec.promoted}/>
        <${Cell} icon="📈" label="勝ち点" value=${rec.points.value} note=${`${rec.points.season}季目`}/>
        <${Cell} icon="⚽" label="チーム得点" value=${rec.goals.value} note=${`${rec.goals.season}季目`}/>
        <${Cell} icon="👟" label="個人得点" value=${rec.scorer ? rec.scorer.value : '-'} note=${rec.scorer ? `${rec.scorer.name}` : null}/>
      </div>` : html`<p class="pro-empty"><${LineIcon} name="cups"/> まだ記録がありません</p>`}
      <p class="pro-gradline" role="img" aria-label=${`卒業生の得点 ${grads}`}>🎓 ⚽ <b>${grads}</b><small> 卒業生の得点（${now.n}人在籍）</small></p></section>
    <section class="card"><h3>年表</h3><ol class="pro-years" reversed>
      <li class="now"><b>${state.season}</b> ${J(state.club.level)} ${state.round ? html`<b>${ownRank(state)}位</b>` : html`<small>開幕前</small>`} <small>今季</small></li>
      ${[...hist].reverse().slice(0, 6).map((h) => html`<li key=${h.season}><b>${h.season}</b> ${J(h.level)} <b>${h.rank}位</b>
        ${h.to > h.level ? html`<span class="pro-mark m1">⬆</span>` : h.to < h.level ? html`<span class="pro-mark m-1">⬇</span>` : null}
        ${h.rank === 1 ? '🥇' : ''}${(h.cups ?? []).some((c) => c.status === '優勝') ? '🏆' : ''}${h.grads?.g ? html` <small>🎓${h.grads.g}</small>` : null}</li>`)}</ol></section></div>`;
}

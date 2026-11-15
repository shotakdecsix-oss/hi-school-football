import { html, useState } from './vendor/preact-htm.js';
import { dateLabel } from '../sim/clock.js';
import { seasonCompetitions, isOwnMatch, opponentId } from '../sim/competitions.js';

export function SchedulePanel({ state, busy, onPrepare, onReplay }) {
  const comps = seasonCompetitions(state);
  const [selected, setSelected] = useState(comps[0]?.id || ''), [mode, setMode] = useState('自校の日程');
  const comp = state.comps[selected];
  const own = Object.values(state.matches).filter(m => isOwnMatch(state, m) && comps.some(c=>c.id===m.comp))
    .sort((a,b) => a.day-b.day || a.id.localeCompare(b.id));
  const result = m => m.res ? `${m.res.h} - ${m.res.a}${m.res.pk ? `（PK ${m.res.pk.join('-')}）` : ''}` : '未消化';
  const name = id => state.schools[id]?.name || '未定';
  const action = m => html`<button disabled=${busy || (m.res ? !m.own : m.day > state.clock.day)} onClick=${() => m.res ? onReplay(m) : onPrepare(m)}>${m.res ? m.own ? '結果・再生' : '結果のみ' : '対戦準備'}</button>`;
  if (!comps.length) return html`<p>このセーブは練習試合版です。既存の日付・部員・履歴は保持しています。</p><p>年間日程の動作確認は「新しく始める」から行ってください。</p>`;
  return html`<section class="schedule-panel"><p class="notice">${comps[0].plan.profileLabel || '大会の動作確認版'} · 日程・方式・規定は仮</p>
    <div class="match-tabs">${['自校の日程','大会表'].map(t => html`<button aria-pressed=${mode === t} onClick=${() => setMode(t)}>${t}</button>`)}</div>
    ${mode === '自校の日程' ? html`${own.map(m => html`<section class=${`fixture-row ${m.day <= state.clock.day && !m.res ? 'due' : ''}`}>
      <div><strong>${state.comps[m.comp].name} · ${m.round}回戦／節</strong><p>${dateLabel(m.day)} · ${m.home === state.ownSchool ? 'H' : 'A'} ${name(opponentId(state,m))}</p><p>${m.res ? `${name(m.home)} ${result(m)} ${name(m.away)}` : m.day <= state.clock.day ? '対戦できます' : '予定'}</p></div>${action(m)}</section>`)}` : html`
      <label>大会<select aria-label="大会" value=${selected} onChange=${e => setSelected(e.currentTarget.value)}>${comps.map(c => html`<option value=${c.id}>${c.name}</option>`)}</select></label>
      ${comp ? html`<p>${comp.teams.length}校 · ${comp.kind === 'league' ? 'リーグ' : 'トーナメント'} · ${comp.status === 'complete' ? '終了' : '進行中'}</p><p class="muted">${comp.plan.note}</p>
        ${comp.kind === 'league' ? html`<div class="standings-scroll"><table class="standings"><caption>勝点 → 得失点差 → 得点 → 固定順（試験用）</caption><thead><tr>${['順位','学校','試','勝','分','敗','得','失','点'].map(v => html`<th>${v}</th>`)}</tr></thead><tbody>${comp.table.map((row,i) => html`<tr class=${row[0] === state.ownSchool ? 'own-row' : ''}><td>${i+1}</td><th>${name(row[0])}</th>${row.slice(1).map(n => html`<td>${n}</td>`)}</tr>`)}</tbody></table></div>` : html`
          ${comp.champion ? html`<p class="notice">優勝：${name(comp.champion)}</p>` : null}
          ${comp.plan.days.map((day,r) => html`<section class="cup-round"><h3>${r+1}回戦 · ${dateLabel(day)}</h3>
            ${comp.bracket[r] ? comp.bracket[r].map(node => node.bye ? html`<p>${name(node.bye)}：不戦勝</p>` : (() => {
              const m = state.matches[node.match];
              return html`<div class="cup-match"><span>${name(m.home)} <strong>${result(m)}</strong> ${name(m.away)}</span>${isOwnMatch(state,m) ? action(m) : null}</div>`;
            })()) : html`<p class="muted">前の回戦の終了後に対戦が決まります。</p>`}
          </section>`)}`}
        <p class="muted">開催時期の参考：<a href=${comp.plan.source} target="_blank" rel="noreferrer">2026年度の大会資料</a>。翌年度以降も同じ月日を使う試験日程です。曜日・休日の調整は未実施。この年度の公式要項・組合せではありません。</p>` : null}`}
  </section>`;
}

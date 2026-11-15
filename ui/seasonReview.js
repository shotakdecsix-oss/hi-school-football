import {html} from './vendor/preact-htm.js';
import {dateLabel} from '../sim/clock.js';
import {MENUS} from '../sim/training.js';
import {seasonReview} from '../sim/seasonReview.js';
import {ABILITY_LABELS} from './players.js';
import {AB} from '../engine/abil.js';
export const playTimeLabel=seconds=>`${Math.floor(seconds/3600)}時間${Math.floor(seconds%3600/60)}分`;
function Summary({summary}) {
  const t=summary.tally;
  return html`<p>${dateLabel(summary.from)} 〜 ${dateLabel(Math.max(summary.from,summary.to-1))}</p>
    <p><strong>${t.played}試合 · ${t.win}勝 ${t.draw}分 ${t.loss}敗</strong> ／ ${t.gf}得点 ${t.ga}失点</p>
    <p class="muted">PK戦は引き分けに含む（PK勝ち ${t.pkWin}・負け ${t.pkLoss}）。練習試合を含む。</p>`;
}
export function ReportScreen({state,report,busy,onAcknowledge}) {
  const weekly=report.kind==='growth', summary=weekly?report.params.summary:report.params;
  const changes=weekly?report.params.changes:summary.changes;
  return html`<section class="period-report" role="region" aria-label="定期報告">
    <header><span class="eyebrow">COACH REPORT</span><h2>${weekly?'週次報告':'月次報告'}</h2><p>${dateLabel(report.day)} ／ 確認するまで進行は止まります</p></header>
    <div class="report-body">${summary?html`<${Summary} summary=${summary}/>`:null}
      <h3>成長</h3><p>${new Set(changes.map(c=>c[0])).size}人・${changes.length}項目が成長しました。</p>
      ${changes.slice(0,12).map(c=>html`<p>${state.persons[c[0]].name.join(' ')}：${ABILITY_LABELS[Object.keys(AB)[c[1]]]} ${(c[2]/10).toFixed(1)} → ${(c[3]/10).toFixed(1)}</p>`)}
      <p class="muted">能力名と全件は「練習」の成長報告で確認できます。</p>
      <h3>練習</h3><p>${Object.entries(weekly?report.params.menus:summary.menus).map(([key,n])=>`${MENUS[key]?.name||'試合'} ${n}日`).join(' ／ ')||'記録なし'}</p>
      ${!weekly?html`<p class="muted">月次の練習・成長は、この月に届いた週報の集計です（月をまたぐ週を含みます）。</p>`:null}
    </div><footer><button class="primary" disabled=${busy} onClick=${()=>onAcknowledge(report.id)}>確認して続ける</button></footer>
  </section>`;
}
export function SeasonReviewScreen({state,onClose,onExport}) {
  const review=seasonReview(state);
  return html`<section class="period-report" aria-label="年度末の振り返り"><header><h2>2026年度の振り返り</h2>
    <p>3月31日で今季は終了です。卒業・入学・翌年度は段階4で追加します。</p></header><div class="report-body">
    <${Summary} summary=${review.summary}/><p>プレイ時間：${playTimeLabel(state.meta.playSec)}</p>
    <p class="muted">この版から計測。画面を開いている時間（タイトル・非表示中を除く）。</p>
    <h3>大会成績</h3>${review.competitions.map(c=>html`<p>${c.name}：${c.rank?`${c.rank}位`:c.champion?'優勝':`${c.played}試合を消化`} ${c.status==='complete'?'':'（大会未完了）'}</p>`)}
    <h3>成長の振り返り</h3>${review.growth.slice(0,5).map(p=>html`<p>${state.persons[p.id].name.join(' ')}：能力合計 +${p.gain.toFixed(1)}</p>`)}
    <p class="muted">成長計測開始時からの能力合計の差。32校・仮規定の試験版です。現実規模の整備は今後行います。</p>
    <p>セーブを書き出して一年を残せます。</p>
    </div><footer class="actions"><button onClick=${onClose}>ホームに戻る</button><button class="primary" onClick=${onExport}>セーブを書き出す</button></footer></section>`;
}

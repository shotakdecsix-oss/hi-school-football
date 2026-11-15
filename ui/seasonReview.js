import {html} from './vendor/preact-htm.js';
import {dateLabel} from '../sim/clock.js';
import {MENUS} from '../sim/training.js';
import {seasonReview} from '../sim/seasonReview.js';
import {ABILITY_LABELS} from './players.js';
import {AB} from '../engine/abil.js';
import {transitionReason} from '../sim/seasonTransition.js';
export const playTimeLabel=seconds=>`${Math.floor(seconds/3600)}時間${Math.floor(seconds%3600/60)}分`;
function Summary({summary}) {
  const t=summary.tally;
  return html`<p>${dateLabel(summary.from)} 〜 ${dateLabel(Math.max(summary.from,summary.to-1))}</p>
    <p><strong>${t.played}試合 · ${t.win}勝 ${t.draw}分 ${t.loss}敗</strong> ／ ${t.gf}得点 ${t.ga}失点</p>
    <p class="muted">PK戦は引き分けに含む（PK勝ち ${t.pkWin}・負け ${t.pkLoss}）。練習試合を含む。</p>`;
}
export function ReportScreen({state,report,busy,onAcknowledge}) {
  if(report.kind==='recruiting')return html`<section class="period-report" aria-label="視察・勧誘の開始"><header><h2>視察・勧誘ができる時期になりました</h2><p>${dateLabel(report.day)}</p></header><div class="report-body"><p>ホームや「部」から「視察・勧誘へ」を開けます。今日の行動を使って候補を視察し、入部の声をかけられます。</p><p>公立の推薦枠はありません。声かけは確約ではなく、本人が進学先を選びます。</p><p class="muted">途中セーブから始めた場合も、候補はこの日から確認できます。過去に視察した扱いにはしません。</p></div><footer><button class="primary" disabled=${busy} onClick=${()=>onAcknowledge(report.id)}>確認して続ける</button></footer></section>`;
  if(['retirement','generation'].includes(report.kind)){
    const retiring=report.kind==='retirement', p=report.params;
    return html`<section class="period-report" aria-label="世代交代の報告"><header><h2>${retiring?'3年生の引退':'卒業・新入生の入部'}</h2><p>${dateLabel(report.day)}</p></header>
      <div class="report-body">${retiring?html`<p>選手権を終え、3年生${p.players.length}人が引退しました。試合への出場と練習による成長を終えます。卒業までは選手一覧に残ります。</p>
        <p>${p.players.map(id=>state.persons[id].name.join(' ')).join(' ／ ')}</p><p>先発・控えは出場可能な部員から組み直しました。試合前に確認してください。</p>`:html`
        <h3>3月31日卒業：${p.graduates.length}人</h3><p>${p.graduates.map(id=>state.persons[id].name.join(' ')).join(' ／ ')}</p>
        <h3>4月1日入部：${p.entrants.length}人</h3><p>${p.entrants.map(id=>state.persons[id].name.join(' ')).join(' ／ ')}</p><p>声かけからの入部：${p.recruited?.length||0}人 ／ 残りは一般入部</p>
        <p>在校生は進級しました。先発・控えは引き継ぎ、卒業生が含まれる場合は組み直しています。新入生も選べます。練習予定と戦術は引き継いでいます。</p><p>卒業生と過去の戦績、声かけの結果は「部」、過去試合の再生は「試合履歴」で見られます。</p><p class="muted">入部は当面、声かけと一般入部を合わせて12人固定。人数の変動・個人の早期引退は今後追加します。</p>`}
      </div><footer><button class="primary" disabled=${busy} onClick=${()=>onAcknowledge(report.id)}>確認して続ける</button></footer></section>`;
  }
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
export function SeasonReviewScreen({state,onClose,onExport,onNext,busy,record=null}) {
  const review=record||seasonReview(state),reason=onNext?transitionReason(state):'';
  return html`<section class="period-report" aria-label="年度末の振り返り"><header><h2>${review.year}年度の振り返り</h2>
    <p>${record?'保存した年度の記録です。':'3月31日で今季は終了です。確認後に卒業・入部して翌年度へ進めます。'}</p></header><div class="report-body">
    <${Summary} summary=${review.summary}/><p>${record?'当時までの':'ここまでの'}累計プレイ時間：${playTimeLabel(record?record.playSec:state.meta.playSec)}</p>
    <p class="muted">この版から計測。画面を開いている時間（タイトル・非表示中を除く）。</p>
    <h3>大会成績</h3>${review.competitions.map(c=>html`<p>${c.name}：${c.rank?`${c.rank}位`:c.champion?'優勝':`${c.played}試合を消化`} ${c.status==='complete'?'':'（大会未完了）'}</p>`)}
    <h3>成長の振り返り</h3>${review.growth.slice(0,5).map(p=>html`<p>${state.persons[p.id].name.join(' ')}：能力合計 +${p.gain.toFixed(1)}</p>`)}
    ${record?html`<h3>当時の部員</h3>${state.archive.seasons.find(s=>s.year===record.year)?.squad.map(([id,no,pos,grade])=>html`<p>${no} ${state.persons[id].name.join(' ')} · ${grade}年 · ${pos}</p>`)}`:null}
    <p class="muted">成長計測開始時からの能力合計の差。32校・仮規定の試験版です。現実規模の整備は今後行います。</p>
    <p>セーブを書き出して一年を残せます。</p>
    ${reason?html`<p class="notice">${reason}</p>`:null}
    </div><footer class="actions"><button onClick=${onClose}>${record?'年度一覧に戻る':'ホームに戻る'}</button><button disabled=${busy} onClick=${onExport}>セーブを書き出す</button>${onNext?html`<button class="primary" disabled=${busy||!!reason} onClick=${onNext}>卒業・入部して翌年度へ</button>`:null}</footer></section>`;
}

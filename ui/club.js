import {html,useState} from './vendor/preact-htm.js';
import {SeasonReviewScreen} from './seasonReview.js';
export function ClubScreen({state,onExport,busy,onRecruit}) {
  const [selected,setSelected]=useState(null);
  const record=state.archive.records[`season:${selected}`];
  if(record)return html`<${SeasonReviewScreen} state=${state} record=${record} onClose=${()=>setSelected(null)} onExport=${onExport} busy=${busy}/>`;
  const graduates=Object.values(state.persons).filter(p=>p.status==='graduate');
  return html`<section class="period-report" aria-label="部の記録"><header><h2>部の記録</h2><button onClick=${onRecruit}>視察・勧誘へ</button></header><div class="report-body"><h3>年度の戦績</h3>
    ${state.archive.seasons.length?state.archive.seasons.slice().reverse().map(s=>html`<p><button onClick=${()=>setSelected(s.year)}>${s.year}年度の振り返り</button> 当時の部員 ${s.squad.length}人</p>`):html`<p>翌年度へ進むと、ここに今季の記録が残ります。</p>`}
    <h3>声かけの結果</h3>${Object.entries(state.archive.records).filter(([key])=>key.startsWith('recruit:')).map(([,r])=>html`<p>${r.year}年度：声かけ${r.invited.length}人、入部${r.joined.length}人、他の進路${r.declined.length}人</p>`)}
    <h3>卒業生 ${graduates.length}人</h3>${graduates.map(p=>html`<p>${p.name.join(' ')} · ${p.life.log.findLast(e=>e[1]==='graduation')?.[0]}年度卒業 · 高校最後の年度 ${p.play.season.apps}試合 ${p.play.season.g}得点</p>`)}
    <p class="muted">進路・近況は今後追加します。過去の試合は「試合履歴」から再生できます。</p></div></section>`;
}

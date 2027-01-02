import { CupBracket } from './cupBracket.js';
import { ScheduleList } from './scheduleList.js';
// Jリーグモードのカップ画面（P4）: ルヴァン杯・天皇杯。自クラブの道のりだけを1行ずつ（絵・色・短い語。説明は「？」）。
import { html } from './vendor/preact-htm.js';
import { cupBracket, cupResults } from '../sim/pro/cup.js';
import { ownIndex } from '../sim/pro/state.js';
import { Help, Dot } from './proParts.js';
import { LineIcon } from './lineIcon.js';

export function Cups({ state }) {
  const own = ownIndex(state), clubs = state.league.clubs, results = cupResults(state);
  const row = (stage, t, next) => {
    const mine = t.home === own ? 0 : 1, opp = clubs[mine ? t.home : t.away].name, won = t.winner === own;
    const score = t.score ? `${t.score[mine]}-${t.score[1 - mine]}${t.pk ? ` (PK ${t.pk[mine]}-${t.pk[1 - mine]})` : ''}` : null;
    const pending = !t.forfeit && !score;
    return {key:stage, class:pending ? 'next' : '', content:html`<b>${pending ? '次：' : ''}${stage}</b> <span class="pro-cupopp"><${Dot} name=${opp}/>${opp}</span> ${t.forfeit ? html`<span class="pro-mark m-1">不戦</span>` :
      score ? html`<span class=${`pro-mark m${won ? 1 : -1}`}>${won ? '○' : '●'} ${score}</span>` : html`<small>第${next.week + 1}節の週 <span class="pro-chip">${next.isHome ? '🏠 ホーム' : '✈ アウェー'}</span></small>`}`};
  };
  return html`<div class="sx-body sx-two">${results.map((r) => {
    const b = cupBracket(state, r.id), final = b.stages.at(-1), champ = !b.next && final.name === '決勝' ? final.ties[0].winner : null;
    return html`<section class="card pro-cup"><h3><${LineIcon} name="cups"/> ${r.name} <span class=${`pro-mark m${r.status === '優勝' ? 1 : r.status === '勝ち残り' ? 0 : -1}`}>${r.status === '優勝' ? '🏆優勝' : r.status}</span>
        <${Help}>所属部の20クラブから16クラブの1発勝負。リーグ戦と同じ週に、リーグ戦の前に行います。勝つほど賞金（部の収入の基準の0.5%→1%→2%→5%）。${r.id === 'levain' ? '90分で同点ならPK。' : '90分で同点なら延長のあとPK。'}<//></h3>
      <${CupBracket} own=${own} ownLabel="自クラブ" rounds=${b.stages.map(stage=>({label:stage.name,nodes:stage.ties.map(t=>({winner:t.winner,sides:[t.home,t.away].map((id,i)=>({id,name:clubs[id].name,score:t.forfeit?'不戦':t.score?`${t.score[i]}${t.pk?` (PK${t.pk[i]})`:''}`:''}))}))}))}/>
      <${ScheduleList} containerTag="ul" rowTag="li" class="pro-cuprows" rows=${b.stages.flatMap((s) => { const t = s.ties.find((x) => x.own); return t ? [row(s.name, t, b.next)] : []; })}/>
      ${champ !== null && r.status !== '優勝' ? html`<p><small>🏆 <${Dot} name=${clubs[champ].name}/>${clubs[champ].name}</small></p>` : null}</section>`;
  })}</div>`;
}

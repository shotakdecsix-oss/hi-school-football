// 試合後レポートとシーズン総括。
import { html } from './vendor/preact-htm.js';
import { SCENES } from '../sim/success/scenes.js';
import { seasonSummary } from '../sim/success/summary.js';
import { AB } from '../engine/abil.js';
import { CUPS, CUP_STAGES, NT_TEAMS } from '../sim/success/consts.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { Meter, Table } from './successWeek.js';
import { Feel, Reveal, traitCards, levelCards, LevelUps, heroKit } from './successFeel.js';
import { SuccessHeading, SuccessIcon } from './successIcons.js';
import { STATUS_NAMES, REQUEST_TEXT, PART_NAMES, ability, signed, traitName } from './successText.js';
import { HeadMain } from './bars.js';

const abilityName = (k) => ABILITY_LABELS[Object.keys(AB).find((key) => AB[key] === k)];
const Request = ({ title, r }) => (r ? html`<p class=${r.met ? 'sx-met' : 'sx-miss'}><span class="eyebrow">${title}</span><strong>${r.met ? '達成' : '未達'}：${SCENES[r.id].name}</strong><small>${REQUEST_TEXT[r.id]}</small></p>` : null);
// サブ組の試合（本戦の出場が30分未満の週）。評価の変化は下の「監督の評価」の前後に含まれる
function SubReport({ sub }) {
  const h = sub.hero, s = h.stats ?? {}, r = sub.report, result = sub.score[0] > sub.score[1] ? '勝ち' : sub.score[0] < sub.score[1] ? '負け' : '引き分け', gain = r.eval.after - r.eval.before;
  return html`<div class="sx-sub"><span class="eyebrow">サブ組の試合</span><h3>${result} ${sub.score[0]} - ${sub.score[1]} vs ${sub.opponent}サブ組</h3>
    <p>出場 ${Math.round(h.min)}分${r.rating !== null ? html` ・ 採点 <strong>${r.rating.toFixed(1)}</strong>` : ''} ・ 得点 ${s.goals ?? 0} ・ アシスト ${s.ast ?? 0} ・ 奪取 ${(s.tklW ?? 0) + (s.int ?? 0)}</p>
    <${Request} title="今節の要求（サブ組）" r=${r.request}/>
    ${r.focus ? html`<p class=${r.fruits.length ? 'sx-met' : ''}><strong>練習の成果 ${r.fruits.length}回</strong>（${SCENES[r.focus].name}）</p>` : null}
    <p>監督の評価 ${r.eval.before} → ${r.eval.after}${gain ? ` （${signed(gain)}）` : '（変化なし）'}</p></div>`;
}
// カップ戦（週の3日目）。評価の変化は右の「監督の評価」の前後に含まれる
function CupReport({ cup }) {
  const h = cup.hero, s = h.stats ?? {}, r = cup.report, last = cup.stage === CUP_STAGES.length - 1;
  return html`<div class="sx-sub"><span class="eyebrow">${CUPS[cup.cup].name} ${CUP_STAGES[cup.stage]}</span>
    <h3>${cup.won ? '勝ち' : '負け'} ${cup.score[0]} - ${cup.score[1]}${cup.pk ? `（PK ${cup.pk[0]} - ${cup.pk[1]}）` : ''} vs ${cup.opponent}</h3>
    <p>${cup.won ? (last ? '優勝です！' : `${CUP_STAGES[cup.stage + 1]}へ`) : `敗退（${CUPS[cup.cup].name}は終わり）`}</p>
    <p>${STATUS_NAMES[h.status]}${h.min > 0 ? ` ・ 出場 ${Math.round(h.min)}分` : ' ・ 出場なし'}${r ? html` ・ 採点 <strong>${r.rating.toFixed(1)}</strong> ・ 得点 ${s.goals ?? 0} ・ アシスト ${s.ast ?? 0}` : ''}</p>
    ${r ? html`<p>監督の評価 ${r.eval.before} → ${r.eval.after}${r.eval.after !== r.eval.before ? ` （${signed(r.eval.after - r.eval.before)}）` : '（変化なし）'}</p>` : null}</div>`;
}
// 日本代表の親善試合（窓の週。簡易の結果）。評価の変化は右の「監督の評価」に含まれる
function NtReport({ nt }) {
  if (nt.out) return html`<div class="sx-sub"><span class="eyebrow">${NT_TEAMS[nt.team].name}</span><p>怪我のため、招集を辞退しました。</p></div>`;
  return html`<div class="sx-sub"><span class="eyebrow">${NT_TEAMS[nt.team].name}${nt.first ? '（初招集・追加招集）' : ''}</span>
    ${nt.games.map((g, i) => html`<p key=${i}>${g.score[0] > g.score[1] ? '勝ち' : g.score[0] < g.score[1] ? '負け' : '引き分け'} ${g.score[0]} - ${g.score[1]} vs ${g.opp} ・ ${g.min > 0 ? `出場 ${g.min}分 ・ 得点 ${g.goals} ・ 採点 ${g.rating.toFixed(1)}` : '出場なし'}</p>`)}
    <p class="muted">簡易の結果です（遊べる代表の試合は今後）。</p></div>`;
}
// 週を終えた直後（report.feel がある）はスキルの習得とレベルアップを先に発表する
export function Report({ state, report, onNext }) {
  const cards = report.feel ? [...traitCards(report.learned, state.hero.play.traits.length), ...levelCards(report.leveled)] : [];
  return html`<${Reveal} cards=${cards} hero=${state.hero} kit=${cards.length ? heroKit(state) : undefined}><${ReportBody} state=${state} report=${report} onNext=${onNext}/><//>`;
}
function ReportBody({ state, report, onNext }) {
  const { own, hero } = report, score = own.isHome ? own.score : [own.score[1], own.score[0]], s = hero.stats ?? {};
  const result = score[0] > score[1] ? '勝ち' : score[0] < score[1] ? '負け' : '引き分け';
  return html`<div class="sx-body sx-two sx-result"><section class="card">
      <${SuccessHeading} icon="report" label=${`第${report.round + 1}節 試合後レポート`}>${result} ${score[0]} - ${score[1]} vs ${report.opponent}<//>
      <p>${STATUS_NAMES[hero.status]}${hero.min > 0 ? ` ・ 出場 ${Math.round(hero.min)}分` : ' ・ 出場なし'}${report.simple ? ' ・ 結果のみ（簡易）' : ''}</p>
      ${report.rating !== null ? html`<p class="sx-rating">採点 <strong>${report.rating.toFixed(1)}</strong></p>
        <dl class="sx-stats">${[
          ['得点', s.goals ?? 0], ['アシスト', s.ast ?? 0], ['シュート', s.shots ?? 0], ['決定的なパス', s.key ?? 0],
          ['パス', `${s.pasOk ?? 0}/${s.pas ?? 0}`], ['奪取', (s.tklW ?? 0) + (s.int ?? 0)],
        ].map(([label, value]) => html`<div key=${label}><dt>${label}</dt><dd>${value}</dd></div>`)}</dl>` : null}
      ${report.chances ? html`<p class="sx-chances">${report.chances}</p>` : null}
      <div class="sx-request"><${Request} title="今節の要求" r=${report.request}/><${Request} title="シーズンの要求" r=${report.season}/></div>
      ${report.focus ? html`<p class=${report.fruits.length ? 'sx-met' : ''}><strong>練習の成果 ${report.fruits.length}回</strong>（${SCENES[report.focus].name}）</p>` : null}</section>
    <section class="card"><${SuccessHeading} icon="player">監督の評価<//><${Meter} label="評価" value=${report.eval.after} text=${`${report.eval.before} → ${report.eval.after}`}/>
      <ul class="sx-parts">${report.eval.parts ? Object.entries(report.eval.parts).filter(([, v]) => v).map(([k, v]) => html`<li>${PART_NAMES[k]} <b>${signed(v)}</b></li>`) :
        report.eval.after !== report.eval.before ? html`<li>${PART_NAMES.back} <b>${signed(report.eval.after - report.eval.before)}</b></li>` : html`<li>変化なし</li>`}</ul>
      <h3 class="sx-icon-title"><${SuccessIcon} name="trait"/>${report.feel ? '今週の手応え' : '成長'}</h3>
      ${report.feel ? html`<${Feel} feel=${report.feel}/>` : report.gains.length ? html`<ul class="sx-parts">${report.gains.map(([k, a, b]) => html`<li>${abilityName(k)} <span class=${abilityValueClass(a / 10)}>${ability(a)}</span> → <b class=${abilityValueClass(b / 10)}>${ability(b)}</b></li>`)}</ul>` : html`<p class="muted">0.1に届いた能力はありません（途中の貯まりは「選手」タブで見られます）。</p>`}
      ${report.learned.map((id) => html`<p class="sx-learned">スキル「${SCENES[id].name}」を習得！</p>`)}
      <${LevelUps} leveled=${report.leveled}/>
      ${report.nt ? html`<${NtReport} nt=${report.nt}/>` : null}
      ${report.cup ? html`<${CupReport} cup=${report.cup}/>` : null}
      ${report.sub ? html`<${SubReport} sub=${report.sub}/>` : null}
      <p>順位 ${report.rank}位</p>
      <div class="sx-next"><${HeadMain}><button class="primary" onClick=${onNext}>${state.phase === 'seasonEnd' ? 'シーズン総括へ →' : '次の週へ →'}</button></${HeadMain}></div></section></div>`;
}
export function Summary({ state, leveled = [], onYear }) {
  const s = seasonSummary(state), points = s.eval.rounds, req = s.request;
  const line = [[0, s.eval.start], ...points.map(([r, v]) => [r + 1, v])].map(([r, v]) => `${(r / 38 * 300).toFixed(1)},${(100 - v).toFixed(1)}`).join(' ');
  return html`<div class="sx-body sx-two sx-result"><section class="card"><${SuccessHeading} icon="cups" label="シーズン総括">${state.club.name} ${s.table.rank}位<//>
      <p>${s.table.win}勝 ${s.table.draw}分 ${s.table.loss}敗 ・ 勝点 ${s.table.points}</p>
      <p>出場 <strong>${s.apps}</strong>試合（${s.min}分）・ 得点 <strong>${s.goals}</strong> ・ アシスト <strong>${s.assists}</strong></p>
      <p>先発 ${s.status.start} ・ ベンチ ${s.status.bench} ・ メンバー外 ${s.status.out} ・ 欠場 ${s.status.injured}</p>
      ${s.cup.results.map((c) => html`<p>${c.name}：<strong>${c.played ? `${c.reached}まで（${c.status}）` : '出番なし'}</strong>${s.cup.apps ? '' : ''}</p>`)}
      ${s.cup.apps ? html`<p>カップ戦の出場 ${s.cup.apps}試合（${s.cup.min}分）・ 得点 ${s.cup.goals}</p>` : null}
      ${s.sub.games ? html`<p>サブ組の試合 ${s.sub.games}試合（${s.sub.min}分）・ 要求の達成 ${s.sub.met}回</p>` : null}
      <p class="sx-rating">平均採点 <strong>${s.rating?.toFixed(2) ?? '−'}</strong></p>
      <p class=${req.season.achieved ? 'sx-met' : 'sx-miss'}>シーズンの要求「${SCENES[req.season.id].name}」：<strong>${req.season.achieved ? '達成' : '未達'}</strong>（${req.season.met}/${req.season.judged}試合）</p>
      <p>試合の要求 ${req.match.met}/${req.match.judged} ・ 練習の成果 ${s.fruits}回</p>
      <h3>監督の評価 ${s.eval.start} → ${s.eval.now}</h3><svg class="sx-chart" viewBox="0 0 300 100" role="img" aria-label="評価の推移" preserveAspectRatio="none"><polyline points=${line}/></svg>
      <h3>習得したスキル</h3><p>${s.learned.map(([r, id]) => `${SCENES[id].name}（第${r + 1}節）`).join('・') || 'なし'}</p>
      ${leveled.length ? html`<h3>レベルが上がったスキル（今回のプレイ分）</h3>
        <ul class="sx-parts">${leveled.map(({ id, lv, when }) => html`<li key=${`${id}-${lv}`}>${traitName(id, lv)} Lv${lv}（${when}）</li>`)}</ul>` : null}
      <p class="muted">年度更新で、昇降格・加齢・契約・チームの入れ替えが一度に進みます。</p><div class="sx-next"><${HeadMain}><button class="primary" onClick=${onYear}>年度更新へ →</button></${HeadMain}></div></section>
    <${Table} state=${state}/></div>`;
}

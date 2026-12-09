// 代表の大会（B65 N-3）の画面: オフの「代表の大会」カード・試合前の画面・成績の履歴。state を変えない（操作は successApp.js）。
import { html } from './vendor/preact-htm.js';
import { NATIONS } from '../data/nations.js';
import { NT_CUP_RESULT, NT_CUPS } from '../sim/success/consts.js';
import { ntCupViews } from '../sim/success/ntCup.js';
import { Instructions } from './successMatch.js';
import { ChoiceSetting, useChoiceSetting } from './successReplay.js';
import { STATUS_NAMES } from './successText.js';

const name = (id) => NATIONS.find((n) => n.id === id)?.name ?? id;
const res = (g) => `${g.score[0]} - ${g.score[1]}${g.pk ? `（PK ${g.pk[0]}-${g.pk[1]}）` : ''}`;
const verdict = (g) => (g.won ? '勝ち' : g.score[0] === g.score[1] && !g.pk ? '引き分け' : '負け');
// 日本の組の順位表
function GroupTable({ group }) {
  return html`<table class="sx-table"><tr><th>順位</th><th>国</th><th>試合</th><th>勝-分-敗</th><th>得失</th><th>勝点</th></tr>
    ${group.table.map((t, i) => html`<tr key=${t.id} class=${t.id === 'jpn' ? 'own-row' : ''}><td>${i + 1}</td><td>${name(t.id)}</td><td>${t.p}</td><td>${t.w}-${t.d}-${t.l}</td><td>${t.gf}-${t.ga}</td><td>${t.pts}</td></tr>`)}</table>`;
}
function CupView({ v, onPlay, onSkip }) {
  const b = v.bracket, final = b.stages.at(-1)?.ties[0], champ = b.done && final ? final.winner : null;
  const label = b.done || b.out !== null ? NT_CUP_RESULT[b.out ?? 0] : null;
  return html`<div class="sx-ntcup"><h4>${v.name}（${v.team}）</h4>
    ${v.called ? html`<p>${v.first ? '初招集で' : ''}大会メンバーに招集されました。${v.active ? '' : v.hurt ? `試合中の怪我で離脱しました（日本は${label}）。` : `日本は${label}でした。`}</p>`
      : html`<p class="muted">今回は招集されていません（見るだけ）。日本は<strong>${label}</strong>。${champ ? `優勝は${name(champ)}。` : ''}</p>`}
    ${b.groups[b.jpnGroup] ? html`<${GroupTable} group=${b.groups[b.jpnGroup]}/>` : null}
    <table class="sx-table"><tr><th>段階</th><th>相手</th><th>結果</th>${v.called ? html`<th>分</th><th>得点</th><th>採点</th>` : null}</tr>
      ${b.games.map((g, i) => { const h = v.res[i]; return html`<tr key=${g.k}><td>${g.stage}</td><td>${name(g.opp)}</td><td>${verdict(g)} ${res(g)}</td>
        ${v.called ? html`<td>${h?.min ?? 0}</td><td>${h?.goals ?? 0}</td><td>${h?.rating?.toFixed(1) ?? '−'}</td>` : null}</tr>`; })}</table>
    ${v.active ? html`<p>次の試合：<strong>${b.next.stage}</strong> vs ${name(b.next.opp)}${b.next.ko ? '（同点は延長・PK。負けたら大会は終わり）' : ''}</p>
      <div class="sx-row"><button class="primary" onClick=${onPlay}>次の試合へ</button><button onClick=${onSkip}>残りを簡易の結果で進める</button></div>
      <p class="muted">1試合ずつ進めます。キャンプへ進むと、残りは簡易の結果で終わります。</p>` : null}</div>`;
}
// オフの画面の「代表の大会」。大会の無い年・解雇のオフは何も出さない
export function NtCupCard({ state, onPlay, onSkip }) {
  const views = ntCupViews(state);
  if (!views.length) return null;
  return html`<section class="sx-ntcups"><h3>代表の大会</h3>${views.map((v) => html`<${CupView} key=${v.id} v=${v} onPlay=${onPlay} onSkip=${onSkip}/>`)}</section>`;
}
// 大会の試合前（観戦・ハイライト・スキップ。成績の反映は successApp.js の finish）
export function NtCupPre({ prepared, onInstr, onPlay, onBack }) {
  const c = prepared.ntCup, plays = prepared.status === 'start' || prepared.status === 'bench', [choiceOn] = useChoiceSetting();
  return html`<div class="sx-body"><section class="card"><h2>${prepared.cup.name} vs ${prepared.opponent}</h2>
    <p class=${`sx-status sx-${prepared.status}`}>監督の発表：<strong>${STATUS_NAMES[prepared.status]}</strong></p>
    <p class="muted">${c.ko ? '決勝トーナメントの1発勝負です（同点は延長・PK）。負けたら、この大会は終わりです。' : 'グループの試合です（90分・引き分けあり）。'}出場・得点・採点は代表の記録に入ります。</p>
    ${plays ? html`<${Instructions} prepared=${prepared} onInstr=${onInstr}/><${ChoiceSetting}/>` : null}
    <div class="sx-next"><button onClick=${onBack}>戻る</button>
      ${plays ? html`<button class="primary" onClick=${() => onPlay('replay')}>場面の再生</button><button onClick=${() => onPlay('watch')}>全体観戦</button>${choiceOn ? html`<button onClick=${() => onPlay('highlight')}>ハイライト（選択あり）</button>` : null}<button onClick=${() => onPlay('skip')}>スキップ</button>` : html`<button class="primary" onClick=${() => onPlay('skip')}>結果を見る</button>`}</div></section></div>`;
}
// 代表の大会の成績の履歴（hero.nt.cups があるときだけ）
export function NtCupHistory({ hero }) {
  const list = hero.nt?.cups;
  if (!list?.length) return null;
  return html`<h3>代表の大会</h3><table class="sx-table"><tr><th>季</th><th>大会</th><th>結果</th><th>出場</th><th>得点</th></tr>
    ${list.slice().reverse().map((e, i) => html`<tr key=${i}><td>${e.season}</td><td>${NT_CUPS[e.id].name}</td><td>${NT_CUP_RESULT[e.r]}${e.h ? '（負傷離脱）' : ''}</td><td>${e.apps}</td><td>${e.goals}</td></tr>`)}</table>`;
}

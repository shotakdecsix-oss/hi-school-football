// 年度またぎの画面: オフ（年度更新のまとめ）・キャリア総括。中身は state.report と state.history を読むだけ。
import { html, useState } from './vendor/preact-htm.js';
import { AB } from '../engine/abil.js';
import { ROLES } from '../sim/success/consts.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { SuccessHeading, SuccessIcon } from './successIcons.js';
import { OfferCard } from './successTitle.js';
import { NtCupCard, NtCupHistory } from './successNtCup.js';
import { HallRegister } from './successHall.js';
import { LEVEL_NAMES, STYLE_TEXT, ability } from './successText.js';
import { HeadMain } from './bars.js';

const abilityName = (k) => ABILITY_LABELS[Object.keys(AB).find((key) => AB[key] === k)];
const arrow = (from, to) => `${LEVEL_NAMES[from]} → ${LEVEL_NAMES[to]}`;
const KIND_TEXT = { same: '同じカテゴリー', up: '上のカテゴリー', jump: '飛び級' };
const names = (list) => (list.length ? list.join('・') : 'なし');

// オフ: 年度更新のまとめを読む。移籍オファーが来ていれば、移籍する（行き先を選ぶ）か残留するかを答えてから、「次へ」はキャンプ（startCamp）。解雇なら入団オファー（beginOffers）。
export function Offseason({ state, onNext, onAnswer, onNtCup, onNtSkip }) {
  const r = state.report, level = r.level, dismissed = r.dismissed, club = r.moves.filter(([, from, to]) => from !== to);
  const moves = (from, to) => club.filter((m) => m[1] === from && m[2] === to).map((m) => m[0]);
  const result = level.to > level.from ? `昇格 ${arrow(level.from, level.to)}` : level.to < level.from ? `降格 ${arrow(level.from, level.to)}` : `${LEVEL_NAMES[level.to]} 残留`;
  const offers = state.transferOffers, moved = state.transfers.at(-1)?.season === r.season ? state.transfers.at(-1) : null, answered = state.offerLog.at(-1)?.season === r.season;
  const [chosen, setChosen] = useState(null);
  const oldClub = state.history.at(-1)?.club ?? state.club.name;
  return html`<div class="sx-body sx-two sx-offseason"><section class="card">
      <${SuccessHeading} icon="week" label=${`${r.season}季 終了 ・ オフ`}>${oldClub} ${r.rank}位（${result}）<//>
      <p>${r.age}歳になりました。${r.sign ? (r.offers ? '上のカテゴリーのクラブから注目され、オファーが届きました。' : '上のカテゴリーのクラブから注目されています。まだオファーは届いていません。') : ''}</p>
      <h3>能力の変化</h3>${r.gains.length ? html`<ul class="sx-parts">${r.gains.map(([k, a, b]) => html`<li>${abilityName(k)} <span class=${abilityValueClass(a / 10)}>${ability(a)}</span> → <b class=${abilityValueClass(b / 10)}>${ability(b)}</b></li>`)}</ul>
        <p class="muted">29歳をすぎると、走力・加速・敏捷・スタミナが少しずつ落ちます。</p>` : html`<p>衰えはありません（成長は毎週の練習で積み上がります）。</p>`}
      <h3>契約</h3><p class=${dismissed ? 'sx-miss' : ''}>${dismissed ? '契約が満了し、クラブは更新しませんでした。新しいクラブを探します。' :
        r.contract.renewed ? `契約が満了し、${r.contract.until}季まで更新しました。` : `契約は${r.contract.until}季までです。`}</p>
      ${dismissed ? null : html`<p>立場：${ROLES[r.role.from].name}${r.role.to !== r.role.from ? ` → ${ROLES[r.role.to].name}` : ''} ・ 監督の評価 ${r.eval.from} → <b>${r.eval.to}</b></p>`}</section>
    <section class="card">
      ${offers.length ? html`<section class="sx-transfer"><h3 class="sx-icon-title"><${SuccessIcon} name="transfer"/>移籍オファー</h3><p class="muted">行き先を選ぶか、残留します。契約の条件はクラブと自動で決まります。移籍すると監督の評価は新しい立場から始まります。</p>
        <div class="sx-cards">${offers.map((o) => html`<${OfferCard} key=${o.id} offer=${o} category=${KIND_TEXT[o.kind]} selected=${chosen === o.id} onSelect=${() => setChosen(o.id)}/>`)}</div>
        <div class="sx-row"><button onClick=${() => onAnswer(null)}>残留する</button><button class="primary" disabled=${!chosen} onClick=${() => onAnswer(chosen)}>このクラブへ移籍する</button></div></section>` : null}
      <${NtCupCard} state=${state} onPlay=${onNtCup} onSkip=${onNtSkip}/>
      <${SuccessHeading} icon="table">リーグの動き<//>
      <p>J1 → J2：${names(moves(3, 2))}</p><p>J2 → J1：${names(moves(2, 3))}</p><p>J2 → J3：${names(moves(2, 1))}</p><p>J3 → J2：${names(moves(1, 2))}</p>
      ${dismissed || moved ? null : html`<h3>チーム</h3><p>監督：${r.manager.changed ? `交代しました（${STYLE_TEXT[r.manager.style]}）` : `続投（${STYLE_TEXT[r.manager.style]}）`}</p>
        <p>退団・引退：${names(r.mates.retired)}</p><p>加入：${names(r.mates.joined)}</p>
        <p>チームの強さ ${ability(r.strength.from)} → <b>${ability(r.strength.to)}</b></p>`}
      ${moved ? html`<p><b>${moved.from.club}（${LEVEL_NAMES[moved.from.level]}）から ${moved.to.club}（${LEVEL_NAMES[moved.to.level]}）へ移籍しました${moved.kind === 'jump' ? '（飛び級）' : ''}。</b></p>` : answered && !dismissed ? html`<p>オファーを断り、${state.club.name}に残留します。</p>` : null}
      <div class="sx-next"><${HeadMain}><button class="primary" disabled=${offers.length > 0} onClick=${onNext}>${dismissed ? '入団オファーを見る →' : '次の季へ →'}</button></${HeadMain}></div></section></div>`;
}

// キャリア総括（引退）。年ごとの履歴を一覧にする。
export function Career({ state, onTitle }) {
  const h = state.history, r = state.report, sum = (k) => h.reduce((n, e) => n + e[k], 0), clubs = [...new Set(h.map((e) => e.club))];
  return html`<div class="sx-body"><section class="card sx-result">
    <${SuccessHeading} icon="cups" label="キャリア総括">${state.hero.name.join(' ')} ${r.age}歳で現役を引退<//>
    <p>${h.length}シーズン ・ 出場 <strong>${sum('apps')}</strong>試合 ・ 得点 <strong>${sum('goals')}</strong> ・ アシスト <strong>${sum('assists')}</strong> ・ 所属：${clubs.join('、')}</p>
    <div class="sx-scroll"><table class="sx-table"><thead><tr><th>季</th><th>年齢</th><th>クラブ</th><th>順位</th><th>出場</th><th>得点</th><th>A</th><th>採点</th><th>評価</th><th>総合</th></tr></thead>
      <tbody>${h.map((e) => html`<tr key=${e.season}><td>${e.season}</td><td>${e.age}</td><td>${e.club}（${LEVEL_NAMES[e.level]}）</td><td>${e.rank}</td><td>${e.apps}</td><td>${e.goals}</td><td>${e.assists}</td>
        <td>${e.rating === null ? '−' : e.rating.toFixed(2)}</td><td>${e.eval}</td><td>${ability(e.ovr)}</td></tr>`)}</tbody></table></div>
    <${NtCupHistory} hero=${state.hero}/>
    <div class="sx-next"><${HallRegister} state=${state}/><button class="primary" onClick=${onTitle}>タイトルへ</button></div></section></div>`;
}

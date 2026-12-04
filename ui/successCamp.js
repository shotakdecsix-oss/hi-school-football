// キャンプの画面（段階2 Y4-a）: 重点を選ぶ → 1週ずつ練習（段階1の練習の画面を流用）→ 週のあとのお知らせ。最終週のあとは飛躍の結果。
import { html } from './vendor/preact-htm.js';
import { CAMP_WEEKS, CAMP_TRAIT_GAUGE } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { AB } from '../engine/abil.js';
import { breakChance } from '../sim/success/state.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { Meter, Menu } from './successWeek.js';
import { FORM_NAMES, ability } from './successText.js';
import { injured, INJURIES } from '../sim/injuries.js';

const FOCUS = {
  body: ['体づくり', '身体系（走力・加速・敏捷・スタミナ・強さ・ジャンプ・バランス）の成長が +50%。疲労と怪我の危険も上がります。'],
  tech: ['技術', '技術系（パス・ドリブル・シュートなど）の成長が +50%。'],
  trait: ['特性', `特性系の練習なら、習得ゲージが毎週 +${CAMP_TRAIT_GAUGE}。特性系の場面を選んでください。`],
};
const abilityName = (k) => ABILITY_LABELS[Object.keys(AB).find((key) => AB[key] === k)];

export function Camp({ state, onFocus, onWeek }) {
  const { week, focus } = state.camp, hero = state.hero, cond = hero.play.cond, out = injured(hero, state.clock.day + 5);
  return html`<div class="sx-body sx-two"><section class="card">
      <span class="eyebrow">${state.season}季 シーズン前キャンプ ・ ${week + 1}/${CAMP_WEEKS}週目</span><h2>${state.club.name} キャンプ</h2>
      <p class="muted">開幕前の${CAMP_WEEKS}週。最後に「飛躍」の抽選があります（いまの確率 ${focus ? `約${breakChance(state)}%` : '重点を選ぶと表示'}）。</p>
      <h3>重点</h3>
      <div class="sx-scenes">${Object.entries(FOCUS).map(([id, [name]]) => html`<button key=${id} aria-pressed=${focus === id} disabled=${week > 0} onClick=${() => onFocus(id)}>${name}</button>`)}</div>
      <p>${focus ? FOCUS[focus][1] : '最初に重点を1つ選びます（キャンプのあいだは変えられません）。'}</p>
      <${Meter} label="疲労" value=${cond.fatigue}/>
      <p>調子：${FORM_NAMES[cond.form]}${out ? html` ・ <b class="sx-warn">${INJURIES[cond.injury.kind].name}で離脱中</b>` : null}</p>
      <p>習得した特性：${hero.play.traits.map((id) => SCENES[id].name).join('・') || 'なし'}</p></section>
    ${focus ? html`<${Menu} key=${week} state=${state} label=${week === CAMP_WEEKS - 1 ? '最後の週を練習して開幕へ' : '今週を練習する'} title=${`キャンプ ${week + 1}週目の練習`} onNext=${onWeek}/>` :
      html`<section class="card"><p class="muted">重点を選ぶと、練習を決められます。</p></section>`}</div>`;
}

// 週のあと: 能力の変化と習得。最終週は飛躍の結果
export function CampReport({ state, out, onNext }) {
  const { week, camp } = out, line = ([k, a, b]) => html`<li>${abilityName(k)} <span class=${abilityValueClass(a / 10)}>${ability(a)}</span> → <b class=${abilityValueClass(b / 10)}>${ability(b)}</b></li>`;
  return html`<div class="sx-body"><section class="card"><span class="eyebrow">キャンプ ${out.number}/${CAMP_WEEKS}週目のまとめ</span>
    <h2>${camp ? (camp.success ? '飛躍！' : 'キャンプ終了') : `${out.number}週目が終わりました`}</h2>
    ${week.gains.length ? html`<h3>今週の成長</h3><ul class="sx-parts">${week.gains.map(line)}</ul>` : html`<p class="muted">今週、能力の目に見える変化はありません。</p>`}
    ${week.learned.length ? html`<p><strong>新しい特性を習得：</strong>${week.learned.map((id) => SCENES[id].name).join('・')}</p>` : null}
    ${camp ? html`<h3>飛躍の抽選（${camp.chance}%）</h3>
      ${camp.success ? html`<p class="sx-hit"><strong>大きく伸びました。</strong>総合力 ${ability(camp.ovr[0])} → <b>${ability(camp.ovr[1])}</b></p>` :
        html`<p>今回は飛躍に届きませんでした。手応えはあります${camp.gains.length ? '（重点の能力が少し伸びました）' : ''}。</p>`}
      ${camp.gains.length ? html`<ul class="sx-parts">${camp.gains.map(line)}</ul>` : null}` : null}
    <div class="sx-next"><button class="primary" onClick=${onNext}>${camp ? '開幕へ' : '次の週へ'}</button></div></section></div>`;
}

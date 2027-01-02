// キャンプの画面（段階2 Y4-a）: 重点を選ぶ → 1週ずつ練習（段階1の練習の画面を流用）→ 週のあとのお知らせ。最終週のあとは飛躍の結果。
import { html, useState } from './vendor/preact-htm.js';
import { CAMP_WEEKS, STYLE_FIT } from '../sim/success/consts.js';
import { styleFit } from '../sim/success/style.js';
import { SCENES } from '../sim/success/scenes.js';
import { AB } from '../engine/abil.js';
import { breakChance } from '../sim/success/state.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { Meter, Menu, Player, PlanNav } from './successWeek.js';
import { SuccessHeading, SuccessIcon } from './successIcons.js';
import { TeamInfo } from './successTeam.js';
import { Feel, Reveal, breakCard, traitCards, levelCards, LevelUps, heroKit } from './successFeel.js';
import { FORM_NAMES, STYLE_TEXT, ability, signed, traitCount, traitFull, traitList, traitsMaxed, traitLimitNote } from './successText.js';
import { injured, INJURIES } from '../sim/injuries.js';
import { HeadMain } from './bars.js';

const FOCUS = {
  body: ['体づくり', '身体系（走力・加速・敏捷・スタミナ・強さ・ジャンプ・バランス）の成長が +50%。疲労と怪我の危険も上がります。'],
  tech: ['技術', '技術系（パス・ドリブル・シュートなど）の成長が +50%。'],
  trait: ['スキル', 'スキル系の練習で「ひらめき」が起きると、スキルゲージがふだんより大きく進みます。スキル系の場面を選んでください。'],
};
// B117: 重点の効きの短い語（正式な説明は「？」）
const FOCUS_SHORT = { body: ['身体系 成長+50%', '疲労と怪我↑'], tech: ['技術系 成長+50%'], trait: ['ひらめきで', 'スキルゲージ↑'] };
const shortLines = (id) => FOCUS_SHORT[id].map((t) => html`<span class="sx-word">${t}</span>`);
// 飛躍の見込みは％を出さず、ぼかした言い方にする（B59）
const breakFeel = (state) => { const c = breakChance(state); return c >= 35 ? '手応えあり' : c >= 20 ? 'まずまず' : '厳しめ'; };
const abilityName = (k) => ABILITY_LABELS[Object.keys(AB).find((key) => AB[key] === k)];

// スタイル（保持・標準・直接）。今週を練習にあてず、スタイル調整にあてて変える
function StyleCard({ state, onWeek }) {
  const [open, setOpen] = useState(false), hero = state.hero, mine = state.manager.style, last = state.camp.week === CAMP_WEEKS - 1;
  const fit = (style) => styleFit({ style }, mine) - styleFit(hero, mine);
  return html`<section class="card"><h3 class="sx-icon-title"><${SuccessIcon} name="instr"/>プレースタイル：${STYLE_TEXT[hero.style] ?? STYLE_TEXT.std}</h3>
    <p class="muted">監督（${STYLE_TEXT[mine]}）と一致すると評価の初期値 +${STYLE_FIT.same}、不一致 ${STYLE_FIT.diff}。標準は効きなし。得意なスタイルが重い場面の練習は成長 +10%。</p>
    ${open ? html`<div class="sx-scenes">${Object.keys(STYLE_TEXT).filter((s) => s !== hero.style).map((s) => html`<button key=${s} onClick=${() => onWeek(null, s)}>${STYLE_TEXT[s]}<small>評価 ${signed(fit(s))}</small></button>`)}</div>
      <p class="muted">今週は練習の場面を選べません。変えた直後の${STYLE_FIT.rounds}節は、評価の増えが半分になります。${last ? '最終週でも練習試合は行います。' : ''}</p>
      <button onClick=${() => setOpen(false)}>やめる</button>` : html`<button onClick=${() => setOpen(true)}>今週を使ってスタイルを変える</button>`}</section>`;
}
export function Camp({ state, onFocus, onWeek }) {
  const [tab, setTab] = useState('camp');
  const { week, focus } = state.camp, hero = state.hero, cond = hero.play.cond, out = injured(hero, state.clock.day + 5);
  // タブを替えても、選びかけの練習が消えないよう、キャンプの本体は隠すだけにする
  const info = html`<section class="card">
      <header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="camp"/></span><div>
        <span class="eyebrow">${state.season}季 シーズン前キャンプ ・ <span class="sx-word">${week + 1}/${CAMP_WEEKS}週目</span></span><h2>${state.club.name} キャンプ</h2>
      </div></header>
      ${state.season === 1 && week === 0 && hero.origin?.club === state.club.name ? html`<p><b>${state.club.name}に入団</b></p>` : null}
      <p class="sx-camp-line"><span class="sx-chip"><${SuccessIcon} name="star"/>飛躍の見込み <strong>${focus ? breakFeel(state) : '－'}</strong></span><details class="sx-q-help sx-pre-q"><summary aria-label="キャンプの説明"><span class="sx-q" aria-hidden="true">？</span></summary><div><p>開幕前の${CAMP_WEEKS}週。最後に「飛躍」の抽選があります（見込みは重点を選ぶと表示）。</p><p>重点は最初に1つ選びます（キャンプのあいだは変えられません）。</p>${Object.values(FOCUS).map(([name, text]) => html`<p><b>${name}</b>：${text}</p>`)}</div></details></p>
      ${focus ? html`<h3 class="sx-icon-title"><${SuccessIcon} name="target"/>重点</h3>
      <div class="sx-scenes sx-focus-scenes">${Object.entries(FOCUS).map(([id, [name]]) => html`<button key=${id} aria-pressed=${focus === id} disabled=${week > 0} onClick=${() => onFocus(id)}><${SuccessIcon} name=${id}/>${name}</button>`)}</div>
      <p class="sx-focus-effect">${focus === 'trait' && traitsMaxed(hero) ? 'スキル系の場面で能力を伸ばせます。' : FOCUS_SHORT[focus].join('・')}</p>` : null}
      ${traitFull(hero) ? html`<p class="sx-warn">${traitLimitNote(hero)}</p>` : null}
      <div class="sx-player-status">
        <${Meter} label="疲労" value=${cond.fatigue}/>
        <p>調子：${FORM_NAMES[cond.form]}${out ? html` ・ <b class="sx-warn">${INJURIES[cond.injury.kind].name}で離脱中</b>` : null}</p>
        <p>${traitCount(hero)}：${traitList(hero)}</p>
      </div></section>`;
  const facts = html`<span class="wk-fact wk-two"><small>キャンプ ${week + 1}/${CAMP_WEEKS}週</small><span>重点 ${focus ? FOCUS[focus][0] : '－'}</span></span>`;
  return html`<${PlanNav} hero=${hero} current=${tab} onSelect=${setTab} items=${[['camp', 'キャンプ'], ['player', '選手'], ['team', 'チーム']]}/>
    ${tab === 'player' ? html`<div class="sx-body"><${Player} state=${state}/></div>` : tab === 'team' ? html`<${TeamInfo} state=${state}/>` : null}
    ${focus ? html`<div class="sx-body sx-planning wk" hidden=${tab !== 'camp'}><${Menu} key=${week} state=${state} facts=${facts} label=${week === CAMP_WEEKS - 1 ? '練習して練習試合へ →' : '今週を練習する →'} onNext=${(plan) => onWeek(plan)} hidden=${tab !== 'camp'}
        campView=${html`<div class="wk-camp sx-two">${info}<div><${StyleCard} key=${`s${week}`} state=${state} onWeek=${onWeek}/></div></div>`}/></div>` :
      html`<div class="sx-body sx-two sx-planning" hidden=${tab !== 'camp'}>${info}
      <section class="card sx-focus-pick"><h3 class="sx-icon-title"><${SuccessIcon} name="target"/>重点を1つ選ぶ</h3>
        <div class="sx-focus-cards">${Object.entries(FOCUS).map(([id, [name]]) => html`<button key=${id} onClick=${() => onFocus(id)}><span class="sx-card-icon"><${SuccessIcon} name=${id}/></span><b>${name}</b><small>${id === 'trait' && traitsMaxed(hero) ? 'スキル系の場面で能力' : shortLines(id)}</small></button>`)}</div>
        <p class="sx-focus-note"><${SuccessIcon} name="lock"/>キャンプ中は変えられない ・ 選ぶと練習へ</p></section></div>`}`;
}

// 週のあと: 手応え（ゲージ）と習得。最終週は飛躍の結果。スキルの発現と飛躍は、先に発表の画面で見せる
export function CampReport({ state, out, onNext }) {
  const cards = [...traitCards(out.week.learned, state.hero.play.traits.length), ...levelCards(out.week.leveled), ...(out.camp ? [breakCard(out.camp)] : [])];
  return html`<${Reveal} key=${out.number} cards=${cards} hero=${state.hero} kit=${cards.length ? heroKit(state) : undefined}><${CampResult} out=${out} onNext=${onNext}/><//>`;
}
function CampResult({ out, onNext }) {
  const { week, camp, match, style } = out, line = ([k, a, b]) => html`<li>${abilityName(k)} <span class=${abilityValueClass(a / 10)}>${ability(a)}</span> → <b class=${abilityValueClass(b / 10)}>${ability(b)}</b></li>`;
  return html`<div class="sx-body"><section class="card sx-result"><${SuccessHeading} icon="camp" label=${`キャンプ ${out.number}/${CAMP_WEEKS}週目のまとめ`}>
    ${camp ? (camp.success ? '飛躍！' : 'キャンプ終了') : `${out.number}週目が終わりました`}<//>
    ${style ? html`<p><strong>プレースタイルを「${STYLE_TEXT[style]}」に変えました。</strong>直後の${STYLE_FIT.rounds}節は、評価の増えが半分です。</p>` : null}
    ${match ? html`<h3>練習試合 ${match.score[0] > match.score[1] ? '勝ち' : match.score[0] < match.score[1] ? '負け' : '引き分け'} ${match.score[0]}-${match.score[1]} vs ${match.opponent}サブ組</h3>
      <p>出場 ${Math.round(match.hero.min)}分${match.report.rating !== null ? html` ・ 採点 <strong>${match.report.rating.toFixed(1)}</strong>` : ''} ・ 監督の評価 ${match.report.eval.before} → <b>${match.report.eval.after}</b>${match.report.eval.gain ? ` （${signed(match.report.eval.gain)}）` : '（変化なし）'}</p>` : null}
    <h3>今週の手応え</h3><${Feel} feel=${out.feel}/>
    ${week.learned.length ? html`<p><strong>新しいスキルを習得：</strong>${week.learned.map((id) => SCENES[id].name).join('・')}</p>` : null}
    <${LevelUps} leveled=${week.leveled}/>
    ${camp ? html`<h3>飛躍の抽選</h3>
      ${camp.success ? html`<p class="sx-hit"><strong>大きく伸びました。</strong>総合力 ${ability(camp.ovr[0])} → <b>${ability(camp.ovr[1])}</b></p>` :
        html`<p>今回は飛躍に届きませんでした。手応えはあります${camp.gains.length ? '（重点の能力が少し伸びました）' : ''}。</p>`}
      ${camp.gains.length ? html`<ul class="sx-parts">${camp.gains.map(line)}</ul>` : null}` : null}
    <div class="sx-next"><${HeadMain}><button class="primary" onClick=${onNext}>${camp ? '開幕へ →' : '次の週へ →'}</button></${HeadMain}></div></section></div>`;
}

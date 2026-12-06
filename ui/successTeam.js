// チーム情報の画面（B60）: 監督のスタイルと好み・チームの戦力・他の選手。読むだけで、状態は変えない。
// キャンプ（successCamp.js）と週の画面（successWeek.js）のタブから開く。
import { html } from './vendor/preact-htm.js';
import { STYLE_WEIGHT, STYLE_FIT, ROLES } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { styleFit } from '../sim/success/style.js';
import { squad, clubStrength, ownIndex } from '../sim/success/fixture.js';
import { overall } from '../sim/success/player.js';
import { heroAge } from '../sim/success/week.js';
import { POSITIONS } from '../sim/players.js';
import { abilityValueClass } from './abilityLabels.js';
import { LEVEL_NAMES, STYLE_TEXT, REQUEST_TEXT, ability, signed } from './successText.js';

// 監督が好む場面（要求に選ばれやすい場面）と、求めない場面
const likes = (style) => Object.entries(STYLE_WEIGHT[style] ?? {});
const names = (list) => list.map(([id]) => SCENES[id].name).join('・');

export function TeamInfo({ state }) {
  const { club, manager, hero, league } = state, mine = manager.style, own = ownIndex(state);
  const strengths = league.clubs.map((_, i) => clubStrength(state, i)), rank = 1 + strengths.filter((s) => s > strengths[own]).length;
  const liked = likes(mine).filter(([, w]) => w > 1), disliked = likes(mine).filter(([, w]) => w === 0), fit = styleFit(hero, mine);
  const order = (p) => POSITIONS.indexOf(p.play.mainPosition);
  const players = squad(state).sort((a, b) => order(a) - order(b) || overall(b) - overall(a));
  return html`<div class="sx-body sx-two"><div>
      <section class="card"><h2>${club.name}</h2>
        <p>${LEVEL_NAMES[club.level]} ・ あなたの立場：${ROLES[club.role].name}</p>
        <p>チームの強さ <b>${ability(strengths[own])}</b>（先発11人の総合力の平均）・ リーグ ${league.clubs.length}クラブ中 ${rank}番目</p></section>
      <section class="card"><h3>監督：${STYLE_TEXT[mine]}</h3>
        <p>${liked.length ? html`好む場面：${names(liked)}` : '好む場面：とくになし（標準）'}${disliked.length ? html`<br/>求めない場面：${names(disliked)}` : null}</p>
        <p>今季の要求：<strong>${SCENES[manager.seasonRequest].name}</strong><br/><small class="muted">${REQUEST_TEXT[manager.seasonRequest]}</small></p>
        <p>あなたのスタイル：${STYLE_TEXT[hero.style] ?? STYLE_TEXT.std}
          <br/><small class="muted">${fit === 0 ? '標準は評価に効きません。' : `監督との${fit > 0 ? '一致' : '不一致'}で評価の初期値 ${signed(fit)}（一致 +${STYLE_FIT.same}・不一致 ${STYLE_FIT.diff}）。`}</small></p></section></div>
    <section class="card"><h3>選手（${players.length}人）</h3>
      <table class="sx-table"><tr><th>番号</th><th>名前</th><th>位置</th><th>年齢</th><th>総合</th></tr>
        ${players.map((p) => html`<tr key=${p.id} class=${p.id === hero.id ? 'own-row' : ''}><td>${p.play.no}</td><td>${p.name.join(' ')}</td><td>${p.play.mainPosition}</td><td>${heroAge(p, state.clock.day)}</td>
          <td class=${abilityValueClass(overall(p) / 10)}>${ability(overall(p))}</td></tr>`)}</table></section></div>`;
}

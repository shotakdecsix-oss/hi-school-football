import {PlayerList} from './playerCard.js';
import {PlayerDetail} from './playerDetail.js';
// チーム情報の画面（B60）: 監督のスタイルと好み・チームの戦力・他の選手。読むだけで、状態は変えない。
// キャンプ（successCamp.js）と週の画面（successWeek.js）のタブから開く。
import { ClubMark } from './clubMark.js';
import { html, useState } from './vendor/preact-htm.js';
import { STYLE_WEIGHT, STYLE_FIT, ROLES } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { styleFit } from '../sim/success/style.js';
import { squad, clubStrength, ownIndex } from '../sim/success/fixture.js';
import { overall } from '../sim/success/player.js';
import { heroAge } from '../sim/success/week.js';
import { POSITIONS } from '../sim/players.js';
import { abilityValueClass } from './abilityLabels.js';
import { SuccessIcon } from './successIcons.js';
import { LEVEL_NAMES, STYLE_TEXT, REQUEST_TEXT, ability, signed } from './successText.js';

// 監督が好む場面（要求に選ばれやすい場面）と、求めない場面
const likes = (style) => Object.entries(STYLE_WEIGHT[style] ?? {});
const names = (list) => list.map(([id]) => SCENES[id].name).join('・');

export function TeamInfo({ state }) {
  const [picked, setPicked] = useState(null);
  const { club, manager, hero, league } = state, mine = manager.style, own = ownIndex(state);
  const strengths = league.clubs.map((_, i) => clubStrength(state, i)), rank = 1 + strengths.filter((s) => s > strengths[own]).length;
  const liked = likes(mine).filter(([, w]) => w > 1), disliked = likes(mine).filter(([, w]) => w === 0), fit = styleFit(hero, mine);
  const order = (p) => POSITIONS.indexOf(p.play.mainPosition);
  const players = squad(state).sort((a, b) => order(a) - order(b) || overall(b) - overall(a));
  const player = players.find(p => p.id === picked) ?? players.find(p => p.id === hero.id) ?? players[0];
  const information = html`<div class="player-team-info">
      <section class="card">
        <header class="sx-card-head"><span class="sx-card-icon"><${SuccessIcon} name="team"/></span><h2><${ClubMark} name=${club.name}/>${club.name}</h2></header>
        <p>${LEVEL_NAMES[club.level]} ・ あなたの立場：${ROLES[club.role].name}</p>
        <dl class="sx-team-metrics">
          <div><dt>チームの強さ</dt><dd><b>${ability(strengths[own])}</b><small>（先発11人の総合力の平均）</small></dd></div>
          <div><dt>リーグ ${league.clubs.length}クラブ中</dt><dd><b>${rank}</b>番目</dd></div>
        </dl>
      </section>
      <section class="card"><h3 class="sx-icon-title"><${SuccessIcon} name="player"/>監督：${STYLE_TEXT[mine]}</h3>
        <p>${liked.length ? html`好む場面：${names(liked)}` : '好む場面：とくになし（標準）'}${disliked.length ? html`<br/>求めない場面：${names(disliked)}` : null}</p>
        <p class="sx-team-request">今季の要求：<strong>${SCENES[manager.seasonRequest].name}</strong><br/><small class="muted">${REQUEST_TEXT[manager.seasonRequest]}</small></p>
        <p>あなたのスタイル：${STYLE_TEXT[hero.style] ?? STYLE_TEXT.std}
          <br/><small class="muted">${fit === 0 ? '標準は評価に効きません。' : `監督との${fit > 0 ? '一致' : '不一致'}で評価の初期値 ${signed(fit)}（一致 +${STYLE_FIT.same}・不一致 ${STYLE_FIT.diff}）。`}</small></p></section></div>
    `;
  return html`<div class="sx-body sx-team"><${PlayerList} players=${players} selected=${player?.id} onSelect=${setPicked} level=${p=>ability(overall(p))} wide=${{name:'9em'}} columns=${[{label:'年齢',wide:'2.5em',value:p=>heroAge(p,state.clock.day)}]} scrollTo=${hero.id} rowClass=${p=>p.id===hero.id?'player-list-own':''} previewProps=${p=>({level:ability(overall(p))})}
    extra=${p=>p.id===hero.id ? html`<span title="主人公">★</span>` : null} detail=${html`${information}${player ? html`<${PlayerDetail} player=${player} meta=${`${player.play.mainPosition} ・ ${heroAge(player,state.clock.day)}歳${player.id===hero.id?' ・ 主人公':''}`}/>` : null}`}/></div>`;
}

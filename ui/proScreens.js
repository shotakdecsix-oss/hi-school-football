import {PlayerCard,usePlayerPreview,PlayerPreviewDialog} from './playerCard.js';
// ホーム・名簿・順位表（戦術は proTactics.js）。
import { html, useState } from './vendor/preact-htm.js';
import { ROUNDS, divisionName, divisionOf } from '../sim/pro/consts.js';
import { nextFixture, tableOf, ownRank } from '../sim/pro/state.js';
import { cupFixture, cupName } from '../sim/pro/cup.js';
import { Help, Gauge, Dot, Budget } from './proParts.js';
import { moneyOf, payroll, salaryOf, yen, WARN_AT, MISS_BY } from '../sim/pro/finance.js';
import { contractUntil } from '../sim/pro/season.js';
import { LineIcon } from './lineIcon.js';
import { gradGoal, originKit, schoolsOf } from '../sim/pro/records.js';
import { tableNote } from '../data/proClubs.js';
import { overall } from '../sim/success/player.js';
import { ageOn } from '../sim/success/born.js';
import { PROMOTION } from '../sim/success/consts.js';
import { POSITION_NAMES } from './successText.js';
import { ProDetail } from './proDetail.js';
import { StandingsTable } from './standingsTable.js';
import { HeadMain, TabRow } from './bars.js';

const Ovr = ({ p }) => html`<${Gauge} ovr=${overall(p)}/>`;
const scoreWord = (s) => (s[0] > s[1] ? '勝ち' : s[0] < s[1] ? '負け' : '引き分け');

export function Home({ state, onPlay, onTactics, onSeasonEnd }) {
  const fixture = nextFixture(state), table = tableOf(state, state.club.level), rank = ownRank(state);
  const last = state.matches.at(-1), opp = fixture && table.find((t) => t.name === fixture.opponent);
  // 順位表は自クラブの前後5行
  const at = Math.max(0, Math.min(table.length - 5, rank - 3));
  const scorers = last?.goals.filter((g) => g[1] === 0 && !g[3]) ?? [];
  const money = moneyOf(state), tie = cupFixture(state), grad = gradGoal(state); // 同じ週のカップ戦はリーグ戦の前
  const sub = (cup) => html`<div class="sx-row pro-sub"><button onClick=${onTactics}><${LineIcon} name="instr"/> 戦術</button><button onClick=${() => onPlay('skip', cup)}><${LineIcon} name="finish"/> 結果</button></div>`;
  return html`<div class="sx-body pro-home">
    <div class="pro-strip"><${Budget} used=${payroll(state) + money.fees} budget=${money.budget}/>
      <span class="pro-chip"><${LineIcon} name="target"/> ${money.target}位以内${money.misses >= WARN_AT ? html` <b class="pro-mark m-1">⚠ 警告</b>` : null}</span>
      <${Help}>財布＝年俸と移籍金／今季の予算。的＝フロントの目標順位。目標より${MISS_BY}位以上下が${WARN_AT}季続くと警告が出ます（解任はありません）。金額はゲーム用の架空の値です。<//></div>
    <div class="sx-two"><section class="card pro-next">
    ${tie ? html`<div class="pro-fixture"><span class="eyebrow"><${LineIcon} name="cups"/> ${cupName(tie.cup, tie.stage)} ${tie.isHome ? '🏠' : '✈'}</span>
      <h2><${Dot} name=${tie.opponent}/>${tie.opponent}</h2></div>
      <${HeadMain}><button class="primary pro-go" onClick=${() => onPlay('watch', true)}>試合を観戦 →</button></${HeadMain}>${sub(true)}` :
    fixture ? html`<div class="pro-fixture"><span class="eyebrow">第${fixture.round + 1}節 ${fixture.isHome ? '🏠' : '✈'}</span>
      <h2><${Dot} name=${fixture.opponent}/>${fixture.opponent}${state.round ? html` <small>${opp.rank}位</small>` : null}</h2></div>
      <${HeadMain}><button class="primary pro-go" onClick=${() => onPlay('watch')}>試合を観戦 →</button></${HeadMain}>${sub(false)}`
      : html`<div class="pro-fixture"><span class="eyebrow">シーズン終了</span><h2>${rank <= (PROMOTION.find((x) => x.lower === state.club.level)?.count ?? 0) ? '🎉 昇格圏 ' : ''}${divisionName(state.club.level)} ${rank}位</h2></div>
        <${HeadMain}><button class="primary pro-go" onClick=${onSeasonEnd}>総括へ →</button></${HeadMain}>`}
    ${last ? html`<div class="pro-last"><h3>直近の結果</h3><p><span class=${`pro-mark m${Math.sign(last.score[0] - last.score[1])}`}>${scoreWord(last.score)}</span> <strong>${last.score.join(' - ')}</strong> <${Dot} name=${last.opponent}/>${last.opponent}
      ${scorers.length ? html`<small>⚽ ${scorers.map(([m, , name]) => `${name} ${m}'`).join('・')}</small>` : null}
      ${grad ? html`<small class="pro-gradgoal" title=${grad.school}><${Dot} kit=${grad.kit}/>🎓 ${grad.name} 今季${grad.season}点目</small>` : null}</p></div>` : null}</section>
    <section class="card pro-standings"><h3>順位表（${divisionName(state.club.level)}）</h3><${Table} rows=${table.slice(at, at + 5)} club=${state.club} level=${state.club.level} total=${table.length}/></section></div></div>`;
}
export function standingsCuts(rows, level, total) {
  const up = PROMOTION.find(x => x.lower === level)?.count ?? 0;
  const down = PROMOTION.find(x => x.upper === level)?.count ?? 0;
  const cuts = [];
  rows.forEach((t, i) => {
    if (up && t.rank === up) cuts.push({ after: i, label: '▲ 昇格' });
    if (down && t.rank === total - down) cuts.push({ after: i, label: '▼ 降格' });
  });
  return cuts;
}
function Table({ rows, club, level, total }) {
  const cuts = standingsCuts(rows, level, total);
  return html`<${StandingsTable} class="pro-table" label="順位表" cuts=${cuts} rows=${rows.map((t) => ({ key: t.name, class: t.name === club.name ? 'own-row' : '',
    cells: [t.rank, html`<${Dot} name=${t.name} kit=${t.name === club.name ? club.kit : null}/>${t.name}`, t.played, t.win, t.draw, t.loss, t.gf - t.ga, html`<b>${t.points}</b>`] }))}/>`;
}
export function Standings({ state }) {
  const [level, setLevel] = useState(state.club.level);
  return html`<div class="sx-body pro-home">
    <${TabRow} label="部" current=${level} onSelect=${setLevel} items=${[3, 2, 1].map((l) => ({ id: l, label: `J${divisionOf(l)}` }))}><${Help}>試＝試合数、差＝得失点差、点＝勝ち点（勝ち3・分け1）。クラブの所属は${tableNote(state.table)}。<//></${TabRow}>
    <section class="card pro-standings pro-scroll"><${Table} rows=${tableOf(state, level)} club=${state.club} level=${level} total=${tableOf(state, level).length}/></section></div>`;
}
export function Roster({ state }) {
  const quick=usePlayerPreview(), [detail, setDetail] = useState(null);
  const money = moneyOf(state);
  return html`<div class="sx-body pro-home">
    <div class="pro-strip"><${Budget} used=${payroll(state) + money.fees} budget=${money.budget}/>
      <${Help}>🎓 卒業生（色の丸＝出身校${schoolsOf(state.players).map((x) => ` ${x.school}${x.count}人`)}）　💤 ブランク（卒業時の能力のまま）　ゲージ＝総合力（20が最高）　残＝契約の残り季<//></div>
    <section class="card pro-scroll"><table class="pro-table pro-roster"><thead><tr><th>番</th><th>名前</th><th>位置</th><th>齢</th><th>総合</th><th>年俸</th><th>残</th><th>得点</th></tr></thead>
    <tbody>${state.players.map((p) => html`<tr ...${quick.bind(p)} onClick=${() => setDetail(p.id)} class=${p.origin ? 'own-row' : ''}><td data-label="番">${p.play.no}</td>
      <td data-label="名前"><button type="button" class="pd-name" aria-label=${`${p.name.join(' ')}の詳細`}><${PlayerCard} player=${p} number="" position="" compact=${true} conditions=${false}/></button>${p.origin ? html` <span title=${`${p.origin.school} ${p.origin.year}年度卒`}><${Dot} kit=${originKit(p)}/>🎓${p.origin.blank ? '💤' : ''}</span>` : null}</td>
      <td data-label="位置" title=${POSITION_NAMES[p.play.mainPosition]}><span class="pro-pos">${p.play.mainPosition}</span></td><td data-label="齢">${ageOn(p.born, 0)}</td><td data-label="総合"><${Ovr} p=${p}/></td><td data-label="年俸">${yen(salaryOf(state, p))}</td><td data-label="残">${Math.max(1, contractUntil(state, p) - state.season + 1)}</td><td data-label="得点">${p.play.season.g}</td></tr>`)}</tbody></table></section><${PlayerPreviewDialog} preview=${quick.preview} onClose=${quick.close}/>${detail ? html`<${ProDetail} state=${state} id=${detail} onClose=${() => setDetail(null)}/>` : null}</div>`;
}

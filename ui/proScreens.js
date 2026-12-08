// ホーム・名簿・先発と戦術・順位表。
import { html, useState } from './vendor/preact-htm.js';
import { ROUNDS, divisionName, divisionOf, BENCH_MAX } from '../sim/pro/consts.js';
import { nextFixture, tableOf, ownRank, autoSetup } from '../sim/pro/state.js';
import { overall } from '../sim/success/player.js';
import { ageOn } from '../sim/success/born.js';
import { PROMOTION } from '../sim/success/consts.js';
import { slotPositions, positionFactor } from '../sim/friendly.js';
import { FORMATIONS } from '../data/formations.js';
import { TacticControls } from './tactics.js';
import { Portrait } from './portrait.js';
import { abilityValueClass } from './abilityLabels.js';
import { POSITION_NAMES, ability } from './successText.js';

const Ovr = ({ p }) => html`<span class=${abilityValueClass(overall(p) / 10)}>${ability(overall(p))}</span>`;
const scoreWord = (s) => (s[0] > s[1] ? '勝ち' : s[0] < s[1] ? '負け' : '引き分け');

export function Home({ state, onPlay, onTactics }) {
  const fixture = nextFixture(state), table = tableOf(state, state.club.level), rank = ownRank(state);
  const last = state.matches.at(-1), opp = fixture && table.find((t) => t.name === fixture.opponent);
  // 順位表は自クラブの前後5行
  const at = Math.max(0, Math.min(table.length - 5, rank - 3));
  return html`<div class="sx-body sx-two"><section class="card pro-next">
    ${fixture ? html`<span class="eyebrow">次の試合 ・ 第${fixture.round + 1}節 ${fixture.isHome ? 'ホーム' : 'アウェー'}</span>
      <h2>vs ${fixture.opponent}${state.round ? html` <small>${opp.rank}位</small>` : null}</h2>
      <button class="primary pro-go" onClick=${() => onPlay('watch')}>▶ 観戦する</button>
      <div class="sx-row pro-sub"><button onClick=${onTactics}>先発と戦術</button><button onClick=${() => onPlay('skip')}>結果だけ見る</button></div>`
      : html`<span class="eyebrow">シーズン終了</span><h2>${divisionName(state.club.level)} ${rank}位</h2>
        <p>${rank <= (PROMOTION.find((x) => x.lower === state.club.level)?.count ?? 0) ? '昇格圏でフィニッシュしました。' : '今季の戦いが終わりました。'}</p>
        <p class="muted">次のシーズンは今後の更新で追加します。このセーブは残ります。</p>`}
    ${last ? html`<p class="pro-last">前節：${last.opponent} に${scoreWord(last.score)} <strong>${last.score.join(' - ')}</strong>
      <small>${last.goals.map(([m, side, name, own]) => `${m}分 ${side === 0 ? '' : '(相手)'}${name}${own ? '(OG)' : ''}`).join(' / ')}</small></p>` : null}</section>
    <section class="card"><h3>${divisionName(state.club.level)}</h3><${Table} rows=${table.slice(at, at + 5)} club=${state.club.name}/></section></div>`;
}
function Table({ rows, club }) {
  return html`<table class="pro-table"><thead><tr><th>順</th><th>クラブ</th><th>試</th><th>勝</th><th>分</th><th>負</th><th>得失</th><th>点</th></tr></thead>
    <tbody>${rows.map((t) => html`<tr class=${t.name === club ? 'own-row' : ''}><td>${t.rank}</td><td>${t.name}</td><td>${t.played}</td><td>${t.win}</td><td>${t.draw}</td><td>${t.loss}</td><td>${t.gf - t.ga}</td><td><b>${t.points}</b></td></tr>`)}</tbody></table>`;
}
export function Standings({ state }) {
  const [level, setLevel] = useState(state.club.level);
  return html`<div class="sx-body"><section class="card">
    <div class="sx-row pro-tabs">${[3, 2, 1].map((l) => html`<button aria-pressed=${level === l} onClick=${() => setLevel(l)}>${divisionOf(l)}部</button>`)}<small class="muted">${state.round}/${ROUNDS}節終了</small></div>
    <${Table} rows=${tableOf(state, level)} club=${state.club.name}/></section></div>`;
}
export function Roster({ state }) {
  return html`<div class="sx-body"><section class="card"><table class="pro-table pro-roster"><thead><tr><th>番</th><th></th><th>名前</th><th>位置</th><th>齢</th><th>総合</th><th>出場</th><th>点</th><th>A</th></tr></thead>
    <tbody>${state.players.map((p) => html`<tr class=${p.origin ? 'own-row' : ''}><td>${p.play.no}</td><td><${Portrait} player=${p} size=${28}/></td>
      <td>${p.name.join(' ')}${p.origin ? html` <small>${p.origin.year}年度卒${p.origin.blank ? '・ブランク' : ''}</small>` : null}</td>
      <td>${POSITION_NAMES[p.play.mainPosition]}</td><td>${ageOn(p.born, 0)}</td><td><${Ovr} p=${p}/></td><td>${p.play.season.apps}</td><td>${p.play.season.g}</td><td>${p.play.season.a}</td></tr>`)}</tbody></table></section></div>`;
}
// 先発と戦術: 2人を順にタップすると入れ替わる
export function Tactics({ state, onSetup }) {
  const { setup } = state, byId = new Map(state.players.map((p) => [p.id, p])), positions = slotPositions(setup.formation);
  const [picked, setPicked] = useState(null);
  const rest = state.players.filter((p) => !setup.starters.includes(p.id) && !setup.bench.includes(p.id));
  function tap(id) {
    if (!picked || picked === id) { setPicked(picked ? null : id); return; }
    const swap = (x) => (x === picked ? id : x === id ? picked : x);
    onSetup({ ...setup, starters: setup.starters.map(swap), bench: setup.bench.map(swap) });
    setPicked(null);
  }
  const row = (id, label, pos) => { const p = byId.get(id); return html`<button key=${id} class="pro-pick" aria-pressed=${picked === id} onClick=${() => tap(id)}>
    <b>${label}</b><span>${p.play.no} ${p.name.join(' ')}</span><small>${POSITION_NAMES[p.play.mainPosition]}${pos && positionFactor(p, pos) < .9 ? ' ⚠不慣れ' : ''}</small><${Ovr} p=${p}/></button>`; };
  return html`<div class="sx-body sx-two"><section class="card">
      <p class="muted">${picked ? '入れ替える相手をタップ' : '2人を順にタップすると入れ替わります'}</p>
      <h3>先発</h3>${setup.starters.map((id, i) => row(id, positions[i], positions[i]))}
      <h3>控え（${setup.bench.length}/${BENCH_MAX}）</h3>${setup.bench.map((id) => row(id, '控'))}
      <h3>メンバー外</h3>${rest.map((p) => row(p.id, '外'))}</section>
    <section class="card"><div class="sx-row pro-tabs"><label>陣形 <select value=${setup.formation} onChange=${(e) => { setPicked(null); onSetup(autoSetup(state.players, e.currentTarget.value, setup.tactics)); }}>
      ${Object.keys(FORMATIONS).map((f) => html`<option value=${f}>${f}</option>`)}</select></label>
      <button onClick=${() => { setPicked(null); onSetup(autoSetup(state.players, setup.formation, setup.tactics)); }}>おまかせ選出</button></div>
      <${TacticControls} value=${setup.tactics} onChange=${(tactics) => onSetup({ ...setup, tactics })}/>
      <p class="muted">試合中の交代は自動です。変更は自動で保存されます。</p></section></div>`;
}

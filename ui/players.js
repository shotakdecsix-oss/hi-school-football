import { html, useState } from './vendor/preact-htm.js';
import { AB } from '../engine/abil.js';
import { ownPlayers, primaryPosition, POSITIONS,isActivePlayer } from '../sim/players.js';

export const ABILITY_LABELS = {
  PAS: 'パス', LNG: 'ロングキック', TRP: 'トラップ', DRI: 'ドリブル', SHT: 'シュート', CRS: 'クロス', HED: 'ヘディング', TCK: 'タックル', MRK: 'マーク', SET: 'セットプレー',
  DEC: '判断力', VIS: '視野', OFF: 'オフザボール', POS: 'ポジショニング', ANT: '予測', CMP: '冷静さ', CON: '集中力', WRK: '運動量', AGG: '闘争心', LDR: '統率力',
  SPD: 'スピード', ACC: '加速', AGI: '敏捷性', STM: 'スタミナ', STR: '筋力', JMP: 'ジャンプ', BAL: 'バランス',
  GKR: '反応', GKC: 'キャッチング', GK1: '1対1', GKH: 'ハイボール処理', GKD: '配球'
};
const GROUPS = [
  ['攻撃', ['SHT', 'OFF', 'CRS']], ['技術', ['PAS', 'TRP', 'DRI', 'LNG']],
  ['守備', ['TCK', 'MRK', 'POS', 'ANT']], ['スピード', ['SPD', 'ACC', 'AGI']],
  ['パワー', ['STR', 'BAL', 'JMP', 'HED']], ['スタミナ', ['STM', 'WRK', 'AGG']]
];
const GK_GROUPS = [['反応', ['GKR']], ['捕球', ['GKC']], ['1対1', ['GK1']], ['高い球', ['GKH']], ['配球', ['GKD']], ['体力', ['STM', 'STR']]];
export function radarValues(player) {
  return (primaryPosition(player) === 'GK' ? GK_GROUPS : GROUPS).map(([label, keys]) => ({ label,
    value: keys.reduce((sum, key) => sum + player.play.ab[AB[key]], 0) / keys.length / 10 }));
}
const value = (p, key) => Math.max(1, Math.round(p.play.ab[AB[key]] / 10));
const form = p => p.play.cond.form > 0 ? '↑' : p.play.cond.form < 0 ? '↓' : '→';
const axes = [[0, -1], [.8660254, -.5], [.8660254, .5], [0, 1], [-.8660254, .5], [-.8660254, -.5]];
const points = scale => axes.map(([x, y]) => `${100 + x * 62 * scale},${88 + y * 62 * scale}`).join(' ');
export function Radar({ player }) {
  const values = radarValues(player);
  const shape = values.map(({ value }, i) => `${100 + axes[i][0] * 62 * value / 20},${88 + axes[i][1] * 62 * value / 20}`).join(' ');
  return html`<figure class="radar"><svg viewBox="0 0 200 178" role="img" aria-label=${values.map(v => `${v.label}${v.value.toFixed(1)}`).join('、')}>
    ${[.25, .5, .75, 1].map(s => html`<polygon points=${points(s)} fill="none" stroke="#e8f2e220" />`)}
    ${axes.map(([x, y]) => html`<line x1="100" y1="88" x2=${100 + x * 62} y2=${88 + y * 62} stroke="#e8f2e220" />`)}
    <polygon points=${shape} fill="#ffcf3340" stroke="#ffcf33" stroke-width="2" />
    ${values.map((v, i) => html`<text x=${100 + axes[i][0] * 88} y=${92 + axes[i][1] * 78} text-anchor="middle" fill="#e8f2e2" font-size="10">${v.label}</text>`)}
    </svg><figcaption>20段階 · ${primaryPosition(player) === 'GK' ? 'GK専用の6軸' : '能力群の平均'}</figcaption></figure>`;
}
function Bar({ label, n, text = n }) {
  return html`<div class="ability-bar"><span>${label}</span><span class="bar-track"><span style=${{ width: `${n * 5}%` }} /></span><b>${text}</b></div>`;
}
export function PlayersScreen({ state }) {
  const [squad, setSquad] = useState('全員'), [grade, setGrade] = useState('全学年');
  const [mode, setMode] = useState('状態'), [selected, setSelected] = useState(null);
  const all = ownPlayers(state);
  const filtered = all.filter(p => (squad === '全員' || p.play.squad === squad) && (grade === '全学年' || p.grade === Number(grade)));
  const player = filtered.find(p => p.id === selected) || filtered[0];
  return html`<section class="players-layout" aria-label="選手画面">
    <section class="player-list" aria-label="選手一覧">
      <div class="player-toolbar"><h2>部員 ${all.length}人</h2>${['A', 'B', '全員'].map(s => html`<button aria-pressed=${squad === s} onClick=${() => setSquad(s)}>${s}</button>`)}</div>
      <div class="player-filters"><label>学年 <select aria-label="学年で絞り込む" value=${grade} onChange=${e => setGrade(e.currentTarget.value)}><option value="全学年">全学年</option>${[1, 2, 3].map(n => html`<option value=${n}>${n}年</option>`)}</select></label>
        <button onClick=${() => setMode(mode === '状態' ? '能力' : '状態')}>表示：${mode}</button><span>${filtered.length}人</span></div>
      <div class="player-head" aria-hidden="true"><span>番号</span><span>名前</span><span>年</span><span>位置</span><span>${mode === '状態' ? '調子' : '速'}</span><span>${mode === '状態' ? '疲労' : '技／守'}</span></div>
      <div class="player-rows">${filtered.map(p => html`
        <button class=${`player-row ${player?.id === p.id ? 'selected' : ''}`} aria-pressed=${player?.id === p.id}
          aria-label=${`${p.play.no} ${p.name.join(' ')} ${p.grade}年 ${primaryPosition(p)} ${p.play.squad}チーム`} onClick=${() => setSelected(p.id)}>
          <span class="shirt-number">${p.play.no}</span><span class="player-name">${p.name.join(' ')}${!isActivePlayer(p)?'（引退）':''}</span><span>${p.grade}</span><span>${primaryPosition(p)}</span>
          ${mode === '状態' ? html`<span class="form" aria-label=${`調子${form(p)}`}>${form(p)}</span><span class="fatigue" aria-label=${`疲労${p.play.cond.fatigue}%`}><span style=${{ width: `${p.play.cond.fatigue}%` }} /></span>` :
            html`<span>${value(p, 'SPD')}</span><span class="compact-values">${value(p, 'PAS')}／${value(p, 'TCK')}</span>`}
        </button>`)}
        ${!filtered.length ? html`<p class="empty">この条件の部員はいません。</p>` : null}
      </div>
    </section>
    <section class="player-detail" aria-label="選手詳細">
      ${player ? html`
        <header class="player-profile"><span class="shirt-number large">${player.play.no}</span><div><p class="muted name-kana">${player.kana.join(' ')}</p><h2>${player.name.join(' ')}</h2><p>${player.grade}年 · ${primaryPosition(player)} · ${player.play.squad}チーム</p><p class="muted">${player.play.body.foot === 'left' ? '左' : '右'}利き · ${player.play.body.h}cm · ${player.play.body.w}kg</p></div></header>
        ${!isActivePlayer(player)?html`<p class="notice">引退済み：試合への出場と練習による成長は終了。卒業までは在学中です。</p>`:null}
        <p class="muted">疲労 ${player.play.cond.fatigue}/100 · 調子 ${form(player)} · 出場 ${player.play.season.apps}試合／${player.play.season.min}分</p>
        <div class="player-section-title">能力 <span>20段階</span></div>
        <div class="player-overview"><${Radar} player=${player} /><div class="mental-bars">${radarValues(player).map(v => html`<${Bar} label=${v.label} n=${v.value} text=${v.value.toFixed(1)} />`)}</div></div>
        <section class="position-section"><h3>ポジション適性</h3><div class="position-bars">${POSITIONS.map(p => html`<${Bar} label=${p} n=${player.play.pos[p]} />`)}</div></section>
        <details class="all-abilities"><summary>能力32項目をすべて見る</summary><div class="all-ability-grid">${Object.keys(AB).map(k => html`<div><span>${ABILITY_LABELS[k]}</span><b>${value(player, k)}</b></div>`)}</div></details>
      ` : html`<p class="empty">部員を選ぶと詳細が表示されます。</p>`}
    </section>
  </section>`;
}

import {Portrait} from './portrait.js';
import {Pager} from './coachParts.js';
import {orderedPlayers} from '../sim/coach.js';
import {baseSetup} from '../sim/friendly.js';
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
  return html`<figure class="radar"><svg viewBox="0 0 200 178" role="img" aria-label=${values.map(v => `${v.label}${Math.round(v.value)}`).join('、')}>
    ${[.25, .5, .75, 1].map(s => html`<polygon points=${points(s)} fill="none" stroke="#e8f2e220" />`)}
    ${axes.map(([x, y]) => html`<line x1="100" y1="88" x2=${100 + x * 62} y2=${88 + y * 62} stroke="#e8f2e220" />`)}
    <polygon points=${shape} fill="#ffcf3340" stroke="#ffcf33" stroke-width="2" />
    ${values.map((v, i) => html`<text x=${100 + axes[i][0] * 88} y=${92 + axes[i][1] * 78} text-anchor="middle" fill="#e8f2e2" font-size="10">${v.label}</text>`)}
    </svg><figcaption>20段階 · ${primaryPosition(player) === 'GK' ? 'GK専用の6軸' : '能力群の平均'}</figcaption></figure>`;
}
function Bar({ label, n, text = n }) {
  return html`<div class="ability-bar"><span>${label}</span><span class="bar-track"><span style=${{ width: `${n * 5}%` }} /></span><b>${text}</b></div>`;
}
export function PlayersScreen({state}) {
  const [mode,setMode]=useState('状態'),[order,setOrder]=useState('学年'),[filter,setFilter]=useState('全員'),[query,setQuery]=useState(''),[page,setPage]=useState(0),[selected,setSelected]=useState(null),[detail,setDetail]=useState('能力'),[abilityGroup,setAbilityGroup]=useState(0);
  const setup=baseSetup(state),all=ownPlayers(state),status=p=>!isActivePlayer(p)?'引退':setup.selection.slice(0,11).includes(p.id)?'先発':setup.selection.slice(11).includes(p.id)?'控え':'メンバー外';
  const players=orderedPlayers(all.filter(p=>(filter==='全員'||status(p)===filter)&&p.name.join('').includes(query.replaceAll(' ',''))),order),player=all.find(p=>p.id===selected);
  const columns=mode==='能力'?Array(6).fill(''):mode==='スタッツ'?['出場','分','評価','G','A']:['選考','調子','疲労'];
  return html`<main class="coach-screen squad-screen">${player?html`<header class="screen-tabs"><button onClick=${()=>setSelected(null)}>‹ 選手一覧</button><strong>${player.name.join(' ')} · ${player.grade}年 ${primaryPosition(player)}</strong><div class="match-tabs">${['能力','適性','スタッツ','人物'].map(t=>html`<button aria-pressed=${detail===t} onClick=${()=>setDetail(t)}>${t}</button>`)}</div></header><div class="screen-body player-focus">
    <header><${Portrait} player=${player} size=${64}/><div><strong>${player.play.no} ${player.name.join(' ')}</strong><small>${player.kana.join(' ')} · ${status(player)}</small><span>疲労${Math.round(player.play.cond.fatigue)} / 100 · 調子 ${form(player)}</span></div></header>
    ${detail==='能力'?html`<div class="focus-abilities"><${Radar} player=${player}/><div>${radarValues(player).map(v=>html`<${Bar} label=${v.label} n=${v.value} text=${Math.round(v.value)}/>`) }<button class="detail-ability-button" onClick=${()=>setDetail('詳細')}>個別能力を見る</button></div></div>`:detail==='詳細'?html`<div class="ability-groups"><div class="match-tabs">${['技術','判断・気質','身体','GK'].map((g,i)=>html`<button aria-pressed=${abilityGroup===i} onClick=${()=>setAbilityGroup(i)}>${g}</button>`)}</div><div class="individual-abilities">${Object.keys(AB).slice([0,10,20,27][abilityGroup],[10,20,27,32][abilityGroup]).map(k=>html`<${Bar} label=${ABILITY_LABELS[k]} n=${player.play.ab[AB[k]]/10} text=${Math.round(player.play.ab[AB[k]]/10)}/>` )}</div></div>`:detail==='適性'?html`<div class="focus-positions">${POSITIONS.map(pos=>html`<${Bar} label=${pos} n=${player.play.pos[pos]}/>`)}</div>`:detail==='スタッツ'?html`<div class="stat-tiles">${[['出場試合',player.play.season.apps],['出場時間',`${player.play.season.min}分`],['平均評価','未集計'],['得点',player.play.season.g],['アシスト',player.play.season.a]].map(([label,n])=>html`<article><span>${label}</span><strong>${n}</strong></article>`)}</div>`:html`<div class="person-profile"><${Portrait} player=${player} size=${120}/><div><h2>${player.name.join(' ')}</h2><p>${player.grade}年 · ${primaryPosition(player)} · ${status(player)}</p><p>${player.play.body.h}cm / ${player.play.body.w}kg · ${player.play.body.foot==='left'?'左':'右'}利き</p><p>${isActivePlayer(player)?'現役の部員':'引退済み・在学中'}</p></div></div>`}
  </div>`:html`<header class="screen-tabs"><div class="match-tabs">${['状態','能力','スタッツ'].map(t=>html`<button aria-pressed=${mode===t} onClick=${()=>setMode(t)}>${t}</button>`)}</div><span>部員${all.length}人</span><input aria-label="選手を名前で検索" value=${query} placeholder="名前で検索" onInput=${e=>{setQuery(e.currentTarget.value);setPage(0);}}/></header><div class="screen-body"><div class="squad-filters"><label>並び順<select aria-label="部員の並び順" value=${order} onChange=${e=>{setOrder(e.currentTarget.value);setPage(0);}}><option value="学年">上級生から</option><option value="位置">GK → FW</option></select></label><label>選考<select aria-label="選考で絞り込む" value=${filter} onChange=${e=>{setFilter(e.currentTarget.value);setPage(0);}}>${['全員','先発','控え','メンバー外','引退'].map(v=>html`<option>${v}</option>`)}</select></label></div><div class=${`squad-table mode-${mode}`}><div class="squad-table-head"><span>選手</span>${columns.map(c=>html`<span>${c}</span>`)}</div>${players.slice(page*3,page*3+3).map(p=>html`<button onClick=${()=>{setSelected(p.id);setDetail('能力');}}><span class="squad-identity"><${Portrait} player=${p}/><span><b>${p.play.no} ${p.name.join(' ')}</b><small>${p.grade}年 ${primaryPosition(p)}</small></span></span>${mode==='能力'?radarValues(p).map(v=>html`<span class="axis-cell"><small>${v.label}</small><b>${Math.round(v.value)}</b></span>`):mode==='スタッツ'?[p.play.season.apps,p.play.season.min,'—',p.play.season.g,p.play.season.a].map(n=>html`<b>${n}</b>`):html`<span>${status(p)}</span><span>${form(p)}</span><span><meter min="0" max="100" value=${p.play.cond.fatigue}/>${Math.round(p.play.cond.fatigue)}</span>`}</button>`)}</div><${Pager} page=${page} pages=${Math.ceil(players.length/3)} onChange=${setPage}/>${mode==='スタッツ'?html`<small>時間＝分、評価は未集計、G＝得点、A＝アシスト</small>`:null}</div>`}</main>`;
}

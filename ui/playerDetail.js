// 選手の詳細（代表を基準に J と共通）。能力の全体（レーダー＋個別の値）を1画面に出す。データは読むだけ。
import { html, useState, useEffect } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { Radar, Bar } from './players.js';
import { TraitDetails } from './traitReadout.js';
import { ABILITY_LABELS } from './abilityLabels.js';
import { traitIcons } from './playerLabel.js';
import { LineIcon } from './lineIcon.js';
import { TabRow } from './bars.js';
import { Gauge } from './proParts.js';
import { AB } from '../engine/abil.js';
import { overall } from '../sim/success/player.js';
import { abilityValues } from '../sim/playerPresentation.js';
import { POSITIONS, primaryPosition } from '../sim/players.js';

// 読み込むページ（pro.html・national.html）を変えずに専用の CSS を足す
if (globalThis.document && !document.querySelector('link[data-pd]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('./playerDetail.css', import.meta.url).href; link.dataset.pd = '';
  document.head.append(link);
}

const TABS = [['能力', 'target'], ['適性', 'instr'], ['スキル', 'trait']];
const KEYS = Object.keys(AB);
export const ABILITY_GROUPS = [['技術', KEYS.slice(0, 10)], ['判断', KEYS.slice(10, 20)], ['身体', KEYS.slice(20, 27)], ['GK', KEYS.slice(27, 32)]];

function Abilities({ player, gk, growth }) {
  const [tech, mind, body, keeper] = ABILITY_GROUPS;
  // GK は GK の能力を先に読む
  const columns = [[tech], [mind], gk ? [keeper, body] : [body, keeper]];
  return columns.map((groups) => html`<div class="pd-col" key=${groups[0][0]}>${groups.map(([name, keys]) => html`<section key=${name} aria-label=${name}><h4>${name}</h4>
    ${keys.map((k) => html`<${Bar} key=${k} label=${ABILITY_LABELS[k]} n=${player.play.ab[AB[k]] / 10} text=${Math.round(player.play.ab[AB[k]] / 10)} growth=${growth?.(k)}/>`)}</section>`)}</div>`);
}

// meta = 名前の右に並べる短い説明。tools = 大会の年・主将などの操作。vs = 重ねて比べる相手
export function PlayerDetail({ player, no, meta, tools = null, vs = null, yearOf = null, onClose = null, extraTabs = [], renderExtra = null, aptitudeExtra = null, abilityExtra = null, traitState = null, traitSource = false, ovr = null, aptitudeText = null, abilityGrowth = null, radarExtra = null, profileExtra = null, tabHelp = null, tabRequest = null }) {
  const [tab, setTab] = useState(tabRequest?.tab ?? '能力');
  useEffect(()=>{if(tabRequest) setTab(tabRequest.tab);},[tabRequest]);
  const gk = (player.play.mainPosition ?? primaryPosition(player)) === 'GK', values = abilityValues(player, gk);
  return html`<div class="nat-detail pd">
    <header><${Portrait} player=${player} size=${32}/><div class="pd-profile"><strong>${no ?? player.play.no} ${player.name.join(' ').trim()}</strong>
      <small>${meta}</small>${profileExtra}
      <span class="nat-marks">${traitIcons(player).map((t) => html`<span key=${t.id} title=${`${t.name}：${t.desc}`} aria-label=${t.name}>${t.icon}</span>`)}</span></div>
      <${Gauge} ovr=${ovr ?? overall(player)}/>${onClose ? html`<button class="nat-close" onClick=${onClose}>閉じる</button>` : null}</header>
    <div class="pd-bar">${tools ? html`<div class="pd-tools">${tools(() => setTab('能力'))}</div>` : null}
      <${TabRow} label="詳細の表示" current=${tab} onSelect=${setTab} items=${[...TABS, ...extraTabs].map(([t, icon]) => ({ id: t, label: html`<${LineIcon} name=${icon}/> ${t}` }))}>${tabHelp?.(tab)}</${TabRow}></div>
    ${tab === '能力' ? html`<div class="pd-abil"><div class="nat-radar"><${Radar} player=${player} values=${values} comparison=${vs ? abilityValues(vs, gk) : null} compact=${true}
          label=${values.map((v) => `${v.label}${Math.round(v.value)}`).join('、')}/>${vs ? html`<p class="nat-legend"><span>— ${yearOf(player)}</span><span>┅ ${yearOf(vs)}</span><${Gauge} ovr=${overall(vs)}/></p>` : null}${radarExtra}</div>
        <${Abilities} player=${player} gk=${gk} growth=${abilityGrowth}/></div>${abilityExtra}` :
      tab === '適性' ? html`<div class="nat-bars">${POSITIONS.map((pos) => html`<${Bar} key=${pos} label=${pos} n=${player.play.pos[pos]} text=${aptitudeText ? aptitudeText(pos) : player.play.pos[pos]}/>`)}</div>${aptitudeExtra}` :
      tab === 'スキル' ? (player.play.traits.length || traitSource ? html`<${TraitDetails} player=${player} state=${traitState} source=${traitSource}/>` : html`<p class="nat-why">スキルはありません。</p>`) : renderExtra?.(tab, setTab)}</div>`;
}

// 一覧の上に重ねて開く。閉じるボタンか Esc で戻る
export function PlayerDetailOverlay({ onClose, ...detail }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return html`<div class="pro-overlay" role="dialog" aria-modal="true" aria-label="選手の詳細"><section class="card nat-peek"><${PlayerDetail} ...${detail} onClose=${onClose}/></section></div>`;
}

// スタメンのカード・控えの長押しで開く詳細（試合前・戦術・試合中の共通）
export function PlayerHoldDetail({ player: p, onClose }) {
  const player = p.play.mainPosition ? p : { ...p, play: { ...p.play, mainPosition: primaryPosition(p) } }; // 高校の部員は主な位置を持たない
  const meta = [player.play.mainPosition, player.grade ? `${player.grade}年` : null, player.play.body?.h ? `${player.play.body.h}cm` : null].filter(Boolean).join(' ・ ');
  return html`<${PlayerDetailOverlay} player=${player} meta=${meta} onClose=${onClose}/>`;
}

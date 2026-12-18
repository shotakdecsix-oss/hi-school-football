import {PlayerCard,usePlayerPreview,PlayerPreviewDialog} from './playerCard.js';
// 日本代表監督モードの選手の画面（B23）: 一覧と、顔・能力・適性・スキル。高校の部品（顔・レーダー・能力の棒・スキル）を使い回す。
// 歴代カードは大会ごとに1枚。同じ人の別の大会は、年の札で切り替え・重ねて比べる。
import { html, useState } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { Radar, Bar } from './players.js';
import { TraitDetails } from './traitReadout.js';
import { ABILITY_LABELS } from './abilityLabels.js';
import { traitIcons } from './playerLabel.js';
import { LineIcon } from './lineIcon.js';
import { Gauge } from './proParts.js';
import { AB } from '../engine/abil.js';
import { overall } from '../sim/success/player.js';
import { abilityValues } from '../sim/playerPresentation.js';
import { POSITIONS } from '../sim/players.js';
import { cardById, personKey } from '../sim/national/cards.js';
import { shirtNumbers } from '../sim/national/shirt.js';
import { activeCaptain, boostOf } from '../sim/national/captain.js';
import { NationalCrest } from './nationalArt.js';

export const POS_TABS = [['GK', ['GK']], ['DF', ['CB', 'LB', 'RB']], ['MF', ['DM', 'CM', 'AM']], ['FW', ['LW', 'RW', 'FW']]];
const DETAIL = [['能力', 'target'], ['個別', 'table'], ['適性', 'instr'], ['スキル', 'trait']];
const GROUPS = ['技術', '判断', '身体', 'GK'], BOUNDS = [0, 10, 20, 27, 32];
const fullName = (p) => p.name.join(' ').trim();
const byYear = (a, b) => cardById(a.id).wc - cardById(b.id).wc;
// 同じ人の歴代カード（大会の古い順。サクセスの選手は本人だけ）
export function samePerson(players, player) {
  const card = cardById(player.id);
  return card ? players.filter((p) => cardById(p.id) && personKey(cardById(p.id)) === personKey(card)).sort(byYear) : [player];
}

// 出どころ: 歴代カードは大会の年、殿堂の写しは 高（高校）／サ（サクセス）。詳細には学校・卒業年度・能力の時点の年齢
export const originMark = (p, mode) => { const card = cardById(p.id); return card ? (mode === 'success' ? '補' : card.wc) : p.record?.from === 'hs' ? '高' : p.record?.from === 'sx' ? 'サ' : '★'; };
export function originName(p, mode) {
  const card = cardById(p.id), r = p.record;
  if (card) return mode === 'success' ? `歴代のGKで補った（${card.wc}年W杯）` : `${card.wc}年W杯`;
  if (!r?.from) return '殿堂';
  const age = Number.isInteger(r.age) ? `${r.age}歳${r.at === 'current' ? '（現在の能力）' : '（最高時）'}` : '';
  return `${r.from === 'hs' ? '高校' : 'サクセス'}${r.school ? ` ${r.school}` : ''}${Number.isInteger(r.year) ? ` ${r.year}年度卒` : ''} ${age}`.trim();
}
export function PlayerDetail({ players, player, no, onPick, actions = null, mode }) {
  const [tab, setTab] = useState('能力'), [group, setGroup] = useState(0), [other, setOther] = useState(null);
  const cards = samePerson(players, player), card = cardById(player.id);
  const vs = cards.find((p) => p.id === other && p.id !== player.id) ?? null;
  const gk = player.play.mainPosition === 'GK';
  const year = (p) => cardById(p.id)?.wc ?? '★';
  return html`<div class="nat-detail">
    <header><${Portrait} player=${player} size=${56}/><div><strong>${no ?? player.play.no} ${fullName(player)}</strong>
      <small>${player.play.mainPosition} ・ ${originName(player, mode)} ・ ${player.play.body.h}cm</small>
      <span class="nat-marks">${traitIcons(player).map((t) => html`<span key=${t.id} title=${`${t.name}：${t.desc}`} aria-label=${t.name}>${t.icon}</span>`)}</span></div>
      <${Gauge} ovr=${overall(player)}/></header>
    ${cards.length > 1 ? html`<div class="nat-years"><small>大会</small>${cards.map((p) => html`<button key=${p.id} aria-pressed=${p.id === player.id} onClick=${() => { setOther(null); onPick(p.id); }}>${year(p)}</button>`)}
      <label><small>比べる</small><select aria-label="比べる大会" value=${vs?.id ?? ''} onChange=${(e) => { setOther(e.currentTarget.value || null); setTab('能力'); }}><option value="">なし</option>${cards.filter((p) => p.id !== player.id).map((p) => html`<option key=${p.id} value=${p.id}>${year(p)}</option>`)}</select></label></div>` : null}
    ${actions}
    <div class="nat-tabs" role="tablist">${DETAIL.map(([t, icon]) => html`<button key=${t} role="tab" aria-pressed=${tab === t} onClick=${() => setTab(t)}><${LineIcon} name=${icon}/> ${t}</button>`)}</div>
    ${tab === '能力' ? html`<div class="nat-radar"><${Radar} player=${player} values=${abilityValues(player, gk)} comparison=${vs ? abilityValues(vs, gk) : null} compact=${true}
        label=${abilityValues(player, gk).map((v) => `${v.label}${Math.round(v.value)}`).join('、')}/>${vs ? html`<p class="nat-legend"><span>— ${year(player)}</span><span>┅ ${year(vs)}</span><${Gauge} ovr=${overall(vs)}/></p>` : null}</div>` :
      tab === '個別' ? html`<div class="nat-tabs">${GROUPS.map((g, i) => html`<button key=${g} aria-pressed=${group === i} onClick=${() => setGroup(i)}>${g}</button>`)}</div>
        <div class="nat-bars">${Object.keys(AB).slice(BOUNDS[group], BOUNDS[group + 1]).map((k) => html`<${Bar} key=${k} label=${ABILITY_LABELS[k]} n=${player.play.ab[AB[k]] / 10} text=${Math.round(player.play.ab[AB[k]] / 10)}/>`)}</div>` :
      tab === '適性' ? html`<div class="nat-bars">${POSITIONS.map((pos) => html`<${Bar} key=${pos} label=${pos} n=${player.play.pos[pos]}/>`)}</div>` :
      player.play.traits.length ? html`<${TraitDetails} player=${player} source=${false}/>` : html`<p class="nat-why">スキルはありません。</p>`}</div>`;
}

// 招集の画面から重ねて開く。選ぶ前に能力を見られる
export function PlayerOverlay({ players, id, numbers, onPick, onClose, actions, mode }) {
  const player = players.find((p) => p.id === id);
  return html`<div class="pro-overlay"><section class="card nat-peek"><button class="nat-close" onClick=${onClose}>閉じる</button>
    <${PlayerDetail} players=${players} player=${player} no=${numbers.get(id)} onPick=${onPick} actions=${actions?.(player)} mode=${mode}/></section></div>`;
}

// 一覧の画面。roster = いまの名簿の選手ID。歴代は人数が多いので「名簿」を先に出す
// 主将の効果の短い説明（下駄の点 → 能力の上がる割合）
export const captainEffect = (player) => `判断・冷静など+${(boostOf(player) / 10).toFixed(1)}%`;

export function PlayersView({ players, roster, captain = null, onCaptain, onBack, mode }) {
  const quick=usePlayerPreview();
  const [all, setAll] = useState(false), [tab, setTab] = useState(0), [picked, setPicked] = useState(null);
  const inRoster = new Set(roster), numbers = shirtNumbers(players.filter((p) => inRoster.has(p.id)));
  const rows = players.filter((p) => (all || inRoster.has(p.id)) && POS_TABS[tab][1].includes(p.play.mainPosition))
    .sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id));
  const player = players.find((p) => p.id === picked) ?? rows[0] ?? players.find((p) => inRoster.has(p.id));
  const leader = activeCaptain(captain, players.filter((p) => inRoster.has(p.id))), named = players.find((p) => p.id === captain);
  const captainBar = (p) => {
    const on = p.id === captain;
    return html`<div class="nat-captain"><button disabled=${!on && !inRoster.has(p.id)} aria-pressed=${on} onClick=${() => onCaptain(on ? null : p.id)}>🚩 ${on ? '主将を外す' : inRoster.has(p.id) ? '主将にする' : '招集外'}</button>
      <small title="戦う試合だけ。簡易の結果は変わりません">${captainEffect(p)}（戦う試合）</small></div>`;
  };
  return html`<div class="nat-players">
    <div class="nat-list-side"><div class="nat-player-heading"><${NationalCrest} size=${30}/><strong>代表選手</strong></div>
      <div class="nat-tabs"><button onClick=${onBack} aria-label="戻る">◀ 戻る</button><button aria-pressed=${!all} onClick=${() => setAll(false)}>名簿</button><button aria-pressed=${all} onClick=${() => setAll(true)}>全員</button></div>
      <div class="nat-tabs" role="tablist">${POS_TABS.map(([label], i) => html`<button key=${label} role="tab" aria-pressed=${tab === i} onClick=${() => { setTab(i); setPicked(null); }}>${label}</button>`)}</div>
      <small class="nat-why" role="status">🚩 ${leader ? `主将 ${fullName(leader)}` : named ? `主将なし（${fullName(named)}は招集外）` : '主将なし'}</small>
      <div class="nat-list">${rows.map((p) => html`<button key=${p.id} class="nat-prow" ...${quick.bind(p,{number:numbers.get(p.id)??p.play.no,level:(overall(p)/10).toFixed(1)})} aria-pressed=${p.id === player.id} onClick=${() => setPicked(p.id)}><${PlayerCard} player=${p} number=${numbers.get(p.id)??p.play.no} level=${(overall(p)/10).toFixed(1)} compact=${true} formGauge=${true}/>${p.id===captain?html`<span>🚩</span>`:null}<small title=${originName(p, mode)}>${originMark(p, mode)}</small></button>`)}</div></div>
    <div class="nat-detail-side"><${PlayerDetail} players=${players} player=${player} no=${numbers.get(player.id)} onPick=${setPicked} actions=${captainBar(player)} mode=${mode}/></div><${PlayerPreviewDialog} preview=${quick.preview} onClose=${quick.close}/></div>`;
}

// タイトル・主人公の作成・入団オファー。
import { html, useState } from './vendor/preact-htm.js';
import { HERO_POSITIONS, overall } from '../sim/success/player.js';
import { ROLES } from '../sim/success/consts.js';
import { Portrait } from './portrait.js';
import { SuccessHeading, SuccessIcon } from './successIcons.js';
import { POSITION_NAMES, LEVEL_NAMES, STYLE_TEXT, FROM_NAMES, ability, where } from './successText.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { AB } from '../engine/abil.js';
import { roleAbilityKeys } from '../sim/players.js';
import { heroAge } from '../sim/success/week.js';

export function Title({ latest, legacy = [], onContinue, onNew, onSaves }) {
  return html`<section class="title-screen"><div><span class="eyebrow">SUCCESS MODE</span><h1>専属コーチ</h1>
    <p>プロ入りした選手を、パーソナルコーチとして1シーズン支えます。練習を決め、個人指示を出し、監督の信頼を勝ち取ろう。</p></div>
    <div class="title-actions">
      <button class="primary" disabled=${!latest} onClick=${onContinue}>${latest === undefined ? '確認中…' : latest ? `続きから（${latest.state.hero.name.join(' ')}・${where(latest.state)}）` : '続きのセーブはありません'}</button>
      ${legacy.length ? html`<p class="inline-notice" role="alert">使えない旧版のセーブがあります（${legacy.map((e) => e.newer ? '新しい版' : `版${e.schema}`).join('・')}）。「セーブを読み込む」の一覧から削除できます。</p>` : null}
      ${latest?.recovered ? html`<p class="inline-notice">最新の自動保存が読めないため、1つ前の自動保存です。</p>` : null}
      <button onClick=${onNew}>はじめから</button><button onClick=${onSaves}>セーブを読み込む</button>
      <a href="game.html">高校モードへ</a></div></section>`;
}
export function Create({ hasSave, onStart, onBack, onAlumni }) {
  const [family, setFamily] = useState(''), [given, setGiven] = useState(''), [position, setPosition] = useState('');
  const half = !!family.trim() !== !!given.trim();
  return html`<div class="sx-body"><form class="card sx-form" onSubmit=${(e) => { e.preventDefault(); if (half) return;
      onStart({ ...(family.trim() ? { name: [family.trim(), given.trim()] } : {}), ...(position ? { position } : {}) }); }}>
    <h2>高卒ルーキーをつくる</h2>
    <label>姓<input value=${family} maxlength="12" placeholder="おまかせ" onInput=${(e) => setFamily(e.currentTarget.value)}/></label>
    <label>名<input value=${given} maxlength="12" placeholder="おまかせ" onInput=${(e) => setGiven(e.currentTarget.value)}/></label>
    <label>ポジション<select value=${position} onChange=${(e) => setPosition(e.currentTarget.value)}><option value="">おまかせ</option>
      ${HERO_POSITIONS.map((p) => html`<option value=${p}>${p}（${POSITION_NAMES[p]}）</option>`)}</select></label>
    ${half ? html`<p class="inline-notice">姓と名は両方入れるか、両方空にしてください。</p>` : null}
    ${hasSave ? html`<p class="muted">新しく始めると自動保存は順に上書きされます。残したいキャリアは先に手動枠へ保存してください。</p>` : null}
    <div class="sx-row"><button type="button" onClick=${onBack}>戻る</button><button class="primary" disabled=${half}>入団オファーを見る</button></div>
    <button type="button" onClick=${onAlumni}>高校モードの卒業生から選ぶ</button></form></div>`;
}
export function OfferCard({ offer, category, record, selected, onSelect }) {
  return html`<button class="card sx-offer" aria-pressed=${selected} onClick=${onSelect}>
    <span class="eyebrow"><${SuccessIcon} name="team"/>${LEVEL_NAMES[offer.level]}${category ? `・${category}` : ''}${record ? '・記録の入団先' : ''}</span>
    <strong>${offer.club}</strong>
    <span>期待される立場：${ROLES[offer.role].name}</span>
    <span>クラブの強さ ${ability(offer.strength)}</span><span>監督：${STYLE_TEXT[offer.style]}</span>
  </button>`;
}
export function Offers({ state, onJoin }) {
  const again = state.season > 1; // 契約満了で退団したあとの入団オファー
  const hero = state.hero, role = hero.play.mainPosition;
  const [chosen, setChosen] = useState(null);
  return html`<div class="sx-body sx-offers sx-offer-screen">
    <section class="card sx-hero"><${Portrait} player=${hero} size=${64}/><div><h2>${hero.name.join(' ')}</h2>
      <p>${heroAge(hero, state.clock.day)}歳 ・ ${POSITION_NAMES[role]} ・ 総合 <span class=${abilityValueClass(overall(hero) / 10)}>${ability(overall(hero))}</span></p>
      ${hero.origin ? html`<p class="muted">出身：${hero.origin.school}（${hero.origin.year}年度卒・${FROM_NAMES[hero.origin.from]}）</p>` : null}</div>
      <dl class="sx-abil">${roleAbilityKeys(role).map((k) => html`<div><dt>${ABILITY_LABELS[k]}</dt><dd class=${abilityValueClass(hero.play.ab[AB[k]] / 10)}>${ability(hero.play.ab[AB[k]])}</dd></div>`)}</dl></section>
    <section class="card"><${SuccessHeading} icon="transfer">入団オファー<//>
    ${again ? html`<p class="muted">契約が満了し、${state.club.name}を退団しました。新しいクラブを選びます。</p>` : null}
    <div class="sx-cards">${state.offers.map((o) => html`<${OfferCard} key=${o.id} offer=${o} record=${!again && o.club === hero.origin?.club} selected=${chosen === o.id} onSelect=${() => setChosen(o.id)}/>`)}</div>
    <div class="sx-row"><button class="primary" disabled=${!chosen} onClick=${() => onJoin(chosen)}>このクラブに入団する</button></div></section></div>`;
}

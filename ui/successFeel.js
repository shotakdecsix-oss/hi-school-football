import {playEffect} from './sound.js';
// 手応えと「引き」の表示（パワプロ基準レビュー 上位1・2）。表示だけで、状態も保存も変えない。
// ゲージは hero.bank（次の 0.1 までの貯まり。1,000,000 で満タン）の週の前後を比べる。
import { html, useState, useEffect } from './vendor/preact-htm.js';
import { AB } from '../engine/abil.js';
import { SCENES } from '../sim/success/scenes.js';
import { GAUGE_MAX, LEARN_MAX, LV_GAUGE, LV_MAX } from '../sim/success/consts.js';
import { sparkHit, traitLevel } from '../sim/success/practice.js';
import { injured, INJURIES } from '../sim/injuries.js';
import { ABILITY_LABELS, abilityValueClass } from './abilityLabels.js';
import { Portrait } from './portrait.js';
import { teamKit } from '../data/kits.js';
import { clubKits } from '../sim/success/kits.js';
import { ability, gaugeText, traitName, levelEffect } from './successText.js';

export const BANK_FULL = 1000000;
const SHOWN = 5;
const KEYS = Object.keys(AB);
const nameOf = (k) => ABILITY_LABELS[KEYS[k]];

// 週の画面で選んだ能力（結果で先に並べるためだけ。保存しない）
let lastPick = null;
export const rememberPick = (pick) => { lastPick = pick; };

// 週の前後の主人公と、週の成長（[能力, 前, 後]）から、能力ごとの進みとスキルゲージの進みを作る。
// 週の後の能力は gains から取る（キャンプ最終週は、このあとの飛躍の抽選で能力がさらに上がるため）。
export function weekFeel(before, after, gains, day, seed, scene) {
  const changed = new Map(gains.map(([k, , b]) => [k, b]));
  const rows = [];
  for (let k = 0; k < before.bank.length; k++) {
    if (!nameOf(k) || KEYS[k].startsWith('GK')) continue;
    const a = before.play.ab[k], b = changed.get(k) ?? a;
    const moved = (b - a) * BANK_FULL + after.bank[k] - before.bank[k];
    if (moved <= 0) continue;
    rows.push({ k, name: nameOf(k), before: a, value: b, from: b > a ? 0 : before.bank[k] / BANK_FULL, to: after.bank[k] / BANK_FULL,
      moved, step: Math.floor(b / 10) > Math.floor(a / 10) });
  }
  rows.sort((x, y) => (y.value - y.before) - (x.value - x.before) || y.moved - x.moved);
  // スキル: from・to は実数（数字の表示は gaugeText）。今週練習したスキルは、進まなくても出す。ひらめきは回数から分かる
  const drilled = (after.traitDrills ?? 0) > (before.traitDrills ?? 0), traits = [];
  for (const id of new Set([...Object.keys(after.gauge), ...(drilled && !after.play.traits.includes(scene) ? [scene] : [])])) {
    const old = before.gauge[id] ?? 0, n = after.gauge[id] ?? 0;
    if (n > old || drilled && id === scene) traits.push({ id, from: old, to: n });
  }
  // 習得済みのスキルのレベルのゲージ（この週にレベルが上がったぶんは、レポートの一言で出す）
  for (const id of before.play.traits) {
    const lv = traitLevel(after, id);
    if (lv !== traitLevel(before, id) || !LV_GAUGE[lv - 1]) continue;
    const old = before.lvGauge?.[id] ?? 0, n = after.lvGauge?.[id] ?? 0;
    if (n > old || drilled && id === scene) traits.push({ id, from: old, to: n, lv, max: LV_GAUGE[lv - 1] });
  }
  const spark = drilled && sparkHit(seed, after.traitDrills) ? scene : null;
  const hurt = injured(after, day) ? INJURIES[after.play.cond.injury.kind].name : null;
  const miss = drilled && !spark ? scene : null;
  // 選んだ能力 → 練習した能力（重みの順）
  const picked = lastPick && lastPick.scene === scene ? lastPick.ability : null;
  const focus = [...new Set([picked, ...Object.entries(SCENES[scene]?.weights ?? {}).sort((a, b) => b[1] - a[1]).map(([k]) => k)].filter(Boolean))].map((k) => AB[k]);
  return { rows, traits, hurt, spark, miss, focus, fatigue: [before.play.cond.fatigue, after.play.cond.fatigue] };
}
// 次の 0.1 までの残り（%）。表示は 1〜100
export const remain = (frac) => Math.max(1, 100 - Math.floor(frac * 100));

const Bar = ({ from, to, label }) => html`<i class="sx-fbar" role="meter" aria-label=${label} aria-valuenow=${Math.floor(to * 100)} aria-valuemin="0" aria-valuemax="100">
  <b style=${{ width: `${from * 100}%` }}></b><em style=${{ left: `${from * 100}%`, width: `${Math.max(0, to - from) * 100}%` }}></em></i>`;

export function Feel({ feel }) {
  useEffect(()=>{if(feel.rows.some(r=>r.step))playEffect('level');},[feel]);
  const steps = feel.rows.filter((r) => r.step);
  const first = feel.focus.map((k) => feel.rows.find((r) => r.k === k)).filter(Boolean), rows = first.length ? first : feel.rows.slice(0, SHOWN);
  const rest = feel.rows.filter((r) => !rows.includes(r));
  return html`<div class="sx-feel">
    ${feel.spark ? html`<p class="sx-step sx-spark"><span>ひらめき！</span> ${SCENES[feel.spark].name}の感覚を大きくつかんだ</p>` : null}
    ${feel.miss ? html`<p class="muted">今週はひらめきなし（${SCENES[feel.miss].name}のスキル練習）</p>` : null}
    ${steps.map((r) => html`<p class="sx-step" key=${r.k}><span>能力アップ！</span> ${r.name}
      <span class=${abilityValueClass(r.before / 10)}>${ability(r.before)}</span> → <b class=${abilityValueClass(r.value / 10)}>${ability(r.value)}</b></p>`)}
    ${rows.length ? html`<ul>${rows.map((r) => html`<li key=${r.k} class=${r.value > r.before ? 'up' : ''}>
        <span>${r.name}</span><b class=${abilityValueClass(r.value / 10)}>${ability(r.value)}</b>
        <${Bar} from=${r.from} to=${r.to} label=${`${r.name}の次の数値まで`}/>
        <small>${r.value > r.before ? `↑ ${ability(r.before)}から` : `次の数値まで あと${remain(r.to)}%`}</small></li>`)}</ul>
      ` :
      html`<p class="muted">${feel.hurt ? `${feel.hurt}で離脱中のため、能力の前進はありません。` : '今週は能力の前進がありませんでした。'}</p>`}
    ${rest.length ? html`<p class="muted sx-feel-rest">ほか${rest.length}項目も前進${rest.some((r) => r.value > r.before) ? `（${rest.filter((r) => r.value > r.before).map((r) => `${r.name}↑`).join('・')}）` : ''}</p>` : null}
    <p class="sx-feel-fatigue">疲労 ${feel.fatigue[0]} → ${feel.fatigue[1]}</p>
    ${feel.traits.length ? html`<ul>${feel.traits.map((t) => html`<li key=${t.id} class="trait">
        <span>${SCENES[t.id].name}</span><b>${t.lv ? `Lv${t.lv}` : 'スキル'}</b>
        <${Bar} from=${t.from / (t.max ?? GAUGE_MAX)} to=${t.to / (t.max ?? GAUGE_MAX)} label=${`${SCENES[t.id].name}の${t.lv ? 'レベル' : '習得'}ゲージ`}/>
        <small>${gaugeText(t.to)}/${t.max ?? GAUGE_MAX}</small></li>`)}</ul>` : null}
  </div>`;
}

// 発表の型: 伏せたカード（溜め）→ 光って発表。タップで溜めを飛ばせる。結果は決まっていて、見せ方だけ。
const CHARGE_MS = 1800, GUARD_MS = 450; // 開いた直後は閉じられない（溜めを飛ばすタップの続きで、発表まで飛ばないように）
function Card({ card, hero, kit, onNext, last, skipLabel, onSkip }) {
  const [open, setOpen] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOpen(true), CHARGE_MS); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!open) return undefined; const t = setTimeout(() => setReady(true), GUARD_MS); return () => clearTimeout(t); }, [open]);
  const tone = !open ? 'charge' : card.tone;
  return html`<div class=${`sx-reveal ${tone}`} role="dialog" aria-modal="true" aria-label=${card.title} onClick=${() => setOpen(true)}>
    <div class="sx-reveal-card">
      <${Portrait} player=${card.player || hero} size=${72} mood=${open ? card.mood : 0} kit=${card.shirt ?? kit}/>
      ${!open ? html`<p class="eyebrow">${card.title}</p><h2>${card.lead}</h2><p class="sx-dots" aria-hidden="true"><i></i><i></i><i></i></p>
        <button key="skip" onClick=${() => setOpen(true)}>すぐ見る</button>` :
        html`<div class="sx-reveal-body" aria-live="assertive"><p class="eyebrow">${card.title}</p><h2>${card.head}</h2>${card.body}</div>
          <button key="next" class="primary" disabled=${!ready} onClick=${(e) => { e.stopPropagation(); onNext(); }}>${last ? '結果を見る' : '次の発表へ'}</button>`}
      ${skipLabel ? html`<button key="all" class="sx-reveal-all" onClick=${(e) => { e.stopPropagation(); onSkip(); }}>${skipLabel}</button>` : null}
    </div></div>`;
}
// cards を順に見せて、終わったら children を出す（先に結果が見えないように、下の画面は出さない）
export function Reveal({ cards, hero, kit, children, skipLabel }) {
  const [at, setAt] = useState(0);
  if (at >= cards.length) return children;
  return html`<${Card} key=${at} card=${cards[at]} hero=${hero} kit=${kit} last=${at === cards.length - 1} skipLabel=${skipLabel} onSkip=${() => setAt(cards.length)} onNext=${() => setAt(at + 1)}/>`;
}
// スキルの発現のカード。count は習得後の数
export const traitCards = (learned, count) => learned.map((id, i) => ({ mood: 2, tone: 'trait', title: 'スキルの発現', lead: '体が、何かをつかみかけている…',
  head: SCENES[id].name, body: html`<p>スキルを習得しました（${count - learned.length + i + 1}/${LEARN_MAX}）</p>` }));
export const levelCards = (leveled = []) => leveled.map(({ id, lv }) => ({
  mood: 2, tone: lv === LV_MAX ? 'gold' : 'trait', title: 'スキルのレベルアップ', lead: '積み重ねた練習が実を結ぶ…',
  head: traitName(id, lv), body: html`<p>Lv${lv - 1} → Lv${lv}</p><p>試合の加点：${levelEffect(id, lv)}</p>`,
}));
export const LevelUps = ({ leveled = [] }) => leveled.map(({ id, lv }) => html`
  <p class="sx-learned" key=${id}>スキルがレベルアップ！ ${traitName(id, lv)} Lv${lv}（${levelEffect(id, lv)}）</p>`);
// キャンプ最終日の飛躍の抽選のカード。見込みは％を出さない（B59）
export function breakCard(camp) {
  const top = [...camp.gains].sort((a, b) => (b[2] - b[1]) - (a[2] - a[1])).slice(0, 3);
  const list = top.length ? html`<ul class="sx-parts">${top.map(([k, a, b]) => html`<li key=${k}>${nameOf(k)} ${ability(a)} → <b class=${abilityValueClass(b / 10)}>${ability(b)}</b></li>`)}</ul>` : null;
  return { title: 'キャンプの成果', lead: camp.chance >= 35 ? '手応えは十分。結果は…' : camp.chance >= 20 ? 'やれることはやった。結果は…' : '厳しいかもしれない。結果は…',
    mood: camp.success ? 2 : 0, tone: camp.success ? 'gold' : 'plain', head: camp.success ? '飛躍！' : '飛躍には届かず',
    body: camp.success ? html`<p class="sx-reveal-ovr">総合力 ${ability(camp.ovr[0])} → <b>${ability(camp.ovr[1])}</b></p>${list}` :
      html`<p>手応えは残りました。</p>${list}` };
}
// 発表のカードの絵に着せる主人公のクラブのユニフォーム
export const heroKit = (state) => teamKit(clubKits(state, state.club.name)[0], state.hero.play.mainPosition === 'GK');

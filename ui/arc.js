import {GuideMessage} from './guide.js';
// B79-A4 続きもの（高校）の画面。表示データは sim/arcView.js。会話のポップアップ（ui/talk.js）と同じ形にそろえる。
import { html, useEffect, useMemo, useRef } from './vendor/preact-htm.js';
import {Portrait} from './portrait.js';
import {schoolPortraitKit} from './schoolPortraitKit.js';
import { LineIcon } from './lineIcon.js';
import { ARC } from '../sim/arc.js';
import { arcScene, arcProgress, arcDayLabel } from '../sim/arcView.js';
import { TRAITS } from '../data/traits.js';

const traitName = id => TRAITS.find(t => t.id === id)?.name ?? id;

// 話数のゲージ ●●○（done＝済んだ話、cur＝いまの話）。
export function ArcDots({ done, cur = 0 }) {
  return html`<span class="arc-dots" role="img" aria-label=${`全${ARC.episodes}話のうち${done + cur}話目`}>${Array.from({ length: ARC.episodes }, (_, i) =>
    html`<i class=${i < done ? 'on' : i < done + cur ? 'cur' : ''}></i>`)}</span>`;
}
function Faces({ a, b, size, state }) { // state を渡す場面（届いた話）は自校のユニフォーム
  return html`<span class="arc-faces"><${Portrait} player=${a} size=${size} kit=${state ? schoolPortraitKit(state, a) : undefined}/>${b ? html`<${Portrait} player=${b} size=${Math.round(size * .8)} kit=${state ? schoolPortraitKit(state, b) : undefined}/>` : html`<span class="arc-coach" aria-label="監督"><${LineIcon} name="player"/></span>`}</span>`;
}
const who = v => v.b ? `${v.a.name[0]}と${v.b.name[0]}先輩` : `${v.a.name.join('')}と監督`;

export function ArcHelp() {
  return html`<details class="home-q arc-q"><summary aria-label="続きものの説明"><span aria-hidden="true">？</span></summary><div class="home-q-body">
    <${GuideMessage}><p>同じ2人の話が3回続きます。次の話は2〜4週間後に届きますよ。</p>
    <p>3話目を良い形で終えると、スキルを得ることがあります（先輩と後輩＝先輩のスキル、壁を越える＝練習してきたスキル）。</p>
    <p>選び方で2話目・3話目の流れが変わります。相手の性格との相性で、うまくいきやすさが変わります。</p>
    <p>3日以内に応じないと、その続きものは終わります。</p><//></div></details>`;
}

// 届いた話（場面）。結果を出したら「閉じる」だけにする。
export function ArcPopup({ state, notice, result, busy, error, onChoose, onLater, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const view = useMemo(() => result ? null : arcScene(state, notice), [state, notice, result]);
  if (!result && !view) return null;
  const v = result ?? view, close = result ? onClose : onLater;
  const traitIcon = result?.trait ? html`<span class="arc-trait"><${LineIcon} name="trait"/><b>${traitName(result.trait)}</b></span>` : null;
  return html`<dialog ref=${dialog} class="talk-popup arc-popup" aria-label="続きもの" onCancel=${e => { e.preventDefault(); if (!busy) close(); }}>
    <div class="talk-head arc-head"><${Faces} a=${v.a} b=${v.b} size=${48} state=${state}/>
      <div><strong><${LineIcon} name="story"/> ${v.title}</strong><small>${who(v)}${view ? ` · あと${view.days}日` : ''}</small></div>
      <${ArcDots} done=${result ? v.ep : v.ep - 1} cur=${result ? 0 : 1}/><${ArcHelp}/></div>
    ${result ? html`<p class="talk-result"><b>${result.choiceLabel}</b> ${result.text}</p>
      ${result.fit ? html`<p class="talk-note">${result.fit}</p>` : null}
      ${result.final ? html`<p class=${`arc-ending ${result.ok ? 'ok' : 'ng'}`}>${result.ending}</p>${result.reward ? html`<p class="arc-reward">${traitIcon}<span>${result.reward}</span></p>` : null}` : html`<p class="talk-note arc-next">次の話は2〜4週間後</p>`}
      <div class="talk-actions"><button autofocus disabled=${busy} onClick=${onClose}>閉じる</button></div>`
    : html`<p class="talk-line">${view.text}</p>
      <div class="talk-choices">${view.choices.map(c => html`<button key=${c.id} disabled=${busy} onClick=${() => onChoose(c.id)}><span>${c.label}</span></button>`)}</div>
      ${error ? html`<p class="talk-error" role="alert">${error}</p>` : null}
      <div class="talk-actions"><button autofocus disabled=${busy} onClick=${onLater}>あとで</button></div>`}
  </dialog>`;
}

// 進行中の続きもの（ホームの「今日の一人」・選手詳細の「人物」）。届いていれば「聞く」、まだなら次の話の頃。
export function ArcProgressList({ state, playerId = null, busy, onOpen }) {
  const list = useMemo(() => arcProgress(state, playerId), [state, playerId]);
  if (!list.length) return null;
  return html`<ul class="arc-list" aria-label="続きもの">${list.map(r => html`<li key=${r.key}>
    <${Faces} a=${r.a} b=${r.b} size=${26}/><span class="arc-who"><b>${r.title}</b><small>${r.a.name[0]}${r.b ? `・${r.b.name[0]}` : ''}</small></span>
    <${ArcDots} done=${r.done} cur=${r.notice ? 1 : 0}/>
    ${r.notice && onOpen ? html`<button disabled=${busy} onClick=${() => onOpen(r.notice)}>聞く</button>` : html`<small class="arc-when">${r.notice ? '届いています' : `次 ${arcDayLabel(r.next)}頃`}</small>`}
  </li>`)}</ul>`;
}

// ニュースの「続きもの 結末」（sim/arcView.js arcEnding）。
export function ArcEndingReport({ ending }) {
  const e = ending;
  return html`<div class="arc-end"><${Faces} a=${e.a} b=${e.b} size=${44}/>
    <div><b>${e.title}</b> <${ArcDots} done=${ARC.episodes}/><p>${e.ok ? (e.trait ? '3話を良い形で終えた。' : '3話を良い形で終えた（今回はスキルは増えなかった）。') : '3話を終えた。今回は実らなかった。'}</p>
      ${e.trait ? html`<p class="arc-reward"><span class="arc-trait"><${LineIcon} name="trait"/><b>${traitName(e.trait)}</b></span><span>${e.b ? `${e.b.name[0]}先輩から受け継いだ` : '積み重ねた練習から身につけた'}</span></p>` : null}</div></div>`;
}

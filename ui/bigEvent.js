// 一大イベント（兆し）の画面。予兆 → 関わり方を選ぶ → 溜め → 結果。表示データと判定は sim/bigEvent.js。成功率などの数値は出さない。
import { html, useEffect, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { schoolPortraitKit } from './schoolPortraitKit.js';
import { ABILITY_LABELS } from './abilityLabels.js';
import { LineIcon } from './lineIcon.js';
import { AB } from '../engine/abil.js';
import { personalityNote } from '../sim/personality.js';
import { primaryPosition } from '../sim/players.js';
import { bigEventView, themeOf } from '../sim/bigEvent.js';

export const SUSPENSE_MS = 2600;
const STAMP = { great: '大成功!!', good: '成功！', wall: '壁にぶつかった' };
const KEYS = Object.keys(AB);
const abilityName = k => ABILITY_LABELS[KEYS.find(n => AB[n] === k)];
const Bits = ({ n, cls }) => html`<span class=${cls} aria-hidden="true">${Array.from({ length: n }, (_, i) =>
  html`<i style=${{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 11) * -.23}s`, animationDuration: `${1.6 + (i % 5) * .35}s`, '--c': i % 6 }}></i>`)}</span>`;

// result は respondToBigEvent の result。選んだあとは notice が完了しているので、表示は result から作る。
export function BigEventDialog({ state, notice, result, busy, error, onChoose, onLater, onClose }) {
  const dialog = useRef(null), [revealed, setRevealed] = useState(false);
  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setRevealed(true), SUSPENSE_MS);
    return () => clearTimeout(timer);
  }, [result]);
  const view = useMemo(() => result ? null : bigEventView(state, notice), [state, notice, result]);
  if (!result && !view) return null;
  const player = result?.player ?? view.player, title = result?.title ?? view.title;
  const phase = !result ? 'omen' : !revealed ? 'wait' : `result ${result.outcome}`;
  const note = personalityNote(player);
  const close = () => { if (busy) return; if (!result) onLater(); else if (revealed) onClose(); else setRevealed(true); };
  return html`<dialog ref=${dialog} class=${`big-event ${phase}`} aria-label=${`兆し ${title}`} onCancel=${e => { e.preventDefault(); close(); }}>
    <span class="big-rays" aria-hidden="true"></span>
    ${phase.endsWith('great') ? html`<${Bits} n=${60} cls="big-confetti"/>` : phase.endsWith('wall') ? html`<${Bits} n=${40} cls="big-rain"/>` : html`<${Bits} n=${18} cls="big-sparks"/>`}
    <div class="big-stage">
      <figure class="big-hero"><span class="big-ring" aria-hidden="true"></span>
        <${Portrait} player=${player} size=${190} mood=${phase.endsWith('great') || phase.endsWith('good') ? 2 : phase.endsWith('wall') ? -1 : 0} kit=${schoolPortraitKit(state, player)}/>
        <figcaption><b>${player.name.join(' ')}</b><small>${player.grade}年・${primaryPosition(player)}</small></figcaption></figure>
      <div class="big-body">
        <header><span class="big-kicker">${result ? '結果' : '兆し'}</span><h2>${title}</h2></header>
        ${phase === 'omen' ? html`<p class="big-omen">${view.omen}</p>
          <p class="big-person"><b>性格: ${note.name}</b> ${note.note}</p>
          <div class="big-choices">${view.choices.map((c, i) => html`<button key=${c.id} style=${{ '--i': i }} disabled=${busy} onClick=${() => onChoose(c.id)}>${c.label}</button>`)}</div>
          ${error ? html`<p class="talk-error" role="alert">${error}</p>` : null}
          <div class="big-foot"><small>あと${view.days}日</small><button class="big-later" autofocus disabled=${busy} onClick=${onLater}>あとで</button></div>`
        : phase === 'wait' ? html`<p class="big-chosen">${result.choiceLabel}</p><p class="big-dots" role="status">どうなる…<i></i><i></i><i></i></p>
          <div class="big-foot"><small></small><button class="big-later" autofocus onClick=${() => setRevealed(true)}>すぐ見る</button></div>`
        : html`<p class="big-stamp" role="status">${STAMP[result.outcome]}</p><p class="big-text">${result.text}</p>
          <ul class="big-gains">
            ${result.trait ? html`<li class="big-trait"><${LineIcon} name="trait"/><span><small>特性を習得</small><b>${result.trait.name}</b></span></li>` : null}
            ${result.gains.map(([k, n], i) => html`<li key=${k} style=${{ '--i': i }}>${abilityName(k)} <b>+${(n / 10).toFixed(1)}</b></li>`)}
            ${result.outcome === 'wall' ? html`<li class="big-down">しばらく調子を落としそうだ（能力は下がらない）</li>` : null}
          </ul>
          <p class="big-fit">${result.fit > 0 ? '性格に合った関わり方だった。' : result.fit < 0 ? '性格には合わなかったようだ。' : '性格との相性はふつうだった。'}</p>
          <div class="big-foot"><small></small><button class="big-later" autofocus disabled=${busy} onClick=${onClose}>閉じる</button></div>`}
      </div>
    </div>
  </dialog>`;
}

export const bigTitle = notice => themeOf(notice.params.theme)?.title ?? '兆し';

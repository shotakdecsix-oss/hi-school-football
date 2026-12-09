// B22-3 部員との交流の画面（高校監督モード）。表示データは sim/talkView.js。
import { html, useEffect, useMemo, useRef } from './vendor/preact-htm.js';
import { Portrait } from './portrait.js';
import { PlayerLabel } from './playerLabel.js';
import { LineIcon } from './lineIcon.js';
import { talkView, peekView, openTalks, talkHistory, talkDayLabel, TOPIC_LABELS } from '../sim/talkView.js';

// 通知と会話。誕生日と同じ形（顔・名前・学年・台詞・応じ方・あとで）。結果を出したら「閉じる」だけにする。
export function TalkPopup({ state, notice, result, busy, error, onChoose, onLater, onClose }) {
  const dialog = useRef(null), player = state.persons[notice.params.player];
  useEffect(() => { dialog.current.showModal(); }, []);
  const view = useMemo(() => result ? null : talkView(state, notice), [state, notice, result]);
  if (!result && !view) return null;
  const close = result ? onClose : onLater;
  return html`<dialog ref=${dialog} class="talk-popup" aria-label="部員の話" onCancel=${e => { e.preventDefault(); if (!busy) close(); }}>
    <div class="talk-head"><${Portrait} player=${player} size=${56}/>
      <div><strong><${PlayerLabel} player=${player} grade=${true}/></strong><small>${TOPIC_LABELS[notice.params.topic]}${view?` · あと${view.days}日で自動で閉じます`:''}</small></div></div>
    ${result ? html`<p class="talk-result"><b>${result.choiceLabel}</b> ${result.text}</p>${result.note ? html`<p class="talk-note">${result.note}</p>` : null}
      <div class="talk-actions"><button disabled=${busy} onClick=${onClose}>閉じる</button></div>`
    : html`<p class="talk-line">${view.text}</p>
      <div class="talk-choices">${view.choices.map(c => html`<button key=${c.id} disabled=${busy || c.disabled} onClick=${() => onChoose(c.id)}>
        <span>${c.label}</span>${c.note ? html`<small>${c.note}</small>` : null}</button>`)}</div>
      ${error ? html`<p class="talk-error" role="alert">${error}</p>` : null}
      <div class="talk-actions"><button disabled=${busy} onClick=${onLater}>あとで</button></div>`}
  </dialog>`;
}

// ホームの「部員の様子」。届いている相談（あとでにしたもの）と、練習のある日の会話の覗き見。
export function TalkHomeCard({ state, busy, seen, onJoin, onSeen, onOpen }) {
  const peek = useMemo(() => peekView(state), [state]), talks = useMemo(() => openTalks(state), [state]);
  const showPeek = peek && !seen.includes(peek.key);
  if (!showPeek && !talks.length) return null;
  const first = talks[0], line = showPeek ? peek.lines[0] : null;
  return html`<section class="club-talk home-card" aria-label="今日の一人"><header><span class="home-eyebrow"><${LineIcon} name="talk"/>今日の一人</span></header>
    ${first ? (() => { const p = state.persons[first.params.player]; return html`<div class="talk-pending" key=${first.id}><${Portrait} player=${p} size=${28}/><span class="talk-who"><b>${p.name.join('')}</b><small>${TOPIC_LABELS[first.params.topic]}${talks.length > 1 ? ` ほか${talks.length - 1}件` : ''}</small></span>
        <button disabled=${busy} onClick=${() => onOpen(first.id)}>聞く</button></div>`; })() : null}
    ${showPeek ? html`<div class="talk-peek"><p><${Portrait} player=${line.who} size=${24}/><span><b>${line.who.name.join('')}</b>「${line.text}」</span></p>
      <div class="talk-peek-actions">${peek.canJoin ? html`<button disabled=${busy} onClick=${() => onJoin(peek)}>間に入る</button>` : html`<small>今日は間に入れません</small>`}
        <button disabled=${busy} onClick=${() => onSeen(peek.key)}>見守る</button></div></div>` : null}
  </section>`;
}

// 選手詳細「人物」：直近6件。
export function TalkHistory({ player }) {
  const list = talkHistory(player);
  return html`<section class="talk-history" aria-label="会話の履歴"><h3>最近の会話</h3>${list.length
    ? html`<ul>${list.map(h => html`<li><time>${talkDayLabel(h.day)}</time> ${h.topic} → ${h.choice}</li>`)}</ul>` : html`<p>まだ会話はありません。</p>`}</section>`;
}

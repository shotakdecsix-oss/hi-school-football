// 大会の表示に必要な対戦と名前を受け取り、自チームの山を表示する。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';

export function bracketPath(rounds, own) {
  let follow = own;
  return rounds.map(round => {
    let index = round.nodes?.findIndex(node => node.sides.some(side => side.id === own)) ?? -1;
    if (index < 0 && follow != null) index = round.nodes?.findIndex(node => node.sides.some(side => side.id === follow)) ?? -1;
    if (index >= 0) follow = round.nodes[index].winner ?? null;
    else follow = null;
    return index;
  });
}

export function CupBracket({ rounds, own, ownLabel = '自チーム', hillSize, note, entryNote }) {
  const [choice, setChoice] = useState(null), box = useRef(null);
  const path = bracketPath(rounds, own);
  const inDraw = path.some(i => i >= 0), view = inDraw ? choice || 'own' : 'all';
  useEffect(() => {
    const el = box.current, last = rounds.reduce((n, round, i) => round.nodes ? i : n, 0), section = el?.children[last];
    if (section) el.scrollLeft = Math.max(0, section.offsetLeft - el.offsetLeft - el.clientWidth + section.offsetWidth);
  }, [rounds.length, view]);
  return html`${note}${inDraw ? html`<div class="match-tabs cup-view">${[['own', ownLabel + 'の山'], ['all', '全体']].map(([id, label]) => html`<button aria-pressed=${view === id} onClick=${() => setChoice(id)}>${label}</button>`)}</div>` : null}
    ${entryNote}
    <div class="cup-bracket" ref=${box} aria-label="トーナメント表">${rounds.map((round, i) => {
      const all = round.nodes;
      const size = hillSize ? hillSize(i) : Math.max(2, 8 >> i);
      const start = Math.floor(path[i] / size) * size;
      const nodes = view === 'own' && all ? (path[i] < 0 ? [] : all.slice(start, start + size)) : all;
      return html`<section><h3>${round.label}</h3>${nodes?.length ? nodes.map(node => html`<div class="compact-fixture cup-match">${node.sides.map(side => html`<span class=${['cup-side', side.id === own ? 'own-row' : '', side.id === node.winner ? 'cup-win' : ''].filter(Boolean).join(' ')}><span>${side.name}</span><b>${side.score}</b></span>`)}${node.extra}</div>`) : html`<p>${all ? ownLabel + 'の山なし' : '対戦未定'}</p>`}</section>`;
    })}</div>`;
}

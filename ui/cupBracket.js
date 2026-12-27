// B168: 大会表（トーナメント）。自校を色付けし、初めは「自校の山」だけを出す。
import { html, useState, useEffect, useRef } from './vendor/preact-htm.js';
import { roundLabel, winnerOf } from '../sim/competitions.js';
import { schoolDisplayName } from '../sim/coach.js';
import { ownPath, hillNodes, ownEntryRound } from '../sim/cupPath.js';
import { fixtureScore } from './resultOverlay.js';
import { seedStatus } from '../sim/cupSeeding.js';

const shortName = (state, id) => schoolDisplayName(state, id).replace(/(高等学校|高校)(?=（|$)/, '');

function Side({ state, id, score, win }) {
  const own = id === state.ownSchool;
  return html`<span class=${['cup-side', own ? 'own-row' : '', win ? 'cup-win' : ''].filter(Boolean).join(' ')}><span>${shortName(state, id)}</span><b>${score}</b></span>`;
}
function Node({ state, node }) {
  if (node.bye) return html`<div class="compact-fixture cup-match"><${Side} state=${state} id=${node.bye} score="不戦勝"/></div>`;
  const m = state.matches[node.match], res = m.res && fixtureScore(m), winner = m.res && winnerOf(m);
  const score = i => res ? `${res.score[i]}${res.penalties ? `(PK${res.penalties[i]})` : ''}` : '';
  return html`<div class="compact-fixture cup-match"><${Side} state=${state} id=${m.home} score=${score(0)} win=${winner === m.home}/><${Side} state=${state} id=${m.away} score=${score(1)} win=${winner === m.away}/></div>`;
}
export function CupBracket({ state, comp }) {
  const inCup = comp.teams.includes(state.ownSchool), path = ownPath(state, comp);
  const waiting = inCup && path.every(i => i < 0), entry = waiting ? ownEntryRound(state, comp) : -1;
  const [choice, setChoice] = useState(null);
  const view = !inCup || waiting ? 'all' : choice || 'own';
  const box = useRef(null);
  // いまの回戦が見える位置まで横に送る
  useEffect(() => {
    const el = box.current, section = el?.children[Math.max(0, comp.bracket.length - 1)];
    if (section) el.scrollLeft = Math.max(0, section.offsetLeft - el.offsetLeft - el.clientWidth + section.offsetWidth);
  }, [comp.id, comp.bracket.length, view]);
  const seed = seedStatus(state, comp);
  return html`${seed ? html`<p class="cup-note cup-seed">${seed.text}</p>` : null}${inCup && !waiting ? html`<div class="match-tabs cup-view">${[['own', '自校の山'], ['all', '全体']].map(([id, name]) => html`<button aria-pressed=${view === id} onClick=${() => setChoice(id)}>${name}</button>`)}</div>` : null}
    ${entry >= 0 ? html`<p class="cup-note">自校は${roundLabel(comp, entry + 1)}から登場します。</p>` : null}
    <div class="cup-bracket" ref=${box} aria-label="トーナメント表">${comp.plan.days.map((d, i) => {
      const all = comp.bracket[i];
      const nodes = all && (view === 'own' ? hillNodes(comp, i, path[i]) : all);
      return html`<section><h3>${roundLabel(comp, i + 1)}</h3>${nodes?.length ? nodes.map(node => html`<${Node} state=${state} node=${node}/>`) : html`<p>${all ? '自校の山なし' : '対戦未定'}</p>`}</section>`;
    })}</div>`;
}

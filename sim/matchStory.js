import { CUE, PLAYC, RESC } from '../engine/cue.js';
import { EV, SP } from '../engine/consts.js';
import { commentary, HZ, participants } from './matchSession.js';
import { recordedChance, disciplineEvent, STORY_WINDOW as WINDOW } from './matchEvents.js';

const ACTION = {
  [PLAYC.THROUGH]: 'がスルーパス', [PLAYC.CROSS]: 'がクロス',
  [PLAYC.LOB]: 'が浮き球を送り', [PLAYC.ONETOUCH]: 'がワンタッチで合わせ',
  [PLAYC.DRIBBLE]: 'がボールを運び', [PLAYC.FORWARD]: 'が前へパス',
};
const RESTART = { [SP.CORNER]: 'CK', [SP.FK]: 'FK', [SP.DFK]: 'FK' };
const BREAKS = new Set([EV.OUT, EV.HALF, EV.ET, EV.OFFSIDE, EV.FOUL, EV.FULL, EV.PK, EV.GOAL]);
const playCue = c => c[1] === CUE.PLAY || c[1] === CUE.RESULT && c[4] === RESC.TACKLE;

export function recentStoryCues(previous, cues, tick) {
  return previous.concat(cues ?? []).filter(c => c[0] >= tick - WINDOW && c[0] <= tick && playCue(c));
}

export function matchStory(input, events = [], cues = [], from = 0) {
  let index = events.length - 1;
  while (index >= from) {
    const e = events[index];
    if (e[1] === EV.GOAL || recordedChance(e) || disciplineEvent(e)) break;
    index--;
  }
  if (index < from) return null;
  const [tick, type, team, slot, assist, ownGoal] = events[index];
  const fallback = () => commentary(input, events.slice(0, index + 1), { shotXg: false }).at(-1)?.text;
  if (disciplineEvent(events[index])) return { tick, text: fallback() };
  const goal = type === EV.GOAL;
  const substitutions = events.slice(0, index).filter(e => e[1] === EV.SUB);
  const lineupAt = t => participants(input, substitutions.filter(e => e[0] <= t));
  const nameAt = (p, t) => p >= 0 ? lineupAt(t)[Math.floor(p / 11)]?.[p % 11]?.name : null;
  const player = nameAt(slot, tick);
  const setPlay = !goal && events[index][7];
  if (!player || goal && ownGoal) return { tick, text: fallback() };

  let start = tick - WINDOW, restart = null, directShot = null;
  for (let i = index - 1; i >= 0 && events[i][0] >= start; i--) {
    const [t, kind, value, taker] = events[i];
    if (kind === EV.RESTART) {
      start = t;
      if (taker >= 0 && Math.floor(taker / 11) === team) restart = RESTART[value];
      break;
    }
    if (BREAKS.has(kind) || kind === EV.SHOT && value !== team) { start = t + 1; break; }
    if (goal && directShot === null) {
      if (kind === EV.SHOT) directShot = events[i];
      if (kind === EV.SAVE || kind === EV.MISS) directShot = false;
    }
  }
  for (const c of cues) if (c[2] !== team && c[0] >= start && c[0] < tick && playCue(c)) { start = c[0] + 1; restart = null; }
  if (directShot?.[3] === slot && directShot[0] >= start && tick - directShot[0] <= 3 * HZ) {
    if (directShot[7] === 2) return { tick, text: `${player}がPKを決めた！` };
    if (directShot[7] === 1) return { tick, text: `${player}がFKを直接決めた！` };
  }

  const moves = [];
  const helper = goal ? nameAt(assist, tick) : null;
  const used = new Set([slot, ...(helper ? [assist] : [])]);
  for (let i = cues.length - 1; i >= 0 && moves.length < (helper ? 1 : 2); i--) {
    const [t, kind, k, p, code] = cues[i];
    if (t < start || t >= tick || kind !== CUE.PLAY || k !== team || used.has(p) || !ACTION[code]) continue;
    const name = nameAt(p, t);
    if (!name) continue;
    used.add(p);
    moves.unshift(name + ACTION[code]);
  }
  if (helper) moves.push(`${helper}のアシストから`);
  if (setPlay === 2) return { tick, text: `${player}がPKを蹴った！` };
  if (setPlay === 1) return { tick, text: `${player}がFKから直接狙う！` };
  if (restart) moves.unshift(`${restart}で再開`);
  if (!moves.length) return { tick, text: fallback() };
  return { tick, text: `${moves.join('、')}、${player}が${goal ? '決めた！' : 'シュート！'}` };
}

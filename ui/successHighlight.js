// 試合の見せ場（時刻の区間）と、主人公の吹き出し。DOM に触らない。
import { heroSpell } from '../sim/success/match.js';
import { HZ, EVENT } from '../sim/matchSession.js';
import { CUE, PLAYC, RESC } from '../engine/cue.js';
import { bubbleOf } from '../data/cues.js';

const BEFORE = 6 * HZ, AFTER = 4 * HZ;
// 出場の終わりにまとめて数える成果（場面の時刻が無い）は、試合中には出さない
const TIMELESS = new Set(['instr_keep', 'instr_free', 'instr_mark']);
export const timedFruits = (focus, result) => (TIMELESS.has(focus) ? [] : result.judge.fruits);
// 戻り値: [{ from, to, label }]。主人公の見せ場（成果・シュート・決定的なパス・奪取）と得点の場面。近い区間はつなぐ。
export function highlights(prepared, result) {
  const { input, events } = result.replay, spell = heroSpell(input, events);
  const marks = timedFruits(prepared.focus?.scene, result).map((t) => [t, '練習の成果']);
  for (const e of events) {
    if (e[1] === EVENT.GOAL) marks.push([e[0], e[2] === 0 ? '得点' : '失点']);
    if (spell && e[1] === EVENT.SHOT && e[2] === 0 && e[3] === spell.slot && e[0] >= spell.from && e[0] <= spell.to) marks.push([e[0], 'シュート']);
  }
  for (const [t, kind, code] of result.hero.cues) {
    if (kind === CUE.RESULT && code === RESC.TACKLE) marks.push([t, 'ボール奪取']);
    if (kind === CUE.PLAY && (code === PLAYC.THROUGH || code === PLAYC.CROSS)) marks.push([t, 'チャンスメイク']);
  }
  const out = [];
  for (const [t, label] of marks.sort((a, b) => a[0] - b[0])) {
    const from = Math.max(0, t - BEFORE), to = t + AFTER, last = out.at(-1);
    if (last && from <= last.to) { last.to = Math.max(last.to, to); if (!last.label.includes(label)) last.label += `・${label}`; }
    else out.push({ from, to, label });
  }
  return out;
}
// (from, to] に出た主人公の吹き出しのうち、いちばん大事なもの
export function heroBubble(result, from, to) {
  let best = null;
  for (const [t, kind, code, aux] of result.hero.cues) {
    if (t <= from || t > to) continue;
    const b = bubbleOf([t, kind, 0, 0, code, aux]);
    if (b && (!best || b.pri >= best.pri)) best = b;
  }
  return best;
}
// 画面に渡す写し: 主人公の名札に ★ を付ける（エンジンの入力と記録は変えない）
export const starred = (p) => (p?.id === 'hero' ? { ...p, name: `★${p.name}` } : p);
export const starView = (v) => ({ ...v, players: v.players.map((t, k) => (k ? t : t.map(starred))),
  input: { ...v.input, teams: v.input.teams.map((t, k) => (k ? t : { ...t, players: t.players.map(starred), bench: t.bench.map(starred) })) } });
// 時刻 t の主人公: 'on'（出場中）・'bench'（ベンチ）・'off'（交代・退場・怪我で退いた）。from はピッチに入った時刻（先発は 0）。
export function heroState(input, events, t) {
  const spell = heroSpell(input, events.filter((e) => e[0] <= t));
  return !spell ? { state: 'bench' } : t >= spell.to ? { state: 'off', from: spell.from, to: spell.to } : { state: 'on', from: spell.from, slot: spell.slot };
}

// 試合の見せ場（時刻の区間）と、主人公の吹き出し。DOM に触らない。
import { heroSpell, createMatchRunner } from '../sim/success/match.js';
import { HZ, EVENT } from '../sim/matchSession.js';
import { CUE, PLAYC, RESC } from '../engine/cue.js';
import { bubbleOf } from '../data/cues.js';

const BEFORE = 6 * HZ, AFTER = 4 * HZ, CHOSEN = 8 * HZ; // CHOSEN: 選んだあとに見せる長さ（良し悪しを見る時間と同じ）
// 出場の終わりにまとめて数える成果（場面の時刻が無い）は、試合中には出さない
const TIMELESS = new Set(['instr_keep', 'instr_free', 'instr_mark']);
export const timedFruits = (focus, result) => (TIMELESS.has(focus) ? [] : result.judge.fruits);
// 戻り値: [{ from, to, label }]。主人公の見せ場（成果・シュート・決定的なパス・奪取）と得点の場面。近い区間はつなぐ。
export function highlights(prepared, result) {
  return highlightsOf({ input: result.replay.input, events: result.replay.events, cues: result.hero.cues, fruits: timedFruits(prepared.focus?.scene, result) });
}
// 見せ場の本体。cues は主人公の吹き出し [t, 種類, コード, 補助]。
// 区間（B29 の決定的場面で区切った試合の一部）だけでも作れる: range = { from, to, hold }。from より前・to より後ろは切る（境目では余白が欠ける）。
// hold: to で止まる決定的場面の時刻（そこへ向かう場面を見せる）。chosen: from で選んだ場面の時刻（選んだあとのプレーを見せる）
export function highlightsOf({ input, events, cues, fruits = [] }, { from: lo = 0, to: hi = Infinity, hold = null, chosen = null } = {}) {
  const spell = heroSpell(input, events), in_ = (t) => t >= lo && t <= hi;
  const marks = fruits.filter(in_).map((t) => [t, '練習の成果']);
  for (const e of events) {
    if (!in_(e[0])) continue;
    if (e[1] === EVENT.GOAL) marks.push([e[0], e[2] === 0 ? '得点' : '失点']);
    if (spell && e[1] === EVENT.SHOT && e[2] === 0 && e[3] === spell.slot && e[0] >= spell.from && e[0] <= spell.to) marks.push([e[0], 'シュート']);
  }
  for (const [t, kind, code] of cues) {
    if (!in_(t)) continue;
    if (kind === CUE.RESULT && code === RESC.TACKLE) marks.push([t, 'ボール奪取']);
    if (kind === CUE.PLAY && (code === PLAYC.THROUGH || code === PLAYC.CROSS)) marks.push([t, 'チャンスメイク']);
  }
  if (chosen !== null) marks.unshift([chosen, '選んだプレー', CHOSEN]); // 同じ時刻の見せ場より先（名札の先頭）
  if (hold !== null) marks.push([hold, '決定的場面', 0]);
  const out = [];
  for (const [t, label, after = AFTER] of marks.sort((a, b) => a[0] - b[0])) {
    const from = Math.max(lo, t === chosen ? t : t - BEFORE), to = Math.min(hi, t + after), last = out.at(-1);
    if (last && from <= last.to) { last.to = Math.max(last.to, to); if (!last.label.includes(label)) last.label += `・${label}`; }
    else out.push({ from, to, label });
  }
  return out;
}
// ハイライトの区間の先読み（B29）: 最初から、prepared の changes（これまでの選択・指示）を入れて、次に止まる場面（from 以後）か終わりまで計算する。
// 同じ入力・同じ選択なので、本物の試合（観戦の runner）と同じ流れ。戻り値 { hold: 止まる時刻|null, scenes, fruits }。
// 最後の区間（もう止まらない）は、終わった試合の結果から作る（練習の成果も入る）。scene: 意識している場面（練習の成果の時刻の扱い）
export function segmentAhead(prepared, { from = 0, chosen = null, scene = null, choice = true } = {}) {
  const probe = createMatchRunner(prepared, { choice }), cues = [];
  for (;;) {
    const v = probe.advance();
    cues.push(...v.cues);
    if (v.choice && v.choice.t >= from) {
      const spell = heroSpell(probe.session.input, v.events);
      const mine = spell ? cues.filter((c) => c[2] === 0 && c[3] === spell.slot && c[0] >= spell.from && c[0] <= spell.to).map((c) => [c[0], c[1], c[4], c[5]]) : [];
      return { hold: v.choice.t, fruits: [], scenes: highlightsOf({ input: probe.session.input, events: v.events, cues: mine }, { from, to: v.choice.t, hold: v.choice.t, chosen }) };
    }
    if (v.choice) { probe.choose('auto'); continue; } // from より前で選んでいない場面は、画面の流れでは無い（念のため、おまかせで進める）
    if (v.finished) {
      const r = probe.result(), fruits = timedFruits(scene, r).filter((t) => t > from);
      return { hold: null, fruits, scenes: highlightsOf({ input: r.replay.input, events: r.replay.events, cues: r.hero.cues, fruits }, { from, chosen }) };
    }
  }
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

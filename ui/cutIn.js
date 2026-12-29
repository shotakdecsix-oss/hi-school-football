// 見せ場のカットイン（B77）の中身を作る。演出キューと画面の値を読むだけで、試合には触らない。
import {CUE} from '../engine/cue.js';
import {EV} from '../engine/consts.js';
import {TRAITS} from '../data/traits.js';
import {applyLineupEvent} from '../sim/lineup.js';
import {hashStr} from '../engine/core/rng.js';

export const CUT_MAX_SPEED = 10; // 選んだ再生速度がこれ以下のときだけ出す（SHO 2026-12-08）。回数は CUT_LIMIT で抑える（SHO 2026-12-30）

// 武器の帯の出し過ぎを抑える（定数はここだけ）。時間は試合内の tick（20 tick = 1秒）
export const CUT_LIMIT = {
  kindMax: 4,               // 同じ武器は1試合に4回まで
  kindGap: 7 * 60 * 20,     // 同じ武器は7分あける
  playerMax: 2,             // 同じ選手は1試合に2回まで
  gap: 60 * 20,             // 別の武器どうしも1分あける
};
// cuts（weaponCuts の戻り値）から出すものだけを返す。queue = まだ出ている帯。出せないものは捨てる（後で出さない）。
// state は画面ごとに持つ {}。記録を最初から見直して時刻が戻ったら数え直す
export function limitCuts(state, queue, cuts) {
  const out = [];
  for (const c of cuts) {
    if (!state.kinds || c.t < state.last - 60 * 20) Object.assign(state, {kinds: new Map(), players: new Map(), last: -Infinity});
    const kind = state.kinds.get(c.title) ?? {n: 0, t: -Infinity}, who = state.players.get(c.id) ?? 0;
    if (out.length || queue.some(q => q.kind === 'weapon')) continue;
    if (c.t - state.last < CUT_LIMIT.gap || c.t - kind.t < CUT_LIMIT.kindGap || kind.n >= CUT_LIMIT.kindMax || who >= CUT_LIMIT.playerMax) continue;
    state.kinds.set(c.title, {n: kind.n + 1, t: c.t});
    state.players.set(c.id, who + 1);
    state.last = c.t;
    out.push(c);
  }
  return out;
}

// tick の時点の自校の持ち場 slot の選手
function ownPlayer(input, events, slot, tick) {
  const teams = input.teams.map(t => t.players.slice());
  for (const e of events) if (e[0] <= tick) applyLineupEvent(teams, e, input);
  return teams[0][slot];
}
// 顔を描くための人物。部員の記録が無ければ ID から顔を決める（3D と同じ）
export function faceOf(persons, player, form) {
  const person = persons?.[player?.id];
  const base = person ?? {name: [player?.name || '選手'], face: {seed: hashStr(String(player?.id ?? player?.name))}, play: {cond: {form: 0}}};
  return form === undefined ? base : {...base, play: {...base.play, cond: {...base.play.cond, form}}};
}
const cut = (kind, title, player, persons, side, slot) => ({kind, title, name: player.name, no: player.no, face: faceOf(persons, player), side, gk: slot === 0});

// 今回の返事の cues から、自校の武器の発動
export function weaponCuts(input, events, cues, persons) {
  return (cues ?? []).flatMap(([t, kind, team, p, code]) => {
    const trait = kind === CUE.TRAIT && team === 0 && p < 11 ? TRAITS[code] : null;
    if (trait?.kind !== 'weapon') return [];
    const player = ownPlayer(input, events, p, t);
    return player ? [{...cut('weapon', trait.name, player, persons, 0, p), t, id: player.id ?? `slot${p}`}] : [];
  });
}
// 自校の連携が始まったとき、最初にボールを持っている自校の選手（中身は出さない）。state.shown で1回の発動に1回
export function extremeCut(state, view, persons) {
  if (!view.extremeActive || view.extremeTeam !== 0) { state.shown = false; return null; }
  const own = view.frame.own;
  if (state.shown || !(own >= 0 && own < 11)) return null;
  const player = ownPlayer(view.input, view.events, own, view.frame.t);
  if (!player) return null;
  state.shown = true;
  return cut('extreme', 'エクストリーム発動', player, persons, 0, own);
}

// 自校の退場・負傷交代（B96）。events の from 番目以降の新しい記録から作る。武器・連携とは別の関数（既存の動きは変えない）
// red=退場（カードの印）・injury=負傷（倒れた印）
const {CARD, INJURY, SUB} = EV;
export function incidentCuts(input, events, from, persons) {
  const out = [];
  for (let i = Math.max(0, from); i < events.length; i++) {
    const e = events[i], [t, type, team] = e;
    if (team !== 0) continue;
    if (type === CARD && (e[4] === 2 || e[4] === 3)) {
      const player = ownPlayer(input, events, e[3], t);
      if (player) out.push({...cut('red', '退場', player, persons, 0, e[3]), t, mark: 'red'});
    } else if (type === INJURY && e[5] > 0) {
      const player = ownPlayer(input, events, e[3], t);
      if (player) out.push({...cut('injury', '負傷', player, persons, 0, e[3]), t, mark: 'injury'});
    } // 交代は subCuts（B120）
  }
  return out;
}

// 選手交代（B120）。自校・相手の交代と負傷交代。events の from 番目以降の成功した交代を、同じ時刻・同じチームで1枚にまとめる（最大3組）。
// 見た目だけ（入力と記録を読むだけ）。OUT はその交代の直前の並び、IN は控え。own=自校（チーム0）
export const SUB_MS = [1600, 1000]; // 帯を出す長さ（自校・相手）
export const SUB_PAIRS = 3;
const person = (persons, p, side, slot) => ({name: p.name, no: p.no, face: faceOf(persons, p), side, gk: slot === 0});
export function subCuts(input, events, from, persons) {
  const out = [], rows = input.teams.map(t => t.players.slice());
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (i >= from && e[1] === SUB && e[5] === 1) {
      const k = e[2], off = rows[k][e[3]], on = input.teams[k]?.bench?.[e[4]];
      if (off && on) {
        const pair = {out: person(persons, off, k, e[3]), in: person(persons, on, k, e[3]), injury: e[6] === 1};
        const last = out[out.length - 1];
        if (last && last.team === k && last.t === e[0] && last.pairs.length < SUB_PAIRS) last.pairs.push(pair);
        else out.push({kind: 'sub', team: k, t: e[0], own: k === 0, title: k === 0 ? '選手交代' : '相手の交代', pairs: [pair], ms: SUB_MS[k === 0 ? 0 : 1], mark: k === 0 ? 'sub' : undefined, skip: true});
      }
    }
    applyLineupEvent(rows, e, input);
  }
  for (const c of out) { if (c.pairs.some(p => p.injury)) c.title = c.own ? '負傷交代' : '相手の負傷交代'; c.name = c.pairs.map(p => p.in.name).join('・'); }
  return out;
}

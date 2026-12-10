// 見せ場のカットイン（B77）の中身を作る。演出キューと画面の値を読むだけで、試合には触らない。
import {CUE} from '../engine/cue.js';
import {EV} from '../engine/consts.js';
import {TRAITS} from '../data/traits.js';
import {applyLineupEvent} from '../sim/lineup.js';
import {hashStr} from '../engine/core/rng.js';

export const CUT_MAX_SPEED = 10; // 選んだ再生速度がこれ以下のときだけ出す（SHO 2026-12-08）。回数の上限は付けない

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
const cut = (kind, title, player, persons) => ({kind, title, name: player.name, no: player.no, face: faceOf(persons, player)});

// 今回の返事の cues から、自校の武器の発動
export function weaponCuts(input, events, cues, persons) {
  return (cues ?? []).flatMap(([t, kind, team, p, code]) => {
    const trait = kind === CUE.TRAIT && team === 0 && p < 11 ? TRAITS[code] : null;
    if (trait?.kind !== 'weapon') return [];
    const player = ownPlayer(input, events, p, t);
    return player ? [cut('weapon', trait.name, player, persons)] : [];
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
  return cut('extreme', '連携発動', player, persons);
}

// 自校の退場・負傷交代（B96）。events の from 番目以降の新しい記録から作る。武器・連携とは別の関数（既存の動きは変えない）
// red=退場（カードの印）・injury=負傷（倒れた印）・sub=負傷交代で入る選手（交代の印）
const {CARD, INJURY, SUB} = EV;
export function incidentCuts(input, events, from, persons) {
  const out = [];
  for (let i = Math.max(0, from); i < events.length; i++) {
    const e = events[i], [t, type, team] = e;
    if (team !== 0) continue;
    if (type === CARD && (e[4] === 2 || e[4] === 3)) {
      const player = ownPlayer(input, events, e[3], t);
      if (player) out.push({...cut('red', '退場', player, persons), t, mark: 'red'});
    } else if (type === INJURY && e[5] > 0) {
      const player = ownPlayer(input, events, e[3], t);
      if (player) out.push({...cut('injury', '負傷', player, persons), t, mark: 'injury'});
    } else if (type === SUB && e[5] === 1 && injuredBefore(events, i, e[3])) {
      const player = input.teams[0].bench[e[4]];
      if (player) out.push({...cut('sub', '交代', player, persons), t, mark: 'sub'});
    }
  }
  return out;
}
// i 番目の交代の前に、同じ持ち場で交代待ちの負傷があったか（あいだに同じ持ち場の交代が無い）
function injuredBefore(events, i, slot) {
  for (let j = i - 1; j >= 0; j--) {
    const e = events[j];
    if (e[2] !== 0) continue;
    if (e[1] === SUB && e[3] === slot && e[5] === 1) return false;
    if (e[1] === INJURY && e[3] === slot && e[5] === 1) return true;
  }
  return false;
}

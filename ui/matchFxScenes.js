// 試合演出（派手版。docs/design/gemini/18）の中身を記録から作る。入力と記録を読むだけで、試合には触らない。
import {EV} from '../engine/consts.js';
import {applyLineupEvent} from '../sim/lineup.js';
import {matchTimeLabel} from '../sim/matchClock.js';
import {telop} from '../data/matchTelop.js';
import {faceOf} from './cutIn.js';

export const FX_MS = {kickoff: 1800, chance: 1600, goal: 2800, concede: 1800, yellow: 1600, red: 1900, sub: 2000, ht: 2000, ft: 2200};
const LATE_CARD = 10 * 20; // 飛ばした区間の警告は、この tick より古ければ出さない

// side・gk は絵に着せるユニフォーム用（i は 0〜21 の通し番号。枠0 が GK）
const who = (p, persons, form, i) => ({name: p?.name || '選手', no: p?.no ?? '', face: faceOf(persons, p, form), side: Math.floor(i / 11), gk: i % 11 === 0});

// events の from 番目以降の、得点・失点・警告・退場・交代・決定機。spectator: 自校が無い（失点の演出は使わない）
export function fxScenes({input, events, from = 0, tick = Infinity, persons, names, spectator = false}) {
  const teams = input.teams.map(t => t.players.slice()), score = [0, 0], goalsBy = new Map(), yellows = new Map(), out = [];
  const player = i => i >= 0 ? teams[Math.floor(i / 11)]?.[i % 11] : null;
  const words = (p, k) => ({選手: p?.name || '選手', 学校: names?.[k] ?? ''});
  for (let i = 0; i < events.length; i++) {
    const e = events[i], [t, type, k] = e, fresh = i >= from && t <= tick;
    if (type === EV.GOAL) {
      const p = player(e[3]), assist = player(e[4]), ownGoal = !!e[5], count = (goalsBy.get(e[3]) ?? 0) + (ownGoal ? 0 : 1);
      score[k]++; goalsBy.set(e[3], count);
      if (fresh) {
        const kind = !spectator && k === 1 ? 'concede' : 'goal';
        out.push({kind, t, team: k, ...who(p, persons, ownGoal ? -1 : 3, e[3]), ownGoal, count: ownGoal ? 0 : count, score: score.slice(),
          assist: assist && !ownGoal ? {name: assist.name, no: assist.no} : null, keeper: kind === 'concede' ? who(teams[0][0], persons, -3, 0) : null,
          time: matchTimeLabel(input.rules, events, t), line: telop(ownGoal ? 'オウンゴール' : kind === 'goal' ? 'ゴール' : '失点', t, words(p, k))});
      }
    } else if (type === EV.CARD) {
      const p = player(e[3]), kind = e[4] === 1 ? 'yellow' : 'red', n = (yellows.get(e[3]) ?? 0) + (e[4] === 2 ? 0 : 1);
      yellows.set(e[3], n);
      if (fresh && !(kind === 'yellow' && tick !== Infinity && tick - t > LATE_CARD)) out.push({kind, t, team: k, ...who(p, persons, -2, e[3]),
        second: e[4] === 3, yellows: n, time: matchTimeLabel(input.rules, events, t),
        line: telop(e[4] === 3 ? '2枚目の警告' : kind === 'yellow' ? '警告' : '退場', t, words(p, k))});
    } else if (type === EV.SUB && e[5] === 1 && fresh) {
      const off = teams[k][e[3]], on = input.teams[k]?.bench?.[e[4]];
      if (off && on) {
        const slot = k * 11 + e[3], pair = {out: who(off, persons, undefined, slot), in: who(on, persons, undefined, slot), injury: e[6] === 1}, last = out.at(-1);
        if (last?.kind === 'sub' && last.team === k && last.t === t && last.pairs.length < 3) last.pairs.push(pair);
        else out.push({kind: 'sub', t, team: k, pairs: [pair], line: telop(e[6] === 1 ? '負傷交代' : '交代', t, words(on, k))});
      }
    }
    applyLineupEvent(teams, e, input);
  }
  return out;
}

// これから打たれる決定機（観戦の先読み。coming = [tick, チーム, 選手]）
export function chanceScene({input, events, coming, persons, names}) {
  if (!coming) return null;
  const [t, team, index] = coming, teams = input.teams.map(x => x.players.slice());
  for (const e of events) applyLineupEvent(teams, e, input);
  const p = teams[Math.floor(index / 11)]?.[index % 11];
  return p ? {kind: 'chance', t, team, ...who(p, persons, 1, index), line: telop(team === 0 ? '決定機' : 'ピンチ', t, {選手: p.name, 学校: names?.[team]})} : null;
}

// 順番待ち。得点は決定機・キックオフを取り消して先頭へ。たまりすぎたら決定機・警告から捨てる
const isScore = s => s.kind === 'goal' || s.kind === 'concede';
export function enqueueFx(queue, items) {
  let out = queue.slice();
  for (const item of items) {
    if (isScore(item)) {
      out = out.filter(s => s.kind !== 'chance' && s.kind !== 'kickoff');
      const at = out.findIndex(s => !isScore(s));
      out.splice(at < 0 ? out.length : at, 0, item);
    } else out.push(item);
  }
  while (out.length > 4) {
    let drop = out.findLastIndex(s => s.kind === 'chance' || s.kind === 'yellow' || s.kind === 'kickoff');
    if (drop < 0) drop = out.findLastIndex(s => s.kind === 'sub');
    if (drop < 0) break;
    out.splice(drop, 1);
  }
  return out;
}

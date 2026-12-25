// 試合演出（派手版。docs/design/gemini/18）の中身を記録から作る。入力と記録を読むだけで、試合には触らない。
import {EV} from '../engine/consts.js';
import {applyLineupEvent} from '../sim/lineup.js';
import {matchTimeLabel} from '../sim/matchClock.js';
import {telop} from '../data/matchTelop.js';
import {slotPositions} from '../sim/friendly.js';
import {faceOf} from './cutIn.js';

export const FX_MS = {kickoff: 1800, chance: 1600, goal: 2800, concede: 1800, yellow: 1600, red: 1900, sub: 2000, ht: 2000, ft: 2200};
const LATE_CARD = 10 * 20; // 飛ばした区間の警告は、この tick より古ければ出さない

// side・gk は絵に着せるユニフォーム用（i は 0〜21 の通し番号。枠0 が GK）
const who = (p, persons, form, i) => ({name: p?.name || '選手', no: p?.no ?? '', face: faceOf(persons, p, form), side: Math.floor(i / 11), gk: i % 11 === 0});

// テロップの差し込み。自校（team 0。観戦だけのときは出来事のチーム）を {school} にする。
const telopWords = (names, team, p, extra = {}) => ({school: names?.[team] ?? '', opponent: names?.[1 - team] ?? '', name: p?.name ?? '', ...extra});
const positionOf = (input, index) => {
  const t = input.teams[Math.floor(index / 11)];
  return t ? slotPositions(t.formation, t.shape)[index % 11] : '';
};

// ゴールの種類。score は決まる前の得点、k は決めたチーム
function goalScene(score, k, trailed, last) {
  const own = score[k], other = score[1 - k];
  if (last && (own + 1 === other || own + 1 === other + 1)) return 'ゴール（終了間際）';
  if (own + other === 0) return 'ゴール（先制）';
  if (own + 1 === other) return 'ゴール（同点）';
  if (own === other && trailed) return 'ゴール（逆転）';
  if (own > other) return 'ゴール（追加点）';
  return 'ゴール'; // 勝ち越し（一度も追っていない）や、追いかける1点は CSV に種類が無い
}

// events の from 番目以降の、得点・失点・警告・退場・交代・決定機。spectator: 自校が無い（失点の演出は使わない）
// grades: 自校の選手の学年を返す（記録の再生など、当時の学年が分からないときは渡さない）
export function fxScenes({input, events, from = 0, tick = Infinity, persons, names, spectator = false, grades = null}) {
  const teams = input.teams.map(t => t.players.slice()), score = [0, 0], goalsBy = new Map(), yellows = new Map(), out = [];
  const player = i => i >= 0 ? teams[Math.floor(i / 11)]?.[i % 11] : null;
  const trailed = [false, false], reds = [0, 0], seed = t => `${input.seed}:${t}`;
  const grade = (p, k) => { const g = k === 0 && !spectator ? grades?.[p?.id]?.grade : null; return g ? `${g}年` : ''; };
  const half = input.rules?.half;
  for (let i = 0; i < events.length; i++) {
    const e = events[i], [t, type, k] = e, fresh = i >= from && t <= tick;
    if (type === EV.GOAL) {
      const p = player(e[3]), assist = player(e[4]), ownGoal = !!e[5], count = (goalsBy.get(e[3]) ?? 0) + (ownGoal ? 0 : 1);
      // 終了間際: 後半（延長後半）の残り5分から。追加時間を含む
      const before = score.slice(), time = matchTimeLabel(input.rules, events, t);
      const added = time.includes('+'), min = parseInt(time, 10), et = input.rules?.et ?? 0;
      const last = added && (min === half * 2 || et && min === half * 2 + et * 2)
        || !added && (min >= half * 2 - 5 && min < half * 2 || et > 0 && min >= half * 2 + et * 2 - 5);
      score[k]++; goalsBy.set(e[3], count);
      if (fresh) {
        const kind = !spectator && k === 1 ? 'concede' : 'goal';
        const scene = ownGoal ? 'オウンゴール' : kind === 'goal' ? goalScene(before, k, trailed[k], last) : '失点';
        const words = telopWords(names, kind === 'concede' ? 0 : k, p, {grade: grade(p, k)});
        out.push({kind, t, team: k, ...who(p, persons, ownGoal ? -1 : 3, e[3]), ownGoal, count: ownGoal ? 0 : count, score: score.slice(),
          assist: assist && !ownGoal ? {name: assist.name, no: assist.no} : null, keeper: kind === 'concede' ? who(teams[0][0], persons, -3, 0) : null,
          time, line: telop(scene, seed(t), words, {count, conceded: before[1 - k], added})});
      }
      if (score[k] > score[1 - k]) trailed[1 - k] = true;
    } else if (type === EV.CARD) {
      const p = player(e[3]), kind = e[4] === 1 ? 'yellow' : 'red', n = (yellows.get(e[3]) ?? 0) + (e[4] === 2 ? 0 : 1);
      yellows.set(e[3], n);
      if (kind === 'red') reds[k]++;
      const other = spectator || k !== 0; // 相手の警告・退場は自校目線の文を使わない
      if (fresh && !(kind === 'yellow' && tick !== Infinity && tick - t > LATE_CARD)) out.push({kind, t, team: k, ...who(p, persons, -2, e[3]),
        second: e[4] === 3, yellows: n, time: matchTimeLabel(input.rules, events, t),
        line: telop(e[4] === 3 && other ? '2枚目の警告' : kind === 'yellow' ? '警告' : '退場', seed(t), telopWords(names, k, p),
          {base: other, second: e[4] === 3, reds: reds[k]})});
    } else if (type === EV.SUB && e[5] === 1 && fresh) {
      const off = teams[k][e[3]], on = input.teams[k]?.bench?.[e[4]];
      if (off && on) {
        const slot = k * 11 + e[3], pair = {out: who(off, persons, undefined, slot), in: who(on, persons, undefined, slot), injury: e[6] === 1}, last = out.at(-1);
        const merge = last?.kind === 'sub' && last.team === k && last.t === t && last.pairs.length < 3;
        const pairs = merge ? [...last.pairs, pair] : [pair];
        const first = merge ? last.first : {on, off, injury: e[6] === 1};
        const line = telop(first.injury ? '負傷交代' : '交代', seed(t), telopWords(names, k, first.on, {out: first.off.name, grade: grade(first.on, k)}),
          {base: spectator || k !== 0, single: pairs.length === 1});
        if (merge) Object.assign(last, {pairs, line});
        else out.push({kind: 'sub', t, team: k, pairs, line, first});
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
  return p ? {kind: 'chance', t, team, ...who(p, persons, 1, index),
    line: telop(team === 0 ? '決定機' : 'ピンチ', `${input.seed}:${t}`, telopWords(names, 0, p, {position: positionOf(input, index)}))} : null;
}

// キックオフ・ハーフタイム・試合終了の一言（チーム0が自校）。score は終了のときの勝ち負けに使う
export function periodLine({input, scene, names, spectator = false}) {
  let team = 0, key = scene.kind === 'kickoff' ? (scene.half === 2 ? '後半開始' : 'キックオフ') : 'ハーフタイム';
  if (scene.kind === 'ft') {
    const [a, b] = scene.score, d = a - b || (scene.pk ? scene.pk[0] - scene.pk[1] : 0);
    if (spectator && d < 0) team = 1;
    const margin = Math.abs(a - b) >= 3;
    key = d === 0 ? '終了（分）' : d > 0 || team === 1 ? (margin ? '終了（大勝）' : '終了（勝）') : (margin ? '終了（大敗）' : '終了（敗）');
  }
  return telop(key, `${input?.seed}:${scene.t}`, telopWords(names, team), {half: input?.rules?.half, knockout: !!input?.rules?.ko});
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

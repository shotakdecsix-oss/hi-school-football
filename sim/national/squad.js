// B23 D-4/D-5: 招集した名簿の条件。サクセスの状態は知らない。
// 人数は窓・大会ごと（SHO 2026-12-12）: 親善・予選・アジアカップ 23〜26人、W杯 26人。GK は親善・予選 2人以上、アジアカップ・W杯 3人以上。同じ人は1枚まで。
// プールが小さい（サクセスだけ）ときは、プールの人数・GK の人数を上限にする（始められるのに招集できない、を防ぐ）。
import { poolPlayers } from './pool.js';
import { cardById, personKey } from './cards.js';
import { roleAbilityAverage } from '../players.js';
import { callPoints, recentForm } from './call.js';
import { RANDOM_CALL_PURPOSE, callRandomBelow, rand } from './rng.js';
import { formFactor } from '../condition.js';
import { seriesForm } from './form.js';

export const CALL_MIN = 23, CALL_MAX = 26, GK_MIN = 2; // 親善・予選の既定（kind 省略時）
export const CALL_RULES = Object.freeze({
  friendly: { min: 23, max: 26, gk: 2 }, qual: { min: 23, max: 26, gk: 2 },
  ac: { min: 23, max: 26, gk: 3 }, wc: { min: 26, max: 26, gk: 3 },
});
const cache = new WeakMap();
const infoOf = (pool) => { // プールの選手の ID → 選手（プールごとに1回だけ作る）
  if (!cache.has(pool)) cache.set(pool, new Map(poolPlayers(pool).map((p) => [p.id, p])));
  return cache.get(pool);
};
// 同じ人の鍵。歴代カードは名前。殿堂の写しは名前＋出身校＋卒業年度（高校の卒業生をサクセスで育てた2枚が同じ人になる）。学校か年度が無ければ鍵なし。
const keyOf = (pool, id) => {
  const card = cardById(id);
  if (card) return personKey(card);
  const p = infoOf(pool).get(id), r = p?.record;
  return r && typeof r.school === 'string' && r.school && Number.isInteger(r.year) ? `殿堂:${p.name.join('').replace(/\s+/g, '')}:${r.school}:${r.year}` : null;
};
const isGK = (p) => p.play.mainPosition === 'GK';

// 窓・大会の種類ごとの条件（プールに合わせて上限を下げたもの）
export function ruleOf(pool, kind = 'friendly') {
  const base = CALL_RULES[kind] ?? CALL_RULES.friendly, info = infoOf(pool);
  const keys = new Set([...info.keys()].map((id) => keyOf(pool, id) ?? id)); // 同じ人は1枚なので、人数の上限は「人」の数
  const gk = Math.min(base.gk, [...info.values()].filter(isGK).length), min = Math.min(base.min, keys.size);
  return { min, max: Math.max(min, base.max), gk };
}

// 名簿として確定できないとき理由（文）、よければ null。
export function squadProblem(pool, ids, kind = 'friendly') {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return '名簿の形が不正です';
  if (new Set(ids).size !== ids.length) return '同じ選手が重複しています';
  const info = infoOf(pool), rule = ruleOf(pool, kind);
  if (ids.some((id) => !info.has(id))) return 'プールにいない選手がいます';
  const keys = ids.map((id) => keyOf(pool, id)).filter(Boolean);
  if (new Set(keys).size !== keys.length) return '同じ人を2枚招集できません';
  if (ids.length < rule.min) return `あと${rule.min - ids.length}人（${rule.min}人${rule.min === rule.max ? '' : '以上'}）`;
  if (ids.length > rule.max) return `${rule.max}人までです`;
  if (ids.filter((id) => isGK(info.get(id))).length < rule.gk) return `GKが${rule.gk}人以上必要です`;
  return null;
}
// いまの選択 ids に id を加えられないとき理由、よければ null（選んだ時点で同じ人の別カードを選べなくする）。
export function pickBlock(pool, ids, id, kind = 'friendly') {
  if (ids.includes(id)) return null;
  const rule = ruleOf(pool, kind);
  if (ids.length >= rule.max) return `${rule.max}人まで`;
  const key = keyOf(pool, id);
  if (key && ids.some((other) => keyOf(pool, other) === key)) return '同じ人を選択済み';
  return null;
}

// 「おまかせ」: 招集の点数式（call.js の callPoints。活躍の記録は無いので総合力と目安の差）の高い順に、GK3・DF8・MF8・残りFWを目安に最大人数まで選ぶ。
const GROUP = { GK: 'GK', CB: 'DF', LB: 'DF', RB: 'DF', DM: 'MF', CM: 'MF', AM: 'MF', LW: 'FW', RW: 'FW', FW: 'FW' };
const GROUPS = ['GK', 'DF', 'MF', 'FW'];
export const RANDOM_CALL_QUOTAS = Object.freeze({ GK: 3, DF: 8, MF: 8, FW: 7 });
const quotas = (rule) => {
  const GK = Math.max(rule.gk, 3), DF = 8, MF = 8;
  return { GK, DF, MF, FW: rule.max - GK - DF - MF };
};
const NO_FORM = recentForm([]);
// 前回の選手には総合力5点分を加える。大きな能力差なら入れ替わる。
export function autoCall(pool, kind = 'friendly', series = null, previous = []) {
  const prior = new Set(previous ?? []);
  const rule = ruleOf(pool, kind), info = infoOf(pool);
  const points = new Map([...info.values()].map((p) => [p.id, callPoints('a', roleAbilityAverage(p.play.ab, p.play.mainPosition) *
    (series ? formFactor(seriesForm(series.seed, series.key, p.id, series.width)) : 1), NO_FORM) + (prior.has(p.id) ? 5 : 0)]));
  const pts = (p) => points.get(p.id);
  const sorted = [...info.values()].sort((a, b) => pts(b) - pts(a) || a.id.localeCompare(b.id));
  const ids = [], add = (p) => { if (ids.length < rule.max && !ids.includes(p.id) && !pickBlock(pool, ids, p.id, kind)) ids.push(p.id); };
  const quota = quotas(rule);
  for (const g of GROUPS) {
    let n = 0;
    for (const p of sorted) if (n < quota[g] && GROUP[p.play.mainPosition] === g && ids.length < rule.max) { const before = ids.length; add(p); n += ids.length - before; }
  }
  for (const p of sorted) add(p); // 足りない分は点数の高い順
  return ids;
}

// eligible[i] は同じ人が入れる枠。残り人数を混合基数で符号化し、接尾辞ごとの組み合わせ数を数える。
// at(rank) は「この枠に入れる」各分岐と「見送る」分岐に、成立する組み合わせ数だけ連続した順位を割り当てる。
export function callAssignments(eligible, quotas) {
  let size = 1;
  const strides = quotas.map((quota) => {
    const stride = size;
    size *= quota + 1;
    return stride;
  });
  const less = quotas.map((quota, group) => {
    const stride = strides[group];
    return Array.from({ length: size }, (_, n) => Math.floor(n / stride) % (quota + 1) ? n - stride : -1);
  });
  const ways = new Array(eligible.length + 1);
  ways[eligible.length] = Array(size).fill(0n);
  ways[eligible.length][0] = 1n;
  for (let i = eligible.length - 1; i >= 0; i--) {
    const suffix = ways[i + 1];
    ways[i] = suffix.map((skip, remaining) => {
      let count = skip;
      for (const group of eligible[i]) {
        const rest = less[group][remaining];
        if (rest >= 0) count += suffix[rest];
      }
      return count;
    });
  }
  const count = ways[0][size - 1];
  function at(rank) {
    const assigned = [];
    let remaining = size - 1;
    for (let i = 0; i < eligible.length && remaining; i++) {
      for (const group of eligible[i]) {
        const rest = less[group][remaining];
        if (rest < 0) continue;
        const branch = ways[i + 1][rest];
        if (rank < branch) {
          assigned.push([i, group]);
          remaining = rest;
          break;
        }
        rank -= branch;
      }
    }
    return assigned;
  }
  return { count, at };
}

const drawCache = new WeakMap();
function randomPool(pool) {
  if (drawCache.has(pool)) return drawCache.get(pool);
  const info = infoOf(pool), byPerson = new Map();
  for (const id of [...info.keys()].sort()) {
    const person = keyOf(pool, id) ?? id;
    const group = GROUPS.indexOf(GROUP[info.get(id).play.mainPosition]);
    if (!byPerson.has(person)) byPerson.set(person, GROUPS.map(() => []));
    byPerson.get(person)[group].push(id);
  }
  const cards = [...byPerson.values()];
  const eligible = cards.map((groups) => groups.flatMap((ids, i) => ids.length ? [i] : []));
  const quotas = GROUPS.map((group) => RANDOM_CALL_QUOTAS[group]);
  const missing = quotas.findIndex((quota, group) => eligible.filter((groups) => groups.includes(group)).length < quota);
  let lottery = null, problem = null;
  if (missing >= 0) {
    const available = eligible.filter((groups) => groups.includes(missing)).length;
    problem = `ランダム選出には${GROUPS[missing]}があと${quotas[missing] - available}人必要`;
  } else {
    lottery = callAssignments(eligible, quotas);
    if (lottery.count === 0n) problem = '重複なしで26人そろいません';
  }
  const model = { cards, lottery, problem };
  drawCache.set(pool, model);
  return model;
}

export const randomCallProblem = (pool) => randomPool(pool).problem;

// 人の割り当てを等確率で引いたあと、その枠のカードを1枚引く。
// lot は代表セーブの seed、招集の窓を表す key、選び直し回数 draw で再現できる。
export function randomCall(pool, kind, { seed, key, draw }) {
  const { cards, lottery, problem } = randomPool(pool);
  if (problem) return null;
  const target = `${key}:${kind}:${draw}`;
  let roll = 0;
  const below = (limit) => callRandomBelow(limit, () => rand(seed, RANDOM_CALL_PURPOSE, target, roll++, 0, 0xffffffff));
  const ids = GROUPS.map(() => []);
  for (const [person, group] of lottery.at(below(lottery.count))) {
    const choices = cards[person][group];
    ids[group].push(choices[Number(below(BigInt(choices.length)))]);
  }
  return ids.flat();
}

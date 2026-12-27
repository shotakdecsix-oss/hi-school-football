// 年度更新（B109 P2）。季末（phase 'seasonEnd'）の状態から、オフの中身（yearPreview）と翌季の状態（startNextSeason）を作る。
// どちらも元の状態を変えない。オフの途中は保存しない（選んだ内容を startNextSeason に渡して一度に確定する）。
import { growMate, retireChance } from '../success/season.js';
import { createSchedule } from '../success/league.js';
import { createClubPlayer, overall } from '../success/player.js';
import { DEPTH } from '../success/club.js';
import { bornFor, ageOn } from '../success/born.js';
import { THRESH, CLUB_CENTER, PROMOTION, WORLD_PULL, WORLD_NOISE } from '../success/consts.js';
import { randomInt } from '../rng.js';
import { QUOTA, SQUAD_SIZE, CONTRACT_YEARS, PP } from './consts.js';
import { tableOf, worldOf, autoSetup } from './state.js';
import { signPlayer, takenKeys } from './roster.js';
import { settle, salaryOf, salaryFor, targetFor, relegated, promoted, RAISE } from './finance.js';
import { marketOf } from './market.js';
import { cupResults } from './cup.js';
import { seasonGrads } from './records.js';

// 契約の最後の季。記録の無い選手（開始時の名簿）は 1〜3 季目で決まる
export const contractUntil = (state, p) => p.contract?.until ?? randomInt(state.seed, PP.contract, p.id, 0, 1, 3);

// 昇降格と、各クラブの強さの1年（サクセスの moveWorld と同じ式。順位は画面の順位表と同じもの）
function moveWorld(state) {
  const world = worldOf(state), order = Object.fromEntries([1, 2, 3].map((l) => [l, tableOf(state, l).map((t) => t.name)]));
  const moved = new Map();
  for (const { upper, lower, count } of PROMOTION) {
    for (const name of order[upper].slice(-count)) moved.set(name, { name, from: upper, to: lower });
    for (const name of order[lower].slice(0, count)) moved.set(name, { name, from: lower, to: upper });
  }
  const next = { 1: [], 2: [], 3: [] };
  for (const level of [1, 2, 3]) for (const c of world[level]) {
    const to = moved.get(c.name)?.to ?? level;
    const base = c.strength + Math.round((THRESH[to] - THRESH[level]) / 2);
    next[to].push({ ...c, strength: Math.round(base + WORLD_PULL * (THRESH[to] + CLUB_CENTER - base) + randomInt(state.seed, PP.world, `${state.season}:${c.name}`, 0, -WORLD_NOISE, WORLD_NOISE)) });
  }
  return { world: next, moves: [...moved.values()], champions: Object.fromEntries([1, 2, 3].map((l) => [l, order[l][0]])) };
}
function summaryOf(state, level) {
  const own = tableOf(state, state.club.level).find((t) => t.name === state.club.name);
  const scorer = [...state.players].sort((a, b) => b.play.season.g - a.play.season.g || a.id.localeCompare(b.id))[0];
  return { season: state.season, level: state.club.level, to: level, rank: own.rank, win: own.win, draw: own.draw, loss: own.loss, gf: own.gf, ga: own.ga, points: own.points,
    scorer: scorer.play.season.g ? [scorer.name.join(' '), scorer.play.season.g] : null,
    cups: cupResults(state).map((c) => ({ id: c.id, name: c.name, status: c.status, reached: c.reached })), // カップ戦の成績（P4。版1の任意項目）
    grads: seasonGrads(state.players) }; // 卒業生の合計（P5。版1の任意項目）
}
// オフの中身: 総括・昇降格・加齢と成長（衰え）・引退・契約が満了した選手
export function yearPreview(state) {
  if (state.phase !== 'seasonEnd') throw new Error('年度更新できる状態ではありません');
  const { world, moves, champions } = moveWorld(state);
  const level = [1, 2, 3].find((l) => world[l].some((c) => c.name === state.club.name));
  const players = [], retired = [];
  for (const source of state.players) {
    const p = structuredClone(source), age = ageOn(p.born, 0) + 1;
    p.born = bornFor(p.born, age);
    growMate(state.seed, state.season, state.club.name, p, age, level);
    Object.assign(p.play.cond, { form: 0, fatigue: 0, injury: null });
    (randomInt(state.seed, PP.retire, `${state.season}:${p.id}`, 0, 0, 99) < retireChance(age, overall(p), level) ? retired : players).push(p);
  }
  const expired = players.filter((p) => contractUntil(state, p) <= state.season).map((p) => p.id);
  // 年俸: 残る契約はそのまま。降格・昇格したら部の基準の比で下げる・上げる（finance.js の relegated・promoted）。
  // 満了の選手は更新後の額（能力と年齢の式の1割増し。降格・昇格したときは動かした額の1割増し）
  const before = new Map(state.players.map((p) => [p.id, salaryOf(state, p)]));
  const down = level < state.club.level, up = level > state.club.level, moved = down || up;
  let cut = 0, rise = 0; // 残る契約の引き下げ・引き上げの合計
  for (const p of players) {
    const old = before.get(p.id), low = down ? relegated(old, state.club.level, level) : up ? promoted(old, state.club.level, level) : old;
    if (!expired.includes(p.id)) { p.salary = low; cut += Math.max(0, old - low); rise += Math.max(0, low - old); continue; }
    const value = moved ? low * RAISE : salaryFor(overall(p), ageOn(p.born, 0), level) * RAISE;
    p.salary = Math.round(value / 10) * 10;
  }
  const summary = summaryOf(state, level), finance = settle(state, summary.rank, level);
  return { summary: { ...summary, target: finance.target, income: finance.income.total }, finance, cut, rise, champions, world, moves, level, players, retired, expired };
}
// 足りない位置から順に、架空の新人（18〜22歳）
function rookies(state, players, count, strength) {
  const season = state.season + 1, used = new Set(players.map((p) => p.name.join('|'))), out = [];
  for (let i = 0; i < count; i++) {
    const have = (role) => [...players, ...out].filter((p) => p.play.mainPosition === role).length;
    const short = (role) => (role === 'GK' && have('GK') < 2 ? 100 : QUOTA[role] - have(role));
    const role = Object.keys(QUOTA).sort((a, b) => short(b) - short(a))[0];
    const id = `pro:s${season}r${i}`, age = 18 + randomInt(state.seed, PP.rookie, id, 0, 0, 4);
    const target = Math.round(strength + DEPTH[Math.min(3, have(role))] - (25 - age) + randomInt(state.seed, PP.rookie, id, 1, -4, 4));
    const p = createClubPlayer(state.seed, { key: `pro#${season}`, id, role, target, age, no: 1, usedNames: used });
    p.play.season = { apps: 0, g: 0, a: 0 };
    out.push(p);
  }
  return out;
}
// オフの選択から翌季の名簿と支出を組み立てる（画面の残り予算と確定で同じ式を使う）。
// release: 放出する満了の選手の id。sign: [{ school, id }] 卒業生（school は読むだけ）。buy: 市場の選手の id
export function planSquad(state, preview, { release = [], sign = [], buy = [] } = {}, market = buy.length ? marketOf(state, preview) : []) {
  const season = state.season + 1;
  const gone = new Set(release);
  if (gone.size !== release.length || release.some((id) => !preview.expired.includes(id))) throw new Error('放出できるのは契約が満了した選手だけです');
  const players = preview.players.filter((p) => !gone.has(p.id)).map((p) => ({ ...p, play: { ...p.play } }));
  for (const p of players) p.contract = { until: preview.expired.includes(p.id) ? state.season + CONTRACT_YEARS : contractUntil(state, p) };
  const open = SQUAD_SIZE - players.length;
  if (sign.length + buy.length > open) throw new Error(`獲得できるのはあと${open}人です`);
  const signed = takenKeys(state), ids = new Set(state.players.map((p) => p.id));
  const join = (p) => { p.contract = { until: season + CONTRACT_YEARS - 1 }; players.push(p); };
  for (const { school, id } of sign) {
    const p = signPlayer(school, id, season, ids);
    const key = `${school.meta.seed}:${id}`;
    if (signed.has(key)) throw new Error('その卒業生はすでに獲得したことがあります');
    signed.add(key); ids.add(p.id);
    p.salary = salaryFor(overall(p), ageOn(p.born, 0), preview.level);
    join(p);
  }
  if (new Set(buy).size !== buy.length) throw new Error('市場の選手の指定が不正です');
  let fees = 0;
  for (const id of buy) {
    const offer = market.find((o) => o.player.id === id);
    if (!offer) throw new Error('市場にいない選手です');
    fees += offer.fee;
    join({ ...offer.player, play: { ...offer.player.play }, salary: offer.salary });
  }
  const strength = preview.world[preview.level].find((c) => c.name === state.club.name).strength;
  const fresh = rookies(state, players, SQUAD_SIZE - players.length, strength);
  for (const p of fresh) { p.salary = salaryFor(overall(p), ageOn(p.born, 0), preview.level); join(p); }
  const salaries = players.reduce((n, p) => n + p.salary, 0), budget = preview.finance.budget;
  return { players, signed, open, rookies: fresh.length, salaries, fees, budget, left: budget - salaries - fees };
}
export function startNextSeason(state, choice = {}) {
  const preview = yearPreview(state), season = state.season + 1;
  const { release = [], sign = [], buy = [] } = choice;
  const plan = planSquad(state, preview, choice), { players, signed } = plan;
  // 赤字の扱い（SHO 2026-12-09）: 予算を超える獲得はできない。更新で超えた分は翌季の予算から引く
  if ((sign.length || buy.length) && plan.left < 0) throw new Error('予算が足りないので獲得できません');
  if (players.filter((p) => p.play.mainPosition === 'GK').length < 2) throw new Error('GKが2人必要です。放出か獲得を見直してください');
  const gone = new Set(release);
  // 背番号: 残る選手はそのまま、新しい選手は空いた小さい番号
  const kept = new Set(preview.players.filter((p) => !gone.has(p.id)).map((p) => p.id));
  const numbers = new Set(players.filter((p) => kept.has(p.id)).map((p) => p.play.no));
  for (const p of players) {
    p.play.season = { apps: 0, g: 0, a: 0 };
    if (kept.has(p.id)) continue;
    let no = 1; while (numbers.has(no)) no++;
    p.play.no = no; numbers.add(no);
  }
  players.sort((a, b) => a.play.no - b.play.no);
  const next = structuredClone(state), level = preview.level;
  Object.assign(next, {
    players, season, round: 0, phase: 'season', matches: [], cupMatches: [], world: preview.world, signed: [...signed],
    history: [...(state.history ?? []), preview.summary],
    money: { budget: plan.budget, carry: preview.finance.carry, pop: preview.finance.pop, fees: plan.fees, misses: preview.finance.misses,
      target: targetFor(preview.world[level], state.club.name, players) },
    setup: { ...autoSetup(players, state.setup.formation, state.setup.tactics, state.setup.shape), ...Object.fromEntries(['shape', 'zones', 'roles', 'instr'].filter(k => state.setup[k] !== undefined).map(k => [k, structuredClone(state.setup[k])])) },
    league: { level, clubs: structuredClone(preview.world[level]), schedule: createSchedule(state.seed, level, 20, season), results: [] },
  });
  next.club.level = level;
  return next;
}

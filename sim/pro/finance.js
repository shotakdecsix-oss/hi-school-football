// GMの経営（B109 P3）。金額は万円の整数（ゲーム用の架空の値）。支出は年俸と移籍金だけ。
// 保存の money と players[].salary は版1の任意項目。無いセーブは、ここの式で同じ値を作る（読むだけでは書き換えない）。
import { overall } from '../success/player.js';
import { squadStrength } from '../success/club.js';
import { ageOn } from '../success/born.js';
import { THRESH, CLUB_CENTER } from '../success/consts.js';
import { cupPrizeRate } from './cup.js';

// 部（level 1=J3・2=J2・3=J1）ごとの値。SALARY は部の平均的な強さ・全盛期の年俸、BASE は収入の基準額
export const SALARY = { 1: 400, 2: 1200, 3: 3500 };
export const BASE = { 1: 10000, 2: 30000, 3: 88000 };
const INCOME = { share: 0.4, gate: 0.35, sponsor: 0.25 }; // 分配金・入場料・スポンサーの割合
export const SALARY_MIN = 120;
const DOUBLE = 14; // 総合力が DOUBLE 上がると年俸は2倍
export const CARRY_RATE = 0.5, CARRY_CAP = 0.1; // 余りの半分、翌季の部の基準収入の1割まで
export const RAISE = 1.1; // 契約更新の上乗せ
export const MISS_BY = 5, WARN_AT = 2; // 目標より MISS_BY 位以上下が「大きく下回る」。WARN_AT 季続くと警告
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round10 = (v) => Math.round(v / 10) * 10;

const ageK = (age) => (age <= 20 ? 0.6 : age <= 23 ? 0.8 : age <= 30 ? 1 : age <= 33 ? 0.85 : 0.7);
export const salaryFor = (ovr, age, level) => Math.max(SALARY_MIN, round10(SALARY[level] * ageK(age) * 2 ** ((ovr - THRESH[level] - CLUB_CENTER) / DOUBLE)));
// 降格後の年俸: 部の年俸の基準の比（約1/3）で下げる。下限より下げず、上がることはない（SHO 2026-12-09）
export const relegated = (salary, from, to) => Math.min(salary, Math.max(SALARY_MIN, round10((salary * SALARY[to]) / SALARY[from])));
// 昇格後の年俸: 部の基準の比で上げる（降格の逆。SHO 2026-12-09）
export const promoted = (salary, from, to) => Math.max(salary, round10((salary * SALARY[to]) / SALARY[from]));
export const salaryOf = (state, p) => p.salary ?? salaryFor(overall(p), ageOn(p.born, 0), state.club.level);
export const payroll = (state, players = state.players) => players.reduce((n, p) => n + salaryOf(state, p), 0);

// フロントの目標順位: リーグの中の戦力の順位より2つ下まで許す（最低でも18位以内）
export function targetFor(clubs, name, players) {
  const own = squadStrength(players);
  return clamp(clubs.filter((c) => c.name !== name && c.strength > own).length + 3, 1, 18);
}
// 人気の初期値: クラブの強さが部の中心より高いほど高い
const startPop = (state) => clamp(Math.round(50 + 5 * (state.league.clubs.find((c) => c.name === state.club.name).strength - THRESH[state.club.level] - CLUB_CENTER)), 15, 85);
export function moneyOf(state) {
  if (state.money) return state.money;
  const pop = startPop(state);
  return { budget: Math.max(round10(BASE[state.club.level] * (0.5 + pop / 100)), round10(payroll(state) * 1.1)), pop, fees: 0,
    target: targetFor(state.league.clubs, state.club.name, state.players), misses: 0 };
}
export const startMoney = (state) => ({ ...state, players: state.players.map((p) => ({ ...p, salary: salaryOf(state, p) })), money: moneyOf(state) });

const popChange = (rank, move) => (rank === 1 ? 12 : rank <= 3 ? 8 : rank <= 10 ? 2 : rank <= 16 ? -3 : -8) + (move > 0 ? 8 : move < 0 ? -10 : 0);
// 季末の収支。収入の基準は翌季の部、順位と人気は終わった季のもの。超過（赤字）は翌季の予算から引く。
export function settle(state, rank, nextLevel) {
  const m = moneyOf(state), spent = payroll(state) + m.fees;
  const pop = clamp(Math.round(50 + (m.pop - 50) * 0.9 + popChange(rank, nextLevel - state.club.level)), 0, 100);
  const popK = 0.5 + pop / 100, rankK = 1.2 - ((rank - 1) * 0.35) / 19, base = BASE[nextLevel];
  const income = { share: round10(base * INCOME.share), gate: round10(base * INCOME.gate * rankK * popK), sponsor: round10(base * INCOME.sponsor * popK) };
  income.cup = round10(BASE[state.club.level] * cupPrizeRate(state)); // カップ戦の賞金（その季の部の基準）。無ければ 0
  income.total = income.share + income.gate + income.sponsor + income.cup;
  const over = Math.max(0, spent - m.budget);
  const carry = Math.min(Math.floor(Math.max(0, m.budget - spent) * CARRY_RATE), Math.floor(base * CARRY_CAP));
  const missed = rank >= m.target + MISS_BY, misses = missed ? m.misses + 1 : 0;
  return { income, spent, over, carry, budget: Math.max(0, income.total - over) + carry, pop, popFrom: m.pop, target: m.target, rank, missed, misses, warn: misses >= WARN_AT };
}
export function yen(v) {
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  return a >= 10000 ? `${s}${Number((a / 10000).toFixed(2))}億` : `${s}${a}万`;
}

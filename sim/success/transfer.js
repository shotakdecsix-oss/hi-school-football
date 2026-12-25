// 移籍オファーと飛び級（段階4-a・設計 docs/設計/サクセス移籍とオファー.md）。
// オファーは年度更新（season.js）の最後に付き、オフの画面で答える（移籍する／残留）。乱数は状態を持たない rand（用途 2120 番台）。
import { NT_EXP, TIER, THRESH, ROLES, ROUNDS, CONTRACT_YEARS, EVAL_MIN, EVAL_MAX, MANAGER_EVAL_PULL, TRANSFER, TRANSFER_KINDS, SCOUT_NOISE } from './consts.js';
import { overall } from './player.js';
import { createTeammates, fitHeroNumber, seasonRequest } from './club.js';
import { createLeague } from './league.js';
import { expectedRole } from './offers.js';
import { openingDay } from './days.js';
import { heroAge } from './week.js';
import { styleFit } from './style.js';
import { carryTalk } from './interview.js';
import { P, rand } from './rng.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
// 代表の実績（B65 N-4）: 直近 NT_EXP.xferSeasons 季（終えた季 s まで）に呼ばれた最上位の代表の点。窓の招集（log）と大会（cups・途中の cup）を見る。代表の記録が無ければ 0
export function ntRepute(hero, s) {
  const nt = hero.nt;
  if (!nt) return 0;
  const from = s - NT_EXP.xferSeasons + 1, teams = [...(nt.log ?? []), ...(nt.cups ?? []), ...(nt.cup ? [nt.cup] : [])].filter((e) => e.season >= from && e.season <= s).map((e) => e.team);
  return Math.max(0, ...teams.map((t) => NT_EXP.xfer[t] ?? 0));
}
// いまのクラブの在籍季数（履歴の末尾で同じクラブが続く数）
export const tenure = (state) => { let n = 0; for (let i = state.history.length - 1; i >= 0 && state.history[i].club === state.club.name; i--) n++; return n; };
// その種類の行き先の段階。出せないときは null
const targetLevel = (kind, level) => (kind === 'same' ? level : kind === 'up' ? (level < TIER.J1 ? level + 1 : null) : (level === TIER.J3 ? TIER.J1 : null));

// 年度更新の直後の状態（season は次の季・history は終わった季まで）から、移籍オファー（0〜3件）を作る。contractLeft は更新前の契約の残り（満了の年 = 0）。
export function scoutTransfers(state, contractLeft) {
  const { seed, hero, club, world, history } = state, last = history.at(-1), s = last.season, level = club.level;
  const share = last.min / (ROUNDS * 90), age = heroAge(hero, openingDay(state.season));
  if (tenure(state) < TRANSFER.minTenure || last.eval < TRANSFER.minEval || share < TRANSFER.minShare) return [];
  const score = overall(hero), seen = score + rand(seed, P.xferScout, `${s}:${hero.id}`, 0, -SCOUT_NOISE, SCOUT_NOISE) + ntRepute(hero, s);
  const can = { same: true, up: level < TIER.J1 && seen >= THRESH[level + 1], jump: level === TIER.J3 && age <= TRANSFER.jumpAge && seen >= THRESH[level + 1] + TRANSFER.jumpMargin };
  const declined = state.offerLog.at(-1)?.season === s - 1 && state.offerLog.at(-1).chosen === null;
  const k = TRANSFER.contractK[Math.min(contractLeft, TRANSFER.contractK.length - 1)] * (declined ? TRANSFER.coolK : 1);
  const live = TRANSFER_KINDS.filter((kind) => can[kind] && rand(seed, P.xferRoll, `${s}:${hero.id}:${kind}`, 0, 0, 9999) < TRANSFER.chance[kind] * k * 100);
  if (!live.length) return [];
  const order = live.includes('same') ? live : [...live, 'same'];
  const count = rand(seed, P.xferCount, `${s}:${hero.id}`, 0, 1, TRANSFER.maxCount), used = new Set([club.name]), offers = [];
  for (let i = 0; i < count; i++) {
    const kind = order[i % order.length], to = targetLevel(kind, level);
    const pool = world[to].filter((c) => !used.has(c.name));
    if (!pool.length) continue;
    const c = pool[rand(seed, P.xferClub, `${s}:${hero.id}:${i}`, 0, 0, pool.length - 1)];
    used.add(c.name);
    offers.push({ id: `t${offers.length + 1}`, kind, level: to, club: c.name, strength: c.strength, style: c.style, role: expectedRole(score, c.strength) });
  }
  return offers.sort((a, b) => b.level - a.level || a.id.localeCompare(b.id));
}
const answerable = (state) => {
  if (state.phase !== 'offseason' || state.report?.dismissed || !state.transferOffers.length) throw new Error('移籍オファーに答えられる状態ではありません');
};
const logOf = (state, chosen) => ({ season: state.history.at(-1).season, age: state.report.age, offers: state.transferOffers.map((o) => ({ club: o.club, level: o.level, kind: o.kind })), chosen });
// 残留する（断る）。何も変わらず、次の年の条件も悪くならない
export function declineTransfers(state) {
  answerable(state);
  const next = structuredClone(state);
  next.offerLog.push(logOf(state, null));
  next.transferOffers = [];
  return next;
}
// 移籍する。新しいクラブ・チームメイト・監督。評価は前の季末から立場の初期値へ寄せる。契約は新しい立場の年数。キャンプへ進むのは startCamp
export function acceptTransfer(state, offerId) {
  answerable(state);
  const offer = state.transferOffers.find((o) => o.id === offerId);
  if (!offer) throw new Error('オファーがありません');
  const next = structuredClone(state), { season, hero, seed } = next, last = state.history.at(-1), from = state.club;
  next.offerLog.push(logOf(state, offer.club));
  next.transfers.push({ season: last.season, age: state.report.age, from: { club: from.name, level: from.level }, to: { club: offer.club, level: offer.level }, kind: offer.kind, ovr: Math.round(overall(hero) * 10) / 10 });
  next.league = createLeague(seed, offer.level, { clubs: next.world[offer.level], season });
  next.club = { name: offer.club, level: offer.level, role: offer.role, players: createTeammates(seed, offer.club, offer.strength, hero, { season, day: openingDay(season), real: next.real }) };
  if (next.real) fitHeroNumber(hero, next.club.players);
  next.manager = { style: offer.style, seasonRequest: seasonRequest(seed, offer.club, offer.style, hero.play.mainPosition, season) };
  hero.eval = clamp(Math.round(last.eval + MANAGER_EVAL_PULL * (ROLES[offer.role].eval - last.eval)) + styleFit(hero, offer.style), EVAL_MIN, EVAL_MAX);
  hero.contract = { until: season + CONTRACT_YEARS[offer.role] - 1 };
  if (hero.talk) hero.talk = carryTalk(hero.talk, { manager: false, mates: [] }); // 面談の信頼は新しい監督・チームメイトとは 0 から（選手 id は別のクラブでも m1〜 が重なるので引き継がない）
  next.transferOffers = [];
  return next;
}

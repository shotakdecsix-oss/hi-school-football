// 年度更新（設計 docs/設計/サクセス年度またぎ.md §2）。シーズン総括（phase 'seasonEnd'）のあとに1回だけ呼ぶ純関数。
// エンジンは使わない。乱数は状態を持たない rand（用途 2080 番台）。元の状態は変えず、新しい状態を返す。
// 順: 履歴 → 加齢（主人公の衰え）→ 引退（主人公）→ 昇降格（3リーグ）→ チームメイトの成長・引退 → 契約 → 監督交代 → 補強 → 持ち越し → 次の季の準備
import { AB, NAB } from '../../engine/abil.js';
import { STYLES } from '../../data/styles.js';
import { abilityCeiling } from '../youthAbility.js';
import { TIER, THRESH, CLUB_CENTER, CLUBS, ROUNDS, ROLES, EVAL_MIN, EVAL_MAX, DISMISS, RETIRE, PROMOTION, WORLD_PULL, WORLD_NOISE,
  MANAGER_CHANGE, MANAGER_EVAL_PULL, TURNOVER, YOUTH_HIRES, SQUAD_PULL, SQUAD_SHIFT_MAX, CONTRACT_RENEW, MORALE_BASE } from './consts.js';
import { createClubPlayer, overall } from './player.js';
import { DEPTH, squadStrength, seasonRequest } from './club.js';
import { createLeague, createSchedule, simpleScore, standings } from './league.js';
import { createOffers, expectedRole } from './offers.js';
import { squad } from './fixture.js';
import { seasonSummary } from './summary.js';
import { heroAge } from './week.js';
import { styleFit } from './style.js';
import { seasonStartDay, openingDay } from './days.js';
import { scoutTransfers } from './transfer.js';
import { carryTalk } from './interview.js';
import { sweepHeroArc } from './arc.js';
import { P, rand } from './rng.js';
import { ntCupJudge } from './ntCup.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const DECLINE = ['SPD', 'ACC', 'AGI', 'STM'].map((n) => AB[n]);
const DECLINE_FROM = 29, DECLINE_RATE = 1.2; // careers.js の growYear と同じ

// 引退の確率（%）。33歳から。ability は総合力が段階の目安を下回る分、absent はその季の離脱日数
export function retireChance(age, score, level, absent = 0) {
  if (age < RETIRE.from) return 0;
  if (age >= RETIRE.force) return 100;
  const chance = (age - RETIRE.from + 1) * RETIRE.perYear + clamp((THRESH[level] - score) * RETIRE.abilityK, 0, RETIRE.abilityMax) + (absent >= RETIRE.absentDays ? RETIRE.absentAdd : 0);
  return Math.min(RETIRE.cap, chance);
}
// 主人公の衰え: 29歳以降、走力・加速・敏捷・スタミナを年に (年齢−28)×1.2 下げる。成長は週ごとの式のまま（ここでは足さない）。
function decline(p, age) {
  if (age < DECLINE_FROM) return;
  for (const k of DECLINE) p.play.ab[k] = clamp(Math.round(p.play.ab[k] - (age - 28) * DECLINE_RATE), 10, 200);
}
// チームメイトの1年ぶんの成長・衰え（careers.js の growYear の写し。潜在に向かって近づく）
export function growMate(seed, season, club, p, age, level) {
  const gap = age <= 19 ? 0.28 : age === 20 ? 0.22 : age === 21 ? 0.16 : age === 22 ? 0.12 : age <= 24 ? 0.06 : 0, boost = 1 + 0.06 * level;
  for (let k = 0; k < NAB; k++) {
    if (k >= AB.GKR && p.play.mainPosition !== 'GK') continue;
    const cap = abilityCeiling(p, k), noise = rand(seed, P.mateGrow, `${club}:${p.id}`, season * 32 + k, -3, 3) / 10;
    let v = p.play.ab[k] + (cap - p.play.ab[k]) * Math.min(0.6, gap * boost) + noise;
    if (age >= DECLINE_FROM && DECLINE.includes(k)) v -= (age - 28) * DECLINE_RATE;
    p.play.ab[k] = clamp(Math.round(v), 10, 200);
  }
}
// 他のリーグを簡易モデルで1季回して、順位の並び（クラブ名）を返す
function simulatedOrder(seed, season, level, clubs) {
  const schedule = createSchedule(seed, level, CLUBS, season);
  const results = schedule.map((round, r) => round.map(([h, a]) => simpleScore(seed, `${season}:${level}:${r}:${h}-${a}`, clubs[h].strength, clubs[a].strength)));
  return standings({ clubs, schedule, results }, seed).map((t) => t.name);
}
// 昇降格と、他クラブの強さの1年。戻り値: 新しい world と、動いたクラブの一覧 [{name, from, to}]
function moveWorld(seed, season, world, ownLevel, ownOrder) {
  const order = {};
  for (const level of Object.keys(world).map(Number)) order[level] = level === ownLevel ? ownOrder : simulatedOrder(seed, season, level, world[level]);
  const moves = [];
  for (const { upper, lower, count } of PROMOTION) {
    for (const name of order[upper].slice(-count)) moves.push({ name, from: upper, to: lower });
    for (const name of order[lower].slice(0, count)) moves.push({ name, from: lower, to: upper });
  }
  const moved = new Map(moves.map((m) => [m.name, m])), out = { 1: [], 2: [], 3: [] };
  for (const level of [1, 2, 3]) for (const c of world[level]) {
    const m = moved.get(c.name), to = m?.to ?? level;
    out[to].push({ ...c, strength: c.strength + (m ? Math.round((THRESH[to] - THRESH[level]) / 2) : 0) });
  }
  // 段階の中心へ戻る＋ノイズ
  for (const level of [1, 2, 3]) for (const c of out[level])
    c.strength = Math.round(c.strength + WORLD_PULL * (THRESH[level] + CLUB_CENTER - c.strength) + rand(seed, P.worldNoise, `${season}:${c.name}`, 0, -WORLD_NOISE, WORLD_NOISE));
  return { world: out, moves };
}
const fullName = (p) => p.name.join(' ');

export function advanceYear(state) {
  if (state.phase !== 'seasonEnd') throw new Error('年度更新できる状態ではありません');
  const { seed, season: s } = state, next = structuredClone(state), hero = next.hero, club = next.club;
  const start = seasonStartDay(s + 1), open = openingDay(s + 1), level0 = club.level, heroOld = [...hero.play.ab];
  // ① 履歴（その季の要約）
  const table = standings(state.league, seed), rank = table.find((t) => t.name === club.name).rank, sum = seasonSummary(state);
  next.history.push({ season: s, age: heroAge(hero, state.clock.day), club: club.name, level: level0, role: club.role, rank, apps: sum.apps, min: sum.min,
    goals: sum.goals, assists: sum.assists, rating: sum.rating, eval: hero.eval, ovr: Math.round(overall(hero) * 10) / 10, learned: sum.learned.length, absent: hero.absent,
    seasonMet: sum.request.season.achieved });
  // ③ 主人公の衰え → ④ 引退
  const age = heroAge(hero, open);
  decline(hero, age);
  const gains = hero.play.ab.map((v, k) => [k, heroOld[k], v]).filter(([, a, b]) => a !== b);
  const chance = retireChance(age, overall(hero), level0, hero.absent);
  if (rand(seed, P.retire, `${s}:${hero.id}`, 0, 0, 99) < chance) {
    next.phase = 'retired';
    next.report = { season: s, age, retired: true, chance, rank, gains, seasons: next.history.length };
    return next;
  }
  // ② 昇降格（3リーグ）
  const { world, moves } = moveWorld(seed, s, state.world, level0, table.map((t) => t.name));
  const level = moves.find((m) => m.name === club.name)?.to ?? level0, target = world[level].find((c) => c.name === club.name).strength;
  const relegated = level < level0, strengthBefore = squadStrength(squad(state));
  // チームメイトの成長と引退
  const retiredMates = [];
  for (const p of club.players) {
    const a = heroAge(p, open);
    growMate(seed, s, club.name, p, a, level);
    if (rand(seed, P.retire, `${s}:${club.name}:${p.id}`, 0, 0, 99) < retireChance(a, overall(p), level)) retiredMates.push(p);
  }
  // ⑤ 契約
  const contract = { ...hero.contract };
  let dismissed = false;
  if (contract.until <= s) {
    const recent = next.history.slice(-DISMISS.seasons), share = recent.reduce((n, h) => n + h.min, 0) / (recent.length * ROUNDS * 90);
    dismissed = hero.eval <= DISMISS.eval && share < DISMISS.minShare && squadStrength(squad(next)) - overall(hero) >= DISMISS.gap;
    if (!dismissed) contract.until = s + CONTRACT_RENEW;
  }
  // ⑥ 監督交代・⑦ 補強（解雇のときは、いまのクラブのことは進めない）
  const managerChanged = !dismissed && rand(seed, P.mgrChange, `${s}`, 0, 0, 99) < (relegated ? MANAGER_CHANGE.relegated : MANAGER_CHANGE.other);
  const styles = Object.keys(STYLES);
  const style = managerChanged ? styles[rand(seed, P.mgrStyle, `${s}`, 0, 0, styles.length - 1)] : next.manager.style;
  const joined = [];
  if (!dismissed) {
    const value = (p) => overall(p) + 0.5 * Math.max(0, p.pot - overall(p)), gone = new Set(retiredMates.map((p) => p.id));
    const extra = Math.max(0, rand(seed, P.turnover, `${s}`, 0, TURNOVER[0], TURNOVER[1]) - gone.size);
    for (const p of club.players.filter((q) => !gone.has(q.id)).sort((a, b) => value(a) - value(b) || a.id.localeCompare(b.id)).slice(0, extra)) gone.add(p.id);
    const youth = rand(seed, P.hireAge, `${s}`, 0, YOUTH_HIRES[0], YOUTH_HIRES[1]), used = new Set(squad(next).map((p) => p.name.join('|')));
    let n = 0;
    club.players = club.players.map((p) => {
      if (!gone.has(p.id)) return p;
      const i = n++, role = p.play.mainPosition, mates = club.players.filter((q) => q.play.mainPosition === role).sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id));
      const newAge = i < youth ? 18 : rand(seed, P.hireAge, `${s}:${i}`, 1, 20, 27), id = `h${s + 1}n${i}`, key = `${club.name}#${s + 1}`;
      const t = Math.round(target + DEPTH[Math.min(3, mates.findIndex((q) => q.id === p.id))] - Math.max(0, 25 - newAge) + rand(seed, P.mateAb, `${key}:${id}`, 100, -4, 4));
      const hire = createClubPlayer(seed, { key, id, role, target: t, age: newAge, no: p.play.no, usedNames: used });
      hire.born += open;
      joined.push(hire);
      return hire;
    });
    // 新しい水準へ寄せる（昇降格・成長のずれ）。チームメイトの能力を一律にずらす（GK の専用能力は外野手では動かさない）
    const shift = clamp(Math.round((target - squadStrength(squad(next))) * SQUAD_PULL), -SQUAD_SHIFT_MAX, SQUAD_SHIFT_MAX);
    if (shift) for (const p of club.players) {
      p.play.ab = p.play.ab.map((v, i) => (i >= AB.GKR && p.play.mainPosition !== 'GK' ? v : clamp(v + shift, 10, 200)));
      p.pot = clamp(p.pot + shift, 0, 200);
    }
  }
  // ⑧ 持ち越し: 調子・疲労・怪我はリセット、士気は半分戻す。意識・練習の予定は切れる
  for (const p of squad(next)) Object.assign(p.play.cond, { form: 0, fatigue: 0, injury: null, morale: Math.round((p.play.cond.morale + MORALE_BASE) / 2) });
  hero.focus = null; hero.absent = 0; hero.adapt = 0; hero.contract = contract;
  if (hero.talk) hero.talk = carryTalk(hero.talk, { manager: !managerChanged, mates: club.players.map((p) => p.id) }); // 信頼: 監督が替われば監督ぶんを、去った選手ぶんを外す
  next.plan = null; next.camp = null; next.subMatches = []; next.cupMatches = [];
  // 評価: 前年末と新しい立場の初期値の平均。監督交代のときは初期値へ寄せる
  const strengthAfter = squadStrength(squad(next)), role = expectedRole(overall(hero), strengthAfter), evalBefore = hero.eval;
  hero.eval = clamp(Math.round(evalBefore + (managerChanged ? MANAGER_EVAL_PULL : 0.5) * (ROLES[role].eval - evalBefore)) + (dismissed ? 0 : styleFit(hero, style)), EVAL_MIN, EVAL_MAX);
  world[level].find((c) => c.name === club.name).strength = dismissed ? target : strengthAfter;
  // ⑨ 次の季の準備
  Object.assign(next, { world, season: s + 1, round: 0, clock: { day: start }, phase: 'offseason', matches: [] });
  Object.assign(club, { level, role: dismissed ? club.role : role });
  next.league = createLeague(seed, level, { clubs: world[level], season: s + 1 });
  next.manager = { style, seasonRequest: seasonRequest(seed, club.name, style, hero.play.mainPosition, s + 1) };
  sweepHeroArc(next, { managerChanged }); // 続きもの: 相手の退団・監督交代で中断（B79-A5a）
  if (dismissed) next.offers = createOffers(seed, hero, { world, exclude: club.name, salt: s + 1 });
  next.report = { season: s, age, retired: false, rank, level: { from: level0, to: level }, moves: moves.map((m) => [m.name, m.from, m.to]), gains,
    mates: { retired: retiredMates.map(fullName), joined: joined.map(fullName) }, contract: { until: contract.until, renewed: contract.until > state.hero.contract.until, dismissed },
    dismissed, manager: { changed: managerChanged, style }, role: { from: state.club.role, to: club.role }, eval: { from: evalBefore, to: hero.eval },
    strength: { from: strengthBefore, to: strengthAfter },
    sign: level < TIER.J1 && overall(hero) >= THRESH[level + 1] };
  // 移籍オファー（段階4-a）。解雇の年は入団オファーの画面なので出さない。兆し（sign）のうち実際にオファーになったものを数える
  if (!dismissed) ntCupJudge(next, { s, age, matches: state.matches }); // 代表の大会の招集（B65 N-3。移籍の見立てより先）。呼ばれたら hero.nt.cup
  next.transferOffers = dismissed ? [] : scoutTransfers(next, Math.max(0, state.hero.contract.until - s));
  next.report.offers = next.transferOffers.length;
  return next;
}

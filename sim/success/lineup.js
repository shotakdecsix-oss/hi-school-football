// CPU 監督の起用（設計書 6.4）: 点数＝ポジションでの能力×調子＋評価×係数−疲れ。主人公以外の評価は、能力から見た立場の値。
import { roleAbilityAverage } from '../players.js';
import { positionFactor, slotPositions } from '../friendly.js';
import { formFactor } from '../condition.js';
import { ROLES, EVAL_K, BENCH_SIZE, STYLE_FORMATION, REST_FROM, REST_K } from './consts.js';
import { HERO_ID, overall } from './player.js';
import { expectedRole } from './offers.js';
import { squadStrength } from './club.js';
import { injured } from '../injuries.js';

export function createScorer(players) {
  const strength = squadStrength(players.filter((p) => p.id !== HERO_ID));
  const evals = new Map(players.map((p) => [p.id, p.id === HERO_ID ? p.eval : ROLES[expectedRole(overall(p), strength)].eval]));
  return (p, pos) => roleAbilityAverage(p.play.ab, pos) * positionFactor(p, pos) * formFactor(p.play.cond.form) + evals.get(p.id) * EVAL_K -
    Math.max(0, p.play.cond.fatigue - REST_FROM) * REST_K;
}
// 健康な選手だけで 11人（GK1＋外野手10）の先発を組めるか。足りないまま selectLineup に渡すと例外になるので、組む前に見る（サブ組の試合・キャンプの練習試合）。
export function canLineup(players, day) {
  const healthy = players.filter((p) => !injured(p, day));
  return healthy.some((p) => p.play.mainPosition === 'GK') && healthy.filter((p) => p.play.mainPosition !== 'GK').length >= 10;
}
// 戻り値: starters[枠0〜10]・bench（先頭は控えGK）。forceBench の選手はメンバー外にしない。
// forceStart の選手は必ず先発にする（怪我で離脱中なら対象外）。
// day を渡すと、その日に怪我で離脱中の選手は選ばない（健康な GK がいないときだけ、離脱中の GK を使う）。
// rotate（カップ戦のルヴァン杯）: 通常の先発11人に入らない選手の点数に、この値を足す（出番の少ない選手・若手を多く使う）。0 なら従来と同じ。
// benchSize は控えの人数（省くとサクセスの 7。日本代表 15・プロ 9 は呼ぶ側が渡す）。
// formation を省くと監督のスタイルの陣形（プロモードは利用者が陣形を選ぶ）。
export function selectLineup(all, style, { forceBench, forceStart, day, rotate = 0, formation = STYLE_FORMATION[style], benchSize = BENCH_SIZE, shape } = {}) {
  const positions = slotPositions(formation, shape), base = createScorer(all);
  const regular = rotate ? new Set(selectLineup(all, style, { forceBench, forceStart, day, formation }).starters) : null;
  const score = rotate ? (p, pos) => base(p, pos) + (regular.has(p) ? 0 : rotate) : base;
  const isGk = (p) => p.play.mainPosition === 'GK';
  const healthy = all.filter((p) => day === undefined || !injured(p, day));
  const players = healthy.some(isGk) ? healthy : [...healthy, ...all.filter(isGk)];
  const best = (list, pos) => list.reduce((a, b) => { const d = score(b, pos) - score(a, pos); return d > 0 || d === 0 && b.id < a.id ? b : a; });
  const starters = Array(11).fill(null);
  // forceStart の選手（サブ組の試合の主人公）は、先に一番合う枠へ入れる
  const forcedStart = forceStart && players.find((p) => p.id === forceStart);
  const forcedGk = forcedStart && isGk(forcedStart);
  starters[0] = forcedGk ? forcedStart : best(players.filter(isGk), 'GK');
  let pool = players.filter((p) => !isGk(p) && p !== forcedStart);
  // 空いている枠と残りの選手の組で、点数が一番高いものから決める
  const open = new Set(positions.map((_, i) => i).slice(1));
  if (forcedStart && !forcedGk) {
    const slot = [...open].reduce((a, b) => (score(forcedStart, positions[b]) > score(forcedStart, positions[a]) ? b : a));
    starters[slot] = forcedStart;
    open.delete(slot);
  }
  while (open.size) {
    let pick;
    for (const slot of open) {
      const p = best(pool, positions[slot]), v = score(p, positions[slot]);
      if (!pick || v > pick.v) pick = { slot, p, v };
    }
    starters[pick.slot] = pick.p;
    open.delete(pick.slot);
    pool = pool.filter((p) => p !== pick.p);
  }
  const reach = new Map(pool.map((p) => [p, Math.max(...positions.slice(1).map((pos) => score(p, pos)))]));
  pool.sort((a, b) => reach.get(b) - reach.get(a) || a.id.localeCompare(b.id));
  const keeper = players.filter((p) => isGk(p) && p !== starters[0]);
  const bench = keeper.length ? [best(keeper, 'GK')] : [];
  bench.push(...pool.slice(0, benchSize - bench.length));
  // 枠が余れば残りのGKも入れる（日本代表は招集した先発以外の全員）
  if (benchSize > BENCH_SIZE) bench.push(...keeper.filter((p) => !bench.includes(p)).sort((a, b) => score(b, 'GK') - score(a, 'GK') || a.id.localeCompare(b.id)).slice(0, benchSize - bench.length));
  const forced = forceBench && players.find((p) => p.id === forceBench);
  if (forced && !starters.includes(forced) && !bench.includes(forced)) bench[bench.length - 1] = forced;
  return { formation, starters, bench };
}

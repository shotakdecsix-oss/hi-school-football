// Jリーグモードのカップ戦（B109 P4）: ルヴァン杯・天皇杯（SHO 2026-12-09）。所属部の20クラブから16クラブの1発勝負（定数はサクセスの CUPS と共通）。
// 保存するのは自クラブの試合の記録（state.cupMatches。版1の任意項目）だけ。組み合わせと他クラブの試合は、シード・季・クラブの強さから毎回同じに決まる。
// 日程はリーグ戦と同じ週（カップ戦が先。リーグ戦は5日目・カップ戦は3日目）。同点は強さと無関係の抽選（PK 扱い）。
// sim/success/cup.js と同じ式（主人公・サクセスの状態に依存しない形）。state.js・finance.js を import しない（循環を避ける）。
import { RULES } from '../../data/rules.js';
import { CUPS, CUP_FIELD, CUP_STAGES } from '../success/consts.js';
import { simpleScore } from '../success/league.js';
import { randomInt } from '../rng.js';
import { PP, CUP_PRIZE } from './consts.js';

export const cupRules = (id) => ({ ...RULES.league, ...CUPS[id].rules });
export const cupName = (id, stage) => `${CUPS[id].name} ${CUP_STAGES[stage]}`;
const ownOf = (state) => state.league.clubs.findIndex((c) => c.name === state.club.name);
const records = (state, id) => (state.cupMatches ?? []).filter((m) => m.cup === id && m.season === state.season);
export const cupSeed = (state, tie) => randomInt(state.seed, PP.cupSeed, `${state.season}:${tie.cup}:${tie.stage}`, 0, 0, 999999999);

// 出場16クラブの並び（クラブ番号）。(0,1)(2,3)… が1回戦の組み合わせ。自クラブは必ず入る。
export function cupDraw(state, id) {
  const own = ownOf(state), key = `${state.season}:${id}:${state.league.level}`, order = state.league.clubs.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = randomInt(state.seed, PP.cupDraw, key, i, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const field = order.slice(0, CUP_FIELD);
  if (!field.includes(own)) field[randomInt(state.seed, PP.cupDraw, key, 100, 0, CUP_FIELD - 1)] = own;
  return field;
}
const coin = (state, id, stage, home, away) => randomInt(state.seed, PP.cupPk, `${state.season}:${id}:${stage}:${home}-${away}`, 0, 0, 1);

// 1つの大会の組み合わせと結果。自クラブの試合の記録がある段階までは確定、その先は自クラブの試合が済むまで組めない。
// 戻り値: { id, name, stages: [{ name, ties: [{ home, away, own, score, pk, winner, forfeit? }] }], next, out, champion }
//   score・pk は [ホーム, アウェー]（保存の記録は自クラブ目線）。winner は勝ったクラブ番号。next は自クラブの次の試合 { stage, week, home, away, isHome }（無ければ null）。
//   out は自クラブが敗退した段階の番号（残っているか未出場なら null）。champion は自クラブの優勝。
//   記録が無いまま週が過ぎた試合（この版より前に始めたセーブの途中の季）は、不戦敗として敗退にする。
export function cupBracket(state, id) {
  const own = ownOf(state), recs = records(state, id), stages = [];
  let alive = cupDraw(state, id), next = null, out = null;
  for (let stage = 0; alive.length > 1; stage++) {
    const ties = [], winners = [];
    for (let k = 0; k < alive.length; k += 2) {
      const home = alive[k], away = alive[k + 1], tie = { home, away, own: home === own || away === own, score: null, pk: null, winner: null };
      if (tie.own) {
        const rec = recs.find((m) => m.stage === stage), week = CUPS[id].weeks[stage], other = own === home ? away : home;
        if (rec) {
          // 記録の score・pk は自クラブ目線 [自, 相手]。ここでは [ホーム, アウェー] にそろえる
          const flip = own !== home, turn = (v) => (v ? (flip ? [v[1], v[0]] : [...v]) : null);
          Object.assign(tie, { score: turn(rec.score), pk: turn(rec.pk), winner: rec.won ? own : other });
          if (!rec.won) out = stage;
        } else if (state.phase !== 'season' || week < state.round) { Object.assign(tie, { winner: other, forfeit: true }); out = stage; }
        else next = { stage, week, home, away, isHome: home === own };
      } else {
        tie.score = simpleScore(state.seed, `${state.season}:cup:${id}:${stage}:${home}-${away}`, state.league.clubs[home].strength, state.league.clubs[away].strength);
        tie.winner = tie.score[0] !== tie.score[1] ? (tie.score[0] > tie.score[1] ? home : away) : coin(state, id, stage, home, away) ? home : away;
      }
      ties.push(tie); winners.push(tie.winner);
    }
    stages.push({ name: CUP_STAGES[stage], ties });
    if (next) break;
    alive = winners;
  }
  return { id, name: CUPS[id].name, stages, next, out, champion: !next && out === null && alive.length === 1 && alive[0] === own };
}
// 今週（state.round の週）に自クラブのカップ戦があれば { cup, stage, round, home, away, isHome, opponent }、無ければ null
export function cupFixture(state) {
  if (state.phase !== 'season') return null;
  for (const id of Object.keys(CUPS)) {
    const { next } = cupBracket(state, id);
    if (next && next.week === state.round) return { cup: id, stage: next.stage, round: state.round, home: next.home, away: next.away, isHome: next.isHome, opponent: state.league.clubs[next.isHome ? next.away : next.home].name };
  }
  return null;
}
// 自クラブの各大会の成績（画面・総括用）。status: '優勝' '敗退' '勝ち残り'（出番なしのまま過ぎたら '不参加'）
export function cupResults(state) {
  return Object.keys(CUPS).map((id) => {
    const b = cupBracket(state, id), played = records(state, id);
    return { id, name: b.name, played: played.length, reached: played.length ? CUP_STAGES[played.at(-1).stage] : null, status: b.champion ? '優勝' : b.out !== null ? (played.length ? '敗退' : '不参加') : '勝ち残り', out: b.out };
  });
}
// 結果（自クラブ目線 [自, 相手]・PK）から勝ち負け。同点でPKの記録も無いとき（簡易の結果）は抽選
export function cupWon(state, tie, score, pk) {
  if (score[0] !== score[1]) return score[0] > score[1];
  if (pk && pk[0] !== pk[1]) return pk[0] > pk[1];
  return coin(state, tie.cup, tie.stage, tie.home, tie.away) === (tie.isHome ? 1 : 0);
}
// その季の賞金（万円）。勝った段階ごとに CUP_PRIZE の割合 × 収入の基準
export const cupPrizeRate = (state) => (state.cupMatches ?? []).filter((m) => m.season === state.season && m.won).reduce((n, m) => n + (CUP_PRIZE[m.stage] ?? 0), 0);


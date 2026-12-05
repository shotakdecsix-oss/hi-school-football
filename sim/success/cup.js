// カップ戦（B31 案A）: ルヴァン杯・天皇杯。所属リーグの20クラブから16クラブの1発勝負トーナメント（定数は consts.js の CUPS）。
// 保存するのは自クラブの試合の記録（state.cupMatches）だけ。組み合わせと他クラブの試合は、シード・季・クラブの強さから毎回同じに決まる。
// 他クラブどうしの結果はリーグ戦と同じ簡易モデル。同点は強さと無関係の抽選（PK 扱い）。
import { RULES } from '../../data/rules.js';
import { CUPS, CUP_FIELD, CUP_STAGES } from './consts.js';
import { simpleScore } from './league.js';
import { clubStrength, ownIndex } from './fixture.js';
import { P, rand } from './rng.js';

export const cupRules = (id) => ({ ...RULES.league, ...CUPS[id].rules });
export const cupName = (id, stage) => `${CUPS[id].name} ${CUP_STAGES[stage]}`;
export const cupSeed = (state, tie) => rand(state.seed, P.cupSeed, `${state.season}:${tie.cup}:${tie.stage}`, 0, 0, 999999999);

// 出場16クラブの並び（クラブ番号）。(0,1)(2,3)… が1回戦の組み合わせ。自クラブは必ず入る。
export function cupDraw(state, id) {
  const own = ownIndex(state), key = `${state.season}:${id}:${state.league.level}`, order = state.league.clubs.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = rand(state.seed, P.cupDraw, key, i, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const field = order.slice(0, CUP_FIELD);
  if (!field.includes(own)) field[rand(state.seed, P.cupDraw, key, 100, 0, CUP_FIELD - 1)] = own;
  return field;
}
// 同点（PK 扱い）の勝者: 抽選。鍵に対戦を含めるので、毎回同じ。
const coin = (state, id, stage, home, away) => rand(state.seed, P.cupPk, `${state.season}:${id}:${stage}:${home}-${away}`, 0, 0, 1);

// 1つの大会の組み合わせと結果。自クラブの試合の記録がある段階までは確定、その先は自クラブの試合が済むまで組めない。
// 戻り値: { id, name, stages: [{ name, ties: [{ home, away, own, score, pk, winner }] }], next, out, champion }
//   score は [ホーム, アウェー]。winner は勝ったクラブ番号。next は自クラブの次の試合 { stage, week, home, away, isHome }（無ければ null）。
//   out は自クラブが敗退した段階の番号（残っているか未出場なら null）。champion は自クラブの優勝。
export function cupBracket(state, id) {
  const own = ownIndex(state), records = state.cupMatches.filter((m) => m.cup === id && m.season === state.season), stages = [];
  let alive = cupDraw(state, id), next = null, out = null;
  for (let stage = 0; alive.length > 1; stage++) {
    const ties = [], winners = [];
    for (let k = 0; k < alive.length; k += 2) {
      const home = alive[k], away = alive[k + 1], tie = { home, away, own: home === own || away === own, score: null, pk: null, winner: null };
      if (tie.own) {
        const rec = records.find((m) => m.stage === stage);
        if (rec) {
          const flip = rec.home !== home;
          Object.assign(tie, { score: flip ? [rec.score[1], rec.score[0]] : [...rec.score], pk: rec.pk ? (flip ? [rec.pk[1], rec.pk[0]] : [...rec.pk]) : null, winner: rec.won ? own : own === home ? away : home });
          if (!rec.won) out = stage;
        } else next = { stage, week: CUPS[id].weeks[stage], home, away, isHome: home === own };
      } else {
        tie.score = simpleScore(state.seed, `${state.season}:cup:${id}:${stage}:${home}-${away}`, clubStrength(state, home), clubStrength(state, away));
        tie.winner = tie.score[0] !== tie.score[1] ? (tie.score[0] > tie.score[1] ? home : away) : coin(state, id, stage, home, away) ? home : away;
      }
      ties.push(tie); winners.push(tie.winner);
    }
    stages.push({ name: CUP_STAGES[stage], ties });
    if (next) break;
    alive = winners;
  }
  return { id, name: CUPS[id].name, stages, next, out, champion: !next && alive.length === 1 && alive[0] === own };
}
// 今週（state.round の週）に自クラブのカップ戦があれば { cup, stage, round, home, away, isHome }、無ければ null
export function cupFixture(state) {
  if (state.phase !== 'season') return null;
  for (const id of Object.keys(CUPS)) {
    const { next } = cupBracket(state, id);
    if (next && next.week === state.round) return { cup: id, stage: next.stage, round: state.round, home: next.home, away: next.away, isHome: next.isHome };
  }
  return null;
}
// 自クラブの各大会の成績（総括・画面用）。reached: 最後に出た段階の名前、status: '優勝' '敗退' '勝ち残り'
export function cupResults(state) {
  return Object.keys(CUPS).map((id) => {
    const b = cupBracket(state, id), played = state.cupMatches.filter((m) => m.cup === id && m.season === state.season);
    return { id, name: b.name, played: played.length, reached: played.length ? CUP_STAGES[played.at(-1).stage] : null, status: b.champion ? '優勝' : b.out !== null ? '敗退' : '勝ち残り', out: b.out };
  });
}
// 結果（自クラブ目線 [自, 相手]・PK）から勝ち負け。同点でPKの記録も無いとき（簡易の結果）は抽選
export function cupWon(state, tie, score, pk) {
  if (score[0] !== score[1]) return score[0] > score[1];
  if (pk && pk[0] !== pk[1]) return pk[0] > pk[1];
  return coin(state, tie.cup, tie.stage, tie.home, tie.away) === (tie.isHome ? 1 : 0);
}

// 試合後の判定: 要求の達成・練習の成果・採点（設計書 4.1・6.2・6.3）。
// 試合の統計（getStats の主人公の行）・試合の記録（省略していない全部の出来事）・主人公の吹き出しだけを読む。状態を変えない。
import { HZ } from '../matchSession.js';
import { LATE_MIN } from './consts.js';
import { EV, HL } from '../../engine/consts.js';
import { CUE, PLAYC, RESC, INSTRC, TRAIT_IDX } from '../../engine/cue.js';

const SEC = HZ, MIN = 60 * HZ;
const NEAR = 15 * SEC; // 吹き出しからシュートまで
export const RECEIVE = 6 * SEC; // ロングフィードを味方が受けるまで
const SOON = 3 * SEC; // 吹き出しと、そのシュート自体
export const FAR = 16; // ミドルシュート: ゴール中央からの距離（m）
const MIND_SPAN = { clutch: 90 * SEC, late_hero: 120 * SEC }; // 気質の吹き出しが続く時間（engine/match.js の間隔）

// 主人公の出場中の出来事を、判定しやすい形にまとめる
export function matchFacts({ events, cues, stats, spell, min, lateDefense = 0, received = [], choices = [] }) {
  const end = events.find((e) => e[1] === EV.FULL)?.[0] ?? events.at(-1)?.[0] ?? 0;
  const from = spell ? spell.from : 0, to = spell ? Math.min(spell.to, end) : 0;
  const on = (t) => !!spell && t >= from && t <= to;
  const score = [0, 0], shots = [], goals = [];
  events.forEach((e, i) => {
    if (e[1] === EV.GOAL) { goals.push({ t: e[0], team: e[2], by: e[3], assist: e[4], og: !!e[5] }); score[e[2]]++; }
    if (e[1] !== EV.SHOT) return;
    const [t, , team, who, xg, x, y, type] = e;
    let target = false;
    for (let j = i + 1; j < events.length && events[j][0] - t <= 6 * SEC; j++) {
      const f = events[j];
      if (f[1] === EV.SHOT || f[1] === EV.MISS) break;
      if (f[1] === EV.SAVE && f[2] !== team || f[1] === EV.GOAL && f[2] === team && !f[5]) { target = f[1]; break; }
    }
    const dx = HL - Math.abs(x);
    shots.push({ t, team, who, xg, type, target: !!target, goal: target === EV.GOAL, dist: Math.sqrt(dx * dx + y * y) });
  });
  const mine = shots.filter((s) => s.team === 0 && spell && s.who === spell.slot && on(s.t));
  const mates = shots.filter((s) => s.team === 0 && !(spell && s.who === spell.slot && on(s.t)));
  const cue = (kind, code) => cues.filter((c) => c[1] === kind && (code === undefined || c[2] === code)).map((c) => c[0]);
  // ボールを奪った場面の時刻は、記録に無いので吹き出し（きれいに奪った・止めた）で数える
  const tackles = cue(CUE.RESULT, RESC.TACKLE);
  // 決定的なパス（キーパス）の時刻も記録に無い: 本人のスルーパス・クロスから15秒以内に味方のシュート、で代える
  const keys = cues.filter((c) => c[1] === CUE.PLAY && (c[2] === PLAYC.THROUGH || c[2] === PLAYC.CROSS) && mates.some((s) => s.t >= c[0] && s.t - c[0] <= NEAR)).map((c) => c[0]);
  const scoreAt = (t) => goals.filter((g) => g.t < t).reduce((a, g) => (a[g.team]++, a), [0, 0]);
  const conceded = goals.filter((g) => g.team === 1 && on(g.t));
  return { hasCues: cues.length > 0, received, choices, events, cue, stats: stats ?? {}, spell, min, end, from, to, on, shots, mine, mates, tackles, keys, goals, conceded, score, scoreAt,
    // 終盤の始まり（前半の追加時間のぶん後ろへ）と、終盤に奪った・インターセプトした数
    late: (events.find((e) => e[1] === EV.HALF)?.[0] ?? 45 * MIN) + (LATE_MIN - 45) * MIN, lateDefense };
}
// 90分換算で n 以上か（出場時間で割り戻す。下限は10分ぶん）
const per90 = (value, n, min) => value * 90 >= n * Math.max(10, Math.min(90, min)) - 1e-9;
// 主人公がセットプレー（コーナー・直接FK・FK）を蹴ってから15秒以内に、味方か本人のシュート
const setPieceShot = (f) => f.events.some((e) => e[1] === EV.RESTART && e[3] === f.spell.slot && [3, 4, 5].includes(e[2]) && f.on(e[0]) &&
  f.shots.some((s) => s.team === 0 && s.t >= e[0] && s.t - e[0] <= NEAR));
const notLeading = (f, t) => { const s = f.scoreAt(t); return s[0] <= s[1]; };
// 要求の判定。ctx.markSlot: マンマークの相手の持ち場
const REQUEST = {
  run_behind: (f) => per90(f.mine.length, 2, f.min) && per90(f.stats.xg ?? 0, 0.3, f.min),
  cut_in: (f) => per90(f.mine.length, 2, f.min),
  one_touch: (f) => passRate(f, 0.8) && (f.stats.key ?? 0) >= 1,
  long_shot: (f) => f.mine.some((s) => s.dist > FAR),
  long_feed: (f) => per90(f.stats.fwdOk ?? 0, 4, f.min),
  body_block: (f) => per90((f.stats.tklW ?? 0) + (f.stats.int ?? 0), 3, f.min),
  free_kick: (f) => setPieceShot(f) || f.mine.some((s) => s.type === 1) || per90(f.stats.key ?? 0, 1.5, f.min),
  // 終盤に出ていた時間で割り戻す（終盤は約22分。下限10分）
  late_hero: (f) => {
    const mins = (f.to - Math.max(f.from, f.late)) / MIN;
    if (mins <= 0) return false;
    const n = f.mine.filter((s) => s.t >= f.late).length + f.lateDefense;
    return n >= Math.max(1, Math.round(2 * Math.max(10, Math.min(22.5, mins)) / 22.5));
  },
  // 同点かビハインドのときの、本人のシュートか決定的なパス
  clutch: (f) => f.mine.some((s) => notLeading(f, s.t)) || f.keys.some((t) => notLeading(f, t)),
  instr_forward: (f) => per90(f.mine.length, 8, f.min),
  instr_back: (f) => per90((f.stats.tklW ?? 0) + (f.stats.int ?? 0), 3, f.min) && f.conceded.length <= 1,
  instr_shoot: (f) => (f.stats.sot ?? 0) >= 1,
  instr_keep: (f) => passRate(f, 0.88),
  instr_free: (f) => per90(f.stats.tch ?? 0, 40, f.min) && (f.stats.key ?? 0) >= 1,
  instr_mark: (f, { markSlot }) => f.shots.filter((s) => s.team === 1 && s.who === 11 + markSlot && f.on(s.t)).reduce((n, s) => n + s.xg, 0) * 90 <=
    0.2 * Math.max(10, Math.min(90, f.min)),
};
function passRate(f, rate) {
  const n = f.stats.pas ?? 0;
  return n >= 5 && (f.stats.pasOk ?? 0) >= rate * n;
}
export const requestMet = (id, facts, ctx) => !!facts.spell && facts.min > 0 && REQUEST[id](facts, ctx);

// ── 練習の成果 ──
// 戻り値: 成果が出た時刻（tick）の並び。画面は、この時刻に「練習の成果！」を出す。
const followed = (f, id, list, span) => {
  const used = new Set();
  for (const t of f.cue(CUE.TRAIT, TRAIT_IDX[id])) {
    const hit = list.find((x) => x.t >= t && x.t - t <= span && !used.has(x));
    if (hit) used.add(hit);
  }
  return [...used].map((x) => x.t);
};
// 気質: 吹き出しのあと（吹き出しが続く間）の、本人のプレー
const during = (f, id, times) => {
  const starts = f.cue(CUE.TRAIT, TRAIT_IDX[id]);
  return times.filter((t) => starts.some((s) => t >= s && t - s <= MIND_SPAN[id]));
};
// まれな場面は記録でも数える（SHO 2026-12-02）: 吹き出しからの成果が n 回に満たなければ、足りない分を出場の終わりの時刻で足す。上限3回。
const COUNT_MAX = 3;
const atLeast = (f, times, n) => { const out = [...times]; while (out.length < Math.min(COUNT_MAX, n)) out.push(f.to); return out; };
const setPieces = (f) => f.events.filter((e) => e[1] === EV.RESTART && e[3] === f.spell.slot && [3, 4, 5].includes(e[2]) && f.on(e[0])).length;
const TRAIT_FRUIT = {
  run_behind: (f) => followed(f, 'run_behind', f.mine, NEAR),
  cut_in: (f) => followed(f, 'cut_in', f.mine, NEAR),
  one_touch: (f) => followed(f, 'one_touch', f.mates, NEAR),
  // 味方が受けた（received は match.js が記録の再生で調べる）か、そのあと味方のシュート
  // 記録では前へのパス成功3本ごとに1回
  long_feed: (f) => atLeast(f, [...new Set([...f.received, ...followed(f, 'long_feed', f.mates, NEAR)])], Math.floor((f.stats.fwdOk ?? 0) / 3)),
  long_throw: (f) => followed(f, 'long_throw', f.mates, NEAR),
  // 記録では FAR 超のシュート1本ごと／セットプレーを蹴るごと
  long_shot: (f) => atLeast(f, followed(f, 'long_shot', f.mine, SOON), f.mine.filter((s) => s.dist > FAR).length),
  free_kick: (f) => atLeast(f, followed(f, 'free_kick', f.mine, NEAR), setPieces(f)),
  body_block: (f) => f.cue(CUE.TRAIT, TRAIT_IDX.body_block),
  pk_master: (f) => f.mine.filter((s) => s.type === 2 && s.goal).map((s) => s.t),
  // 記録では終盤のシュートと奪う・インターセプトの数
  late_hero: (f) => atLeast(f, during(f, 'late_hero', [...f.mine.map((s) => s.t), ...f.tackles]), f.mine.filter((s) => s.t >= f.late).length + f.lateDefense),
  clutch: (f) => during(f, 'clutch', [...f.mine.map((s) => s.t), ...f.keys]),
};
// 指示系: エンジンの吹き出し（CUE.INSTR。指示が無ければ別の判断だったはずの場面）を、指示を出した選手（主人公）の成果として数える。
// 他の練習の成果（気質・特性）と同じ難しさにするため、吹き出しが出ただけでは数えず、そのあとの結果（シュート・奪う・キーパス）まで見る。
// 試合中に指示を替えても数える（吹き出しは、そのとき効いていた指示で出る）。
// キューが無い試合（古い記録・無効）は、これまでの記録判定。つなぐ意識（instr_keep）は対応する吹き出しが無いので、常に記録判定。
// マンマークは、付いていった場面から7分のあいだ相手にシュートを打たせなかったとき（吹き出しの回数だけでは数えない。成果が低めの場面なので記録での補いはしない。SHO 第7回・第8回）。
// 奪う場面は主人公の吹き出しが1試合0.1回しか無く使えず、指名した相手だけのシュートでは100%成立してしまう。7分は20試合の測定で、1回以上出る試合が約70%・平均1.1回になる長さ。
const MARK_SPAN = 7 * MIN;
const after = (starts, list, span) => {
  const used = new Set();
  for (const t of starts) { const hit = list.find((x) => x.t >= t && x.t - t <= span && !used.has(x)); if (hit) used.add(hit); }
  return [...used].map((x) => x.t);
};
const afterTimes = (starts, times, span) => after(starts, times.map((t) => ({ t })), span);
// 吹き出しからの成果。指示が試合の初めから場面のとおりなら、まれな場面は記録でも数える（atLeast）
const viaCue = (code, results, record) => (f, ctx, held) => {
  const hits = afterTimes(f.cue(CUE.INSTR, code), results(f), NEAR);
  return held ? atLeast(f, hits, record(f)) : hits;
};
const INSTR_CUE = {
  instr_forward: viaCue(INSTRC.STAY_FWD, (f) => f.mine.map((s) => s.t), (f) => f.mine.length),
  instr_back: viaCue(INSTRC.STAY_BACK, (f) => f.tackles, (f) => Math.floor(((f.stats.tklW ?? 0) + (f.stats.int ?? 0)) / 3)),
  instr_free: viaCue(INSTRC.FREE, (f) => [...f.mine.map((s) => s.t), ...f.keys], (f) => f.stats.key ?? 0),
  instr_mark: (f) => f.cue(CUE.INSTR, INSTRC.MARK).filter((t) => !f.shots.some((s) => s.team === 1 && s.t > t && s.t <= t + MARK_SPAN)),
  instr_shoot: (f, ctx, held) => {
    const cues = f.cue(CUE.INSTR, INSTRC.SHOOT);
    // 記録では枠内シュート1本ごと
    const hits = f.mine.filter((s) => s.target && cues.some((t) => s.t >= t && s.t - t <= SOON)).map((s) => s.t);
    return held ? atLeast(f, hits, f.stats.sot ?? 0) : hits;
  },
};
// これまでの記録判定（キューが無いとき・つなぐ意識）。試合に渡した個人指示が場面のとおりのときだけ
const INSTR_RECORD = {
  instr_forward: [(i) => i.stay === 1, (f) => f.mine.map((s) => s.t)],
  // 記録では奪う・インターセプト3回ごとに1回
  instr_back: [(i) => i.stay === -1, (f) => atLeast(f, f.tackles, Math.floor(((f.stats.tklW ?? 0) + (f.stats.int ?? 0)) / 3))],
  instr_shoot: [(i) => i.shoot === 1, (f) => {
    const cues = f.cue(CUE.INSTR, INSTRC.SHOOT);
    return atLeast(f, f.mine.filter((s) => s.target && cues.some((t) => s.t >= t && s.t - t <= SOON)).map((s) => s.t), f.stats.sot ?? 0);
  }],
  // 成功パス10本ごとに1回（成功率85%以上。最大3回）。時刻は無いので出場の終わり
  instr_keep: [(i) => i.shoot === -1, (f) => (passRate(f, 0.85) ? Array(Math.min(3, Math.floor((f.stats.pasOk ?? 0) / 10))).fill(f.to) : [])],
  // キーパス1本ごと（最大3回）
  instr_free: [(i) => i.free === 1, (f) => Array(Math.min(3, f.stats.key ?? 0)).fill(f.to)],
  // 記録では数えない（成果が低め。第7回）
  instr_mark: [() => false, () => []],
};
export function fruits(scene, facts, ctx) {
  if (!scene || !facts.spell || facts.min <= 0) return [];
  if (TRAIT_FRUIT[scene]) return TRAIT_FRUIT[scene](facts, ctx).sort((a, b) => a - b);
  const [applies, list] = INSTR_RECORD[scene], held = !!ctx.instr && applies(ctx.instr);
  if (facts.hasCues && INSTR_CUE[scene]) return INSTR_CUE[scene](facts, ctx, held).sort((a, b) => a - b);
  return held ? list(facts, ctx).sort((a, b) => a - b) : [];
}

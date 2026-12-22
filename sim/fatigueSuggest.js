// 体力交代の提案（追H）。自校の出場中の選手の体力が 50% を切ったとき、控えの最上位を1組だけ返す純関数。
// 入力・frame・イベント・選手の情報を読むだけで、試合状態・入力・保存形式は変えない（結果は変わらない）。
import { EV } from '../engine/consts.js';
import { substitutionReadout } from './matchReadout.js';
import { positionScore, primaryPosition } from './players.js';
import { aptitudeAtRole, currentRoles, slotPositions } from './friendly.js';

export const FATIGUE_LIMIT = 0.5;            // 体力がこれを切った選手が対象（1=万全）
export const FATIGUE_COOLDOWN = 10 * 1200;   // 「あとで」のあと、同じ選手へ再提案しない時間（ゲーム内10分。1200tick=1分）
const HT_TOLERANCE = 3;
// 計算中の自動交代で入れてよい控えの、その枠の適性の下限（0〜20。隣の位置は10〜15、無関係な位置は1〜7）。
export const AUTO_SUB_APT = 10;

// 控えの適性と能力の点（大きいほど良い）。いま入っている枠の位置の能力に、その枠の適性を掛けた役割スコア。
// aptitude を渡すと（試合中に役割を変えた枠）、位置の適性でなくその役割の適性で見る。
export function benchScore(person, position, aptitude) {
  if (!person?.play) return -Infinity;
  const apt = aptitude ?? (person.play.pos[position] || 0);
  return positionScore(person, position) * (.8 + apt / 100);
}

// 交代の機会（中断ごとに1回。ハーフタイム・延長前は数えない）をいくつ使ったか。負傷交代は数えない。
function usedOpportunities(input, events, now) {
  const breaks = events.filter(e => e[0] <= now && (e[1] === EV.HALF || e[1] === EV.ET)).map(e => e[0]);
  const ticks = new Set();
  for (const e of events) {
    if (e[0] > now || e[1] !== EV.SUB || e[2] !== 0 || e[5] !== 1 || e[6] === 1) continue;
    if (breaks.some(b => Math.abs(b - e[0]) <= HT_TOLERANCE)) continue;
    ticks.add(e[0]);
  }
  return ticks.size;
}

// auto（計算中の自動交代）: 交代で入った選手は替えない（B182。監督の予約を打ち消さない。怪我の交代はエンジンが別に行う）。
// 控えは適性が AUTO_SUB_APT 以上だけを、適性の高い順（同じなら点の順）に選ぶ。
// dismissed: { 選手id: 「あとで」にした tick }。戻り値: null、または { slot, bench, outId, inId, percent, position, score }
export function fatigueSuggestion({ input, frame, events = [], persons = {}, dismissed = {}, limit: staLimit = FATIGUE_LIMIT, auto = false, outfield = false }) {
  if (!input || !frame || frame.half === 5 || frame.half < 2 || !frame.sta) return null; // 前半は出さない（SHO 2026-11-26）
  const now = frame.t, team = input.teams[0], inEt = frame.half >= 3;
  const data = substitutionReadout(input, frame, events, 0);
  const limit = input.rules.subs + (inEt ? 1 : 0);
  const pending = data.changes.filter(c => c.status === 'pending').length;
  const used = data.changes.filter(c => c.status !== 'failed').length;
  if (used >= limit) return null;
  const timesLimit = input.rules.subTimes + (inEt ? 1 : 0);
  if (pending === 0 && usedOpportunities(input, events, now) >= timesLimit) return null; // 予約済みなら同じ中断に入るので機会は増えない
  const positions = slotPositions(team.formation, team.shape), roles = currentRoles(input, 0, now); // 枠の位置・役割は、疲れた選手でなく「いま入っている枠」のもの（入れ替えは枠が変わらない）
  const tired = data.current
    .filter(r => r.card !== 2 && !r.out && !r.pending && !(outfield && r.slot === 0) && !(auto && r.entered > 0) && r.fitness && r.fitness.remaining < staLimit
      && !(dismissed[r.id] !== undefined && now - dismissed[r.id] < FATIGUE_COOLDOWN))
    .sort((a, b) => a.fitness.remaining - b.fitness.remaining || a.slot - b.slot);
  for (const out of tired) {
    const position = positions[out.slot], wantGK = out.slot === 0;
    const best = data.bench
      .filter(b => !b.used && b.card !== 2 && persons[b.id]?.play && (primaryPosition(persons[b.id]) === 'GK') === wantGK)
      .map(b => {
        const pos = persons[b.id].play.pos;
        const role = out.slot >= 1 ? aptitudeAtRole(pos, team.formation, out.slot, roles[out.slot], team.shape) : undefined;
        return { b, apt: role ?? (pos[position] || 0), score: benchScore(persons[b.id], position, role) };
      })
      .filter(x => Number.isFinite(x.score) && !(auto && x.apt < AUTO_SUB_APT))
      .sort((x, y) => (auto ? y.apt - x.apt : 0) || y.score - x.score || x.b.index - y.b.index)[0];
    if (best) return { slot: out.slot, bench: best.b.index, outId: out.id, inId: best.b.id, percent: out.fitness.percent, position, score: best.score };
  }
  return null;
}

// 負けているときの交代の提案（B218。画面で目立たせるだけで、予約は監督が押したときだけ）。
// 後半・延長で自校が負けていて、交代の予約が無く、人数と機会が残るとき、体力がいちばん少ない外野手と適性のある控えを1組返す。
// closed: 監督が閉じたときの点差（点差がそれより広がるまで出さない）。戻り値: null、または fatigueSuggestion の形＋{ deficit, left }
export function chaseSuggestion({ input, frame, events = [], persons = {}, dismissed = {}, closed = 0 }) {
  if (!input || !frame || frame.half < 2 || frame.half === 5) return null;
  const deficit = frame.score[1] - frame.score[0];
  if (deficit <= 0 || deficit <= closed) return null;
  const changes = substitutionReadout(input, frame, events, 0).changes;
  if (changes.some(c => c.status === 'pending')) return null;
  const s = fatigueSuggestion({ input, frame, events, persons, dismissed, limit: Infinity, auto: true, outfield: true });
  return s && { ...s, deficit, left: input.rules.subs + (frame.half >= 3 ? 1 : 0) - changes.filter(c => c.status !== 'failed').length };
}

// 「終了まで」「◯分まで」の計算中の自動交代（体力しきい値）。端末設定の選択肢（0=オフ）。既定は観戦中の提案と同じ 50%。
export const AUTO_SUB_LIMITS = [0, .3, .4, .5, .6];
export const AUTO_SUB_DEFAULT = FATIGUE_LIMIT;
// いまの view で、しきい値を切った先発の選手を、適性のある控えへ交代予約する（予約は次の中断で入る）。適性のある控えがいなければ替えない。
// 人数枠・機会は fatigueSuggestion と同じ（規定を超える予約はしない）。sub(slot, bench) は予約後の view を返す。
// 戻り値: { view, made: [{ slot, bench, outId, inId }] }。予約は input.changes に残るので、同じ記録から同じ試合を再現できる。
export async function reserveTiredSubs(view, { persons, limit, sub, max = 6 }) {
  const made = [];
  if (!limit || !view || view.finished) return { view, made };
  for (let i = 0; i < max; i++) {
    const f = view.frame;
    if (!f?.sta || !Array.from(f.sta).slice(0, 11).some(v => v < limit)) break;
    const s = fatigueSuggestion({ input: view.input, frame: f, events: view.events, persons, limit, auto: true });
    if (!s) break;
    let next;
    try { next = await sub(s.slot, s.bench); } catch { break; }
    if (!next) break;
    view = next; made.push({ slot: s.slot, bench: s.bench, outId: s.outId, inId: s.inId });
  }
  return { view, made };
}

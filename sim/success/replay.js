// 試合の「主人公の場面の再生」の台本（DOM に触らない）。結果（result）と記録（marks）から、場面・採点の積み上げ・練習や方針とのつながりの一言を作る。
// 採点は rating.js の内訳（ratingParts）を場面に割り当てる。場面で動いた分と、最後の「総合」の分を合わせると、試合後の採点と一致する。
import { EV } from '../../engine/consts.js';
import { CUE, INSTRC } from '../../engine/cue.js';
import { HZ } from '../matchSession.js';
import { heroSpell } from './match.js';
import { matchFacts } from './judge.js';
import { ratingParts } from './rating.js';
import { SCENES } from './scenes.js';

const SEC = HZ, BASE = 6;
// 場面の長さ（試合の秒）と、再生の速さ。寄って（触る1秒前〜1.5秒後）スローにする
export const REPLAY = { before: 5, after: 3, slowBefore: 1, slowAfter: 1.5, fast: 2, slow: 0.7, tail: 1.5, merge: 4, maxScenes: 8, budget: 52, min: 30 };
// 種類ごとの名前と優先度（大きいほど残す）。good: 良い場面（▲）か、悪い場面（▼）か
export const KINDS = {
  goal: { label: 'ゴール！', pri: 10, good: true }, assist: { label: 'アシスト！', pri: 9, good: true }, fruit: { label: '練習の成果！', pri: 9.5, good: true },
  conceded: { label: '失点…', pri: 9, good: false }, red: { label: '退場', pri: 9, good: false }, og: { label: 'オウンゴール', pri: 9, good: false }, foul: { label: '失点につながる反則', pri: 8.5, good: false },
  key: { label: 'キーパス！', pri: 7, good: true }, shot: { label: 'シュート', pri: 6.5, good: true }, miss_shot: { label: '枠外', pri: 5.5, good: false },
  tackle: { label: 'ボールを奪った！', pri: 5, good: true }, lost: { label: 'ボールを失った', pri: 4.5, good: false }, passmiss: { label: 'パスミス', pri: 3, good: false },
};
// 指示（エンジンの吹き出し INSTR）に沿ったプレーの一言
const INSTR_NOTE = { [INSTRC.SHOOT]: '方針どおり撃った！', [INSTRC.STAY_BACK]: '方針どおり守った！', [INSTRC.STAY_FWD]: '方針どおり前に残った！', [INSTRC.FREE]: '自由に動いて決定機！' };
const INSTR_KIND = { [INSTRC.SHOOT]: ['shot', 'goal'], [INSTRC.STAY_BACK]: ['tackle'], [INSTRC.STAY_FWD]: ['shot', 'goal', 'key'], [INSTRC.FREE]: ['key', 'shot', 'goal'] };
const NOTE_SPAN = 15 * SEC;
const round1 = (n) => Math.round(n * 10) / 10;
export const clampRating = (r) => Math.max(4, Math.min(10, r));
export const shownRating = (r) => Math.max(4, Math.min(10, Math.round(r * 2) / 2)); // 試合後の採点（0.5刻み）

// result: 試合の結果。extra: runMatchMarks の { marks, events }（無くても作れるが、キーパス・奪う・失う・セーブ・反則の時刻は出ない）。position: 主人公の持ち場。
// 戻り値: null（出場していない・簡易）か { base, beats, scenes, rest, total, final }。beats は主人公の全場面（時刻順・delta は採点の増減）、scenes は再生する場面。
export function replayPlan(prepared, result, extra = {}, position) {
  if (!result.replay || !result.hero.min) return null;
  const { input } = result.replay, marks = extra.marks ?? [], events = extra.events ?? result.replay.events, spell = heroSpell(input, events);
  const facts = matchFacts({ events, cues: result.hero.cues, stats: result.hero.stats, spell, min: result.hero.min, choices: result.judge.choices ?? [] });
  const parts = ratingParts(facts, position, result.judge.match.met);
  if (!spell || !parts) return null;
  const total = BASE + Object.values(parts).reduce((a, b) => a + b, 0), beats = [], slot = spell.slot;
  const add = (t, kind, delta = 0, extra = {}) => { const b = { t, kind, delta, ...extra }; beats.push(b); return b; };
  const mine = (e) => e[2] === 0 && e[3] === slot && facts.on(e[0]);
  // 得点・アシスト・失点・オウンゴール
  const goalsBy = events.filter((e) => e[1] === EV.GOAL && e[2] === 0 && e[3] === slot && !e[5] && facts.on(e[0]));
  const assists = events.filter((e) => e[1] === EV.GOAL && e[2] === 0 && e[4] === slot && !e[5] && facts.on(e[0]));
  const conceded = facts.conceded.filter((g) => !g.og);
  const ogs = events.filter((e) => e[1] === EV.GOAL && e[5] && e[2] === 1 && facts.on(e[0]) && e[3] === slot);
  const goalBeats = goalsBy.map((e) => add(e[0], 'goal', parts.goals / goalsBy.length));
  assists.forEach((e) => add(e[0], 'assist', parts.ast / assists.length));
  conceded.forEach((g) => add(g.t, 'conceded', parts.back < 0 ? parts.back / conceded.length : 0));
  ogs.forEach((e) => add(e[0], 'og', parts.og / ogs.length));
  // シュート: 決定機の加点（xg）を撃った本数に、決定力で割る。ゴールになったシュートはゴールの場面に足す
  const shots = facts.mine, xgSum = shots.reduce((a, s) => a + s.xg, 0);
  for (const s of shots) {
    const d = xgSum > 0 ? parts.xg * s.xg / xgSum : 0, g = s.goal && goalBeats.find((b) => b.t >= s.t && b.t - s.t <= 6 * SEC && !b.shot);
    if (g) { g.delta += d; g.shot = s; g.shotT = s.t; } else add(s.t, s.target ? 'shot' : 'miss_shot', d, { shot: s });
  }
  // 統計の増えた時刻（キーパス・奪う・ボールを失う・パスミス）
  const expand = (kind) => marks.filter((m) => m.kind === kind).flatMap((m) => Array.from({ length: m.n }, () => m.t));
  const keys = expand('key'), tackles = expand('tackle'), losts = expand('lost'), misses = expand('miss');
  keys.forEach((t) => add(t, 'key', parts.key / keys.length));
  tackles.forEach((t) => add(t, 'tackle', parts.def > 0 ? parts.def / tackles.length : 0));
  const passNeg = parts.pass < 0 ? parts.pass / Math.max(1, losts.length + misses.length) : 0;
  losts.forEach((t) => add(t, 'lost', passNeg));
  misses.forEach((t) => add(t, 'passmiss', passNeg));
  // 退場・失点につながる反則
  for (const e of events) {
    if (e[1] === EV.CARD && e[4] >= 2 && mine(e)) add(e[0], 'red', parts.card);
    if (e[1] === EV.FOUL && mine(e) && parts.foul && facts.goals.some((g) => g.team === 1 && g.t >= e[0] && g.t - e[0] <= 20 * SEC)) add(e[0], 'foul', parts.foul);
  }
  // 練習の成果（出場の終わりにまとめた分は場面でないので除く）
  const lastT = Math.min(spell.to, facts.end) - SEC;
  for (const t of result.judge.fruits) if (t < lastT) add(t, 'fruit', 0, { scene: prepared.focus?.scene });
  beats.sort((a, b) => a.t - b.t);
  // つながりの一言
  const instrCues = result.hero.cues.filter((c) => c[1] === CUE.INSTR);
  for (const b of beats) {
    if (b.kind === 'fruit') { b.note = '先週の練習が生きた！'; b.sub = SCENES[b.scene]?.name; continue; }
    const hit = instrCues.find((c) => INSTR_KIND[c[2]]?.includes(b.kind) && (b.shotT ?? b.t) >= c[0] && (b.shotT ?? b.t) - c[0] <= NOTE_SPAN);
    if (hit) b.note = INSTR_NOTE[hit[2]];
    const near = result.judge.fruits.some((t) => Math.abs(t - b.t) <= 3 * SEC);
    if (near && b.kind !== 'fruit') b.note = b.note ?? '先週の練習が生きた！';
  }
  // 採点の積み上げ（場面に割り当てた分。残りは試合の終わりの「総合」）
  let run = BASE;
  for (const b of beats) { b.before = run; run += b.delta; b.after = run; }
  const rest = total - run, final = shownRating(total);
  return { base: BASE, beats, scenes: pickScenes(beats, spell, facts.end), rest, total, final, slot };
}
// 再生する場面を選ぶ: 優先度の高い順に、再生の時間（予算の秒）と最大数に収まるかぎり足す。近い場面は1つの場面にまとめる（まとめた長さは時間に数える）。時刻順に並べる
function pickScenes(beats, spell, end) {
  const R = REPLAY;
  // 採点が動かない場面は後回し（動く場面を先に残す）
  const pri = (b) => KINDS[b.kind].pri + (Math.abs(b.delta) >= 0.05 ? 1 : -1.5);
  // パスミスは採点が動くときだけ場面にする。同じ種類の場面は3つまで（得点・アシスト・練習の成果・失点は数えない）
  const CAP = new Set(['key', 'tackle', 'lost', 'shot', 'miss_shot', 'passmiss']), left = { key: 3, tackle: 3, lost: 2, shot: 3, miss_shot: 2, passmiss: 2 };
  const ranked = beats.map((b, i) => i).filter((i) => beats[i].kind !== 'passmiss' || Math.abs(beats[i].delta) >= 0.05).sort((a, b) => pri(beats[b]) - pri(beats[a]) || beats[a].t - beats[b].t);
  const build = (set) => {
    const groups = [];
    for (const i of [...set].sort((a, b) => a - b)) {
      const last = groups.at(-1), b = beats[i];
      if (last && b.t - last.at(-1).t <= R.merge * SEC && b.t - last[0].t <= 10 * SEC) last.push(b); else groups.push([b]);
    }
    const out = [];
    for (const g of groups) out.push(sceneOf(g, spell, end, out.length ? out.at(-1).to : 0)); // 近い2つの場面の前後の余白が重ならないよう、あとの場面の始まりを詰める（v65 の種で見つかった）
    return out;
  };
  const chosen = new Set();
  let scenes = [];
  for (const i of ranked) {
    const kind = beats[i].kind;
    if (CAP.has(kind) && left[kind] <= 0 && !beats.some((b, j) => chosen.has(j) && Math.abs(b.t - beats[i].t) <= R.merge * SEC)) continue;
    const next = build(new Set([...chosen, i]));
    if (next.length > R.maxScenes || next.reduce((a, s) => a + s.dur, 0) > R.budget) continue;
    chosen.add(i); scenes = next; if (CAP.has(kind)) left[kind]--;
  }
  // 少なすぎる試合（再生が30秒に届かない）は、パスミスや同じ種類の場面も足す
  const rest = beats.map((b, i) => i).filter((i) => !chosen.has(i)).sort((a, b) => pri(beats[b]) - pri(beats[a]) || beats[a].t - beats[b].t);
  for (const i of rest) {
    if (scenes.reduce((a, s) => a + s.dur, 0) >= R.min) break;
    const next = build(new Set([...chosen, i]));
    if (next.length > R.maxScenes || next.reduce((a, s) => a + s.dur, 0) > R.budget) continue;
    chosen.add(i); scenes = next;
  }
  return scenes;
}
// 場面の区間と、再生の速さの区切り（前: 速い→寄ってスロー→あと: やや速い）。at(e) は、場面に入ってから e 秒後の試合の時刻（tick）
function sceneOf(bs, spell, end, minFrom = 0) { // minFrom: 前の場面の終わり（重ならないよう、始まりをそれ以降に詰める）
  const R = REPLAY, t0 = bs[0].t, t1 = bs.at(-1).t;
  const from = Math.max(spell.from, minFrom, t0 - R.before * SEC), to = Math.min(end, spell.to === Infinity ? end : spell.to, t1 + R.after * SEC);
  const s0 = Math.min(to, Math.max(from, t0 - R.slowBefore * SEC)), s1 = Math.min(to, Math.max(s0, t1 + R.slowAfter * SEC));
  const segs = [[from, s0, R.fast], [s0, s1, R.slow], [s1, to, R.fast * 0.75]].filter(([a, b]) => b > a);
  const dur = segs.reduce((a, [x, y, v]) => a + (y - x) / SEC / v, 0);
  const at = (e) => { let left = Math.max(0, e); for (const [x, y, v] of segs) { const d = (y - x) / SEC / v; if (left <= d) return Math.round(x + left * v * SEC); left -= d; } return to; };
  const slow = (t) => t >= s0 && t <= s1; // いま寄る時間か
  return { from, to, dur: round1(dur), beats: bs, label: [...new Set(bs.map((b) => KINDS[b.kind].label))].join('・'), at, slow, rateBefore: bs[0].before };
}
// 練習・方針の設定（未使用の説明用）。画面が持っている名前
export const NOTE_NAMES = Object.values(INSTR_NOTE);

// B79-A1 3話の続きもの（アーク）の共通の土台。設計 docs/design/B79_3話の続きもの.md。
// 純関数だけ。state は読まない（呼び出し側が事実を渡す）。保存・画面・特性の確率には、まだつないでいない（A2 以降）。
// SHO の決定（2026-12-10）: 種類は4種（高校: 先輩と後輩・壁を越える／サクセス: 監督と・ライバルと）、置き換え 20%、特性は先輩から後輩へ。
// 数値（間隔・成功率）は初期値・未測定。A2 の測定で合わせる。
import { PURPOSE, randomInt } from './rng.js';
import { MAX_TRAITS } from '../data/traits.js';
import { compatibleTrait, isNewTrait, NEGATIVE_TRAITS } from './traits.js';

// enabled はスイッチ（B79-A2。A6 で on）。false の間は続きものが一切起きず、月の発現も従来の値（試験・測定だけが書き換える）。
export const ARC = {
  enabled: true,
  episodes: 3,
  replaceShare: .2, // 月ごとの発現の何割をアークに回すか（SHO 決定）。確率への反映は A2
  gap: { hs: [14, 28], success: [4, 8] }, // 次の話までの間隔（高校は日・サクセスは週）
  maxRun: { hs: 2, success: 1 },
  base: 500, perFit: 150, minChance: 200, maxChance: 900, // 3話目の成功率（1000分率）
  successGauge: 30, // サクセスで成功したときのゲージ加算（案）
  // 高校のつなぎ込み（B79-A2。sim/arcClub.js）。startChance は測定（sim/test/arcBalance.js）で合わせる値。
  monthlyChance: 16, // オンのときの月の発現（1000分率。従来 20 の 80%。SHO 決定の置き換え 20%）
  startChance: 12, // 1日に新しい続きものを始める確率（1000分率）。sim/test/arcBalance.js で調整（種 1〜200）
  expiresAfter: 3, longInjuryDays: 28, wallWindow: 14, doneMax: 12,
};

const BOLD = 'bold', CAREFUL = 'careful';
export const ARC_PATHS = [BOLD, CAREFUL];
// choices: 各話の選択肢と、それが向かう道。最後に選んだ道で次の話の文が分かれる。
export const ARC_TYPES = Object.freeze({
  mentor: { mode: 'hs', choices: [
    { encourage: BOLD, watch: CAREFUL },
    { assign: BOLD, listen: CAREFUL, watch: CAREFUL },
    { challenge: BOLD, encourage: BOLD, watch: CAREFUL }] },
  wall: { mode: 'hs', choices: [
    { challenge: BOLD, listen: CAREFUL },
    { challenge: BOLD, encourage: BOLD, listen: CAREFUL },
    { challenge: BOLD, watch: CAREFUL }] },
  manager: { mode: 'success', choices: [
    { challenge: BOLD, listen: CAREFUL },
    { challenge: BOLD, cheer: BOLD, listen: CAREFUL },
    { challenge: BOLD, bond: CAREFUL }] },
  rival: { mode: 'success', choices: [
    { challenge: BOLD, bond: CAREFUL },
    { challenge: BOLD, listen: CAREFUL, bond: CAREFUL },
    { challenge: BOLD, cheer: BOLD, bond: CAREFUL }] },
});

// 性格の相性（会話・面談と同じ表。cheer＝励ます、bond＝役を任せる・絆として扱う）。+1 ◎・-1 △・無し 0。
const ALIAS = { cheer: 'encourage', bond: 'assign' };
const FIT = {
  competitive: { challenge: 1, encourage: -1 },
  careful: { listen: 1, challenge: -1 },
  jolly: { encourage: 1, listen: -1 },
  diligent: { challenge: 1, encourage: -1 },
  steady: { listen: 1, assign: -1 },
  leader: { assign: 1, listen: -1 },
};
export const choiceFit = (personality, choice) => FIT[personality]?.[ALIAS[choice] ?? choice] ?? 0;

const typeOf = type => {
  if (!Object.hasOwn(ARC_TYPES, type)) throw new RangeError('続きものの種類が不正です');
  return ARC_TYPES[type];
};
export const arcChoices = (type, ep) => Object.keys(typeOf(type).choices[ep - 1] ?? {});
export const transferableTraits = (senior, junior) => (junior.length >= MAX_TRAITS ? [] :
  senior.filter(t => !isNewTrait(t) && !NEGATIVE_TRAITS.includes(t) && compatibleTrait(junior, t)));

// 始められるか。facts は呼び出し側が読み取った事実。
//  mentor: {senior:{position,grade,traits}, junior:{position,grade,traits}}
//  wall:   {lastTalk:{topic,choice}}（高校の会話で出場機会・ポジション争いを「課題を示す」で受けた）
//  manager:{lastTalk:{topic,choice}}（面談の好調・出番を「課題をもらう」で受けた）
//  rival:  {lastTalk:{topic}}（面談の競争）
export function arcCanStart(type, facts) {
  typeOf(type);
  if (type === 'mentor') {
    const { senior, junior } = facts, diff = senior.grade - junior.grade;
    return senior.position === junior.position && diff >= 1 && diff <= 2 &&
      transferableTraits(senior.traits, junior.traits).length > 0;
  }
  const t = facts.lastTalk;
  if (!t) return false;
  if (type === 'wall') return ['playingTime', 'positionCompetition'].includes(t.topic) && t.choice === 'challenge';
  if (type === 'manager') return ['praise', 'minutes'].includes(t.topic) && t.choice === 'challenge';
  return t.topic === 'rival';
}

// 同時に走れる本数と「同じ組の同じ種類は1回まで」（案）。runs・done は [{type,a,b}]。
export const STAFF = ['coach', 'manager'];
export function arcSlotFree({ type, a, b, runs = [], done = [] }) {
  const { mode } = typeOf(type);
  const same = r => r.type === type && r.a === a && r.b === b;
  const people = [a, b].filter(x => x !== undefined && !STAFF.includes(x)); // 監督は同時に何本でも相手になれる
  const busy = r => people.some(x => r.a === x || r.b === x);
  return runs.filter(r => typeOf(r.type).mode === mode).length < ARC.maxRun[mode] &&
    !runs.some(r => same(r) || busy(r)) && !done.some(same);
}

const nextAt = (seed, run, at) => {
  const [lo, hi] = ARC.gap[typeOf(run.type).mode];
  return at + randomInt(seed, PURPOSE.arcGap, `${run.type}:${run.a}:${run.b}:${run.start}`, run.ep, lo, hi);
};

// 1話目は始めた時点で届く。a: 話の主（後輩・選手・主人公）、b: 相手（先輩・監督は 'manager'・ライバル）。
export function arcStart({ type, a, b, at }) {
  typeOf(type);
  return { type, a, b, start: at, ep: 1, next: at, path: null, fit: 0 };
}
export const arcDue = (run, at) => run.ep <= ARC.episodes && at >= run.next;

// 応じた結果の次の状態。3話目に応じたら ep は 4（判定待ち）。元の run は変えない。
export function arcAnswer({ seed, run, choice, personality, at }) {
  const options = typeOf(run.type).choices[run.ep - 1];
  if (!options || !Object.hasOwn(options, choice)) throw new RangeError('続きものの応じ方が不正です');
  const answered = { ...run, path: options[choice], fit: run.fit + choiceFit(personality, choice), ep: run.ep + 1 };
  answered.next = answered.ep > ARC.episodes ? at : nextAt(seed, answered, at);
  return answered;
}

// 中断の理由（無ければ null）。facts: {aGone, bGone, longInjury, expired}
export function arcInterrupt(run, { aGone, bGone, longInjury, expired } = {}) {
  if (aGone || bGone) return 'left';
  if (longInjury) return 'injury';
  if (expired) return 'expired';
  return null;
}

export const arcChance = run => Math.max(ARC.minChance, Math.min(ARC.maxChance, ARC.base + ARC.perFit * run.fit));

// 3話目のあとの判定。高校は得る特性（先輩と後輩＝先輩の特性、壁を越える＝pool から）、サクセスはゲージの加算を返す。
//  practiced: 既存の発現と同じ練習の条件を満たすか（呼び出し側が判定）。
export function arcResolve({ seed, run, senior = [], junior = [], pool = [], practiced = true }) {
  if (run.ep <= ARC.episodes) throw new RangeError('続きものがまだ終わっていません');
  const key = `${run.type}:${run.a}:${run.b}:${run.start}`;
  const ok = randomInt(seed, PURPOSE.arcResolve, key, 0, 0, 999) < arcChance(run);
  if (!ok) return { ok: false };
  if (typeOf(run.type).mode === 'success') return { ok: true, gauge: ARC.successGauge };
  if (!practiced) return { ok: true, trait: null };
  const list = run.type === 'mentor' ? transferableTraits(senior, junior)
    : pool.filter(t => !isNewTrait(t) && !NEGATIVE_TRAITS.includes(t) && compatibleTrait(junior, t) && junior.length < MAX_TRAITS);
  const sorted = [...new Set(list)].sort();
  const trait = sorted.length ? sorted[randomInt(seed, PURPOSE.arcPick, key, 0, 0, sorted.length - 1)] : null;
  return { ok: true, trait };
}

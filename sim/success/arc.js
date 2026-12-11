// B79-A5a サクセスの続きもの（3話。監督と・ライバルと）のつなぎ込み。定義と判定は sim/arc.js（A1 の純関数）、ここは状態の読み書きだけ。
// 設計 docs/design/B79_3話の続きもの.md。スイッチ ARC.enabled が false の間は何も起きない（保存・乱数・ひらめきは従来と同じ）。
// 保存: hero.arc = { run: {type,a:'hero',b,club,start,ep,next,path,fit,late?} | null, done: [[季, type, b, ok(0/1)]]…最大 ARC_SX.doneMax }（任意項目・VERSION 8）。
//   週は通し番号 season×ROUNDS+round（オフ・キャンプは数えない）。
// 始まり: 面談に応じたとき（interview.js answerTalk）。監督＝好調・出番を「課題をもらう」、ライバル＝競争の面談（相手はその面談の相手）。
// 届く: 節の合間（phase 'season'）。arcOffer は状態から決まる純関数（読み直しでも同じ）。「あとで」は翌週にまた届き、laterMax 回で中断。
// 中断: 相手がクラブにいない・クラブが替わった・監督が替わった（監督と）・主人公か相手の長期離脱・届いてから expire 週たった。
// 3話目: arcResolve で判定し、成功ならゲージ +ARC.successGauge を、選ぶ場面（arcScene）へ（習得済みならレベルのゲージ。addGauge と同じ）。
import { ARC, ARC_TYPES, ARC_PATHS, arcAnswer, arcCanStart, arcChoices, arcDue, arcInterrupt, arcResolve, arcSlotFree, arcStart } from '../arc.js';
import { personalityOf } from '../personality.js';
import { ROUNDS, ARC_SX, LEARN_MAX } from './consts.js';
import { P, rand } from './rng.js';
import { HERO_ID } from './player.js';
import { SCENES } from './scenes.js';
import { addGauge, levelable } from './practice.js';

export const SX_TYPES = Object.keys(ARC_TYPES).filter((t) => ARC_TYPES[t].mode === 'success');
const MANAGER = 'manager';
const weekOf = (state) => state.season * ROUNDS + state.round;
const mateOf = (state, id) => state.club?.players.find((p) => p.id === id);
const isTrait = (id) => SCENES[id]?.kind === 'trait';
const learnable = (hero, id) => isTrait(id) && (levelable(hero, id) || !hero.play.traits.includes(id) && hero.play.traits.length < LEARN_MAX);

// 面談に応じた直後（answerTalk の複製に対して）。始められれば hero.arc.run を作る。1話目は翌週に届く（同じ週に2つ話さない）
export function startHeroArc(state, offer, choice) {
  if (!ARC.enabled || choice === 'later' || !state.club) return;
  const type = offer.who === MANAGER ? 'manager' : 'rival', b = type === 'manager' ? MANAGER : offer.partner.id;
  if (!arcCanStart(type, { lastTalk: { topic: offer.topic, choice } })) return;
  const arc = state.hero.arc ?? { run: null, done: [] };
  const done = arc.done.map(([, t, partner]) => ({ type: t, a: HERO_ID, b: partner }));
  if (!arcSlotFree({ type, a: HERO_ID, b, runs: arc.run ? [arc.run] : [], done })) return;
  const at = weekOf(state);
  if (ARC_SX.start < 100 && ARC_SX.start <= startRoll(state.seed, type, b, at)) return;
  state.hero.arc = { ...arc, run: { ...arcStart({ type, a: HERO_ID, b, at }), next: at + 1, club: state.club.name } };
}
// 始まりの抽選（0〜99）。種・種類・相手・週から決める（状態を持たない）
const startRoll = (seed, type, b, at) => rand(seed, P.arcStart, `${type}:${b}`, at, 0, 99);

// 中断の理由（無ければ null）。facts.managerChanged は年度更新から
function interruption(state, run, { managerChanged = false } = {}) {
  const day = state.clock.day, long = (p) => (p?.play.cond.injury?.until ?? 0) - day >= ARC.longInjuryDays;
  const partner = run.b === MANAGER ? null : mateOf(state, run.b);
  const bGone = state.club?.name !== run.club || (run.b === MANAGER ? managerChanged : !partner);
  const expired = state.phase === 'season' && weekOf(state) - run.next >= ARC_SX.expire;
  return arcInterrupt(run, { aGone: false, bGone, longInjury: long(state.hero) || long(partner), expired });
}
function finish(state, run, ok) {
  const arc = state.hero.arc;
  arc.run = null;
  arc.done = [...arc.done, [state.season, run.type, run.b, ok ? 1 : 0]].slice(-ARC_SX.doneMax);
}
// 週の更新・年度更新・入団のあと（複製に対して）。中断を記録する。続きものが無ければ何もしない
export function sweepHeroArc(state, facts) {
  const run = state.hero.arc?.run;
  if (!ARC.enabled || !run) return null;
  const why = interruption(state, run, facts);
  if (why) finish(state, run, false);
  return why;
}

// いま届いている話（無ければ null）。節の合間だけ
export function arcOffer(state) {
  const run = state.hero.arc?.run;
  if (!ARC.enabled || !run || state.phase !== 'season' || !arcDue(run, weekOf(state)) || interruption(state, run)) return null;
  const mate = run.b === MANAGER ? null : mateOf(state, run.b);
  return { season: state.season, round: state.round, type: run.type, ep: run.ep, path: run.path, late: run.late ?? 0,
    partner: mate ? { id: mate.id, name: mate.name.join(' '), position: mate.play.mainPosition } : { id: MANAGER, name: '監督' },
    choices: [...arcChoices(run.type, run.ep), 'later'], personality: personalityOf(state.hero).type };
}

// 成功したときのゲージの行き先: 練習の場面（特性系）→ 意識 → ライバルはライバルの持つ特性 → ゲージが一番多い特性（同点は名前順）。無ければ null（加算なし）
export function arcScene(state, run) {
  const hero = state.hero, list = [state.plan?.scene, hero.focus?.scene];
  if (run.type === 'rival') list.push(...[...(mateOf(state, run.b)?.play.traits ?? [])].sort());
  const gauges = Object.entries({ ...hero.gauge, ...hero.lvGauge }).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([id]) => id);
  return [...list, ...gauges].find((id) => id && learnable(hero, id)) ?? null;
}

// 応じる（choice = 'later' で翌週へ）。戻り値: { state, result }。元の状態は変えない
export function answerArc(state, choice) {
  const offer = arcOffer(state);
  if (!offer) throw new Error('いま届いている続きものはありません');
  if (!offer.choices.includes(choice)) throw new Error('続きものの応じ方が不正です');
  const next = structuredClone(state), arc = next.hero.arc, run = arc.run, at = weekOf(next);
  if (choice === 'later') {
    const late = (run.late ?? 0) + 1;
    if (late >= ARC_SX.laterMax) { finish(next, run, false); return { state: next, result: { ep: run.ep, choice, ended: 'expired' } }; }
    Object.assign(run, { late, next: at + 1 });
    return { state: next, result: { ep: run.ep, choice } };
  }
  const { late, club, ...base } = run, answered = arcAnswer({ seed: next.seed, run: base, choice, personality: offer.personality, at });
  if (answered.ep <= ARC.episodes) {
    arc.run = { ...answered, club };
    return { state: next, result: { ep: run.ep, choice, path: answered.path } };
  }
  const r = arcResolve({ seed: next.seed, run: answered }), scene = r.ok ? arcScene(next, run) : null;
  if (scene) addGauge(next.hero, scene, r.gauge);
  finish(next, run, r.ok);
  return { state: next, result: { ep: run.ep, choice, path: answered.path, ok: r.ok, gauge: scene ? r.gauge : 0, scene } };
}

// 保存の検査（check.js から）。無ければ従来（続きものなし）で通る
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const partnerOk = (type, b) => (type === 'manager' ? b === MANAGER : typeof b === 'string' && b !== HERO_ID && b !== MANAGER && b.length > 0 && b.length <= 24);
export function validHeroArc(arc, s) {
  if (arc === undefined) return true;
  if (!obj(arc) || !Array.isArray(arc.done) || arc.done.length > ARC_SX.doneMax) return false;
  const now = s.season * ROUNDS + s.round, run = arc.run;
  const runOk = run === null || obj(run) && SX_TYPES.includes(run.type) && run.a === HERO_ID && partnerOk(run.type, run.b) && typeof run.club === 'string' &&
    int(run.start, ROUNDS, now) && int(run.ep, 1, ARC.episodes) && int(run.next, run.start, now + ROUNDS * 2) &&
    (run.ep === 1 ? run.path === null : ARC_PATHS.includes(run.path)) && int(run.fit, -ARC.episodes, ARC.episodes) &&
    (run.late === undefined || int(run.late, 1, ARC_SX.laterMax - 1));
  const doneOk = arc.done.every((d, i, list) => Array.isArray(d) && d.length === 4 && int(d[0], 1, s.season) && (!i || d[0] >= list[i - 1][0]) &&
    SX_TYPES.includes(d[1]) && partnerOk(d[1], d[2]) && (d[3] === 0 || d[3] === 1));
  return runOk && doneOk;
}

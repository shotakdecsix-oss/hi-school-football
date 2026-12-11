// 面談（段階4-b・設計 docs/設計/サクセス面談.md）。監督・チームメイトが、きっかけ（確かな事実）つきで話しかけてくる。応じ方で 士気・評価・信頼（rapport）が少し動く。
// 発生は「いまの状態から決まる」純関数（保存は答えたときの記録だけ。再読込・ファイルの読み込みでも同じ話が出る）。乱数は状態を持たない rand（用途 2130 番台）。
// 保存: hero.talk = { log: [[季, 節, 話題, 応じ方]…最大 logMax 件], rapport: { manager?, <選手id>: 0..rapportMax } }（任意の項目。無ければ「面談なし」。版は上げない）。
// 効きは高校モードの士気の式（sim/playerMood.js の motivationGain・listenRelief）を流用する。エンジンは使わない。
import { ROUNDS, EVAL_MIN, EVAL_MAX, TALK } from './consts.js';
import { overall, HERO_ID } from './player.js';
import { personalityOf } from '../personality.js';
import { motivationGain, listenRelief } from '../playerMood.js';
import { injured } from '../injuries.js';
import { matchDay } from './week.js';
import { P, rand } from './rng.js';
import { startHeroArc } from './arc.js';

// 話題。who: 話し手（manager = 監督・mate = チームメイト 1 人）／choices: 応じ方（あとで は全話題に付く）／concern: 聞くと和らぐ不満
export const TOPICS = {
  minutes: { who: 'manager', choices: ['listen', 'challenge', 'cheer'], concern: 'playingTime' },
  fatigue: { who: 'manager', choices: ['listen', 'cheer'], concern: 'workload' },
  praise: { who: 'manager', choices: ['challenge', 'bond'] },
  contract: { who: 'manager', choices: ['bond', 'challenge'] },
  rival: { who: 'mate', choices: ['listen', 'challenge', 'bond'] },
  goal: { who: 'mate', choices: ['bond', 'cheer'] },
};
export const CHOICES = ['listen', 'challenge', 'cheer', 'bond', 'later'];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const weekIndex = (season, round) => season * ROUNDS + round;
const answered = (state) => state.hero.talk?.log ?? [];

// 話題ごとのきっかけ。話題が成り立つなら { partner } を返す（監督は partner なし）。成り立たなければ null
function trigger(state, topic) {
  const { hero, club, matches, season, round } = state, cond = hero.play.cond, last = matches.at(-1);
  switch (topic) {
    case 'minutes': return (cond.concerns?.playingTime ?? 0) >= TALK.minutesAt ? {} : null;
    case 'fatigue': return cond.fatigue >= TALK.fatigueAt || (cond.concerns?.workload ?? 0) >= TALK.minutesAt ? {} : null;
    case 'praise': {
      const rated = matches.slice(-TALK.praiseWeeks).map((m) => m.report?.rating);
      return rated.length === TALK.praiseWeeks && rated.every((r) => r !== null && r !== undefined) && rated.reduce((n, r) => n + r, 0) / rated.length >= TALK.praiseAvg ? {} : null;
    }
    case 'contract': return hero.contract?.until === season && round >= TALK.contractFrom && round <= TALK.contractTo ? {} : null;
    case 'rival': {
      const score = overall(hero), rivals = club.players.filter((p) => p.play.mainPosition === hero.play.mainPosition && overall(p) >= score)
        .sort((a, b) => overall(b) - overall(a) || a.id.localeCompare(b.id));
      return rivals.length ? { partner: rivals[0] } : null;
    }
    case 'goal': {
      if (!last || last.round !== round - 1 || (last.hero.stats?.goals ?? 0) + (last.hero.stats?.ast ?? 0) < 1) return null;
      const mates = club.players.filter((p) => !injured(p, matchDay(state)));
      return mates.length ? { partner: mates[rand(state.seed, P.talkMate, `${season}:${round}`, 0, 0, mates.length - 1)] } : null;
    }
    default: return null;
  }
}
// いま届いている面談（無ければ null）。節の合間（phase 'season'）だけ。頻度は 週の抽選・間隔・1季の回数・同じ話題の間隔で抑える
export function talkOffer(state) {
  const { phase, season, round, hero } = state;
  if (phase !== 'season' || round < TALK.fromRound || round > TALK.toRound || !TALK.chance) return null;
  const log = answered(state), now = weekIndex(season, round);
  if (log.some((e) => weekIndex(e[0], e[1]) === now)) return null; // この週は答え済み
  if (log.length && now - weekIndex(log.at(-1)[0], log.at(-1)[1]) < TALK.gap) return null;
  if (log.filter((e) => e[0] === season).length >= TALK.perSeason) return null;
  if (rand(state.seed, P.talkRoll, `${season}:${round}`, 0, 0, 99) >= TALK.chance) return null;
  const open = Object.keys(TOPICS).filter((t) => !log.some((e) => e[2] === t && now - weekIndex(e[0], e[1]) < TALK.topicGap)).map((t) => [t, trigger(state, t)]).filter(([, g]) => g);
  if (!open.length) return null;
  const [topic, { partner }] = open[rand(state.seed, P.talkPick, `${season}:${round}`, 0, 0, open.length - 1)];
  const who = TOPICS[topic].who;
  return { season, round, topic, who, partner: who === 'manager' ? { id: 'manager', name: '監督' } : { id: partner.id, name: partner.name.join(' '), position: partner.play.mainPosition },
    choices: [...TOPICS[topic].choices, 'later'], type: personalityOf(hero).type };
}
// 応じ方への性格の相性（◎ 1.5・△ 0.5・それ以外 1）
export const fitOf = (hero, choice) => TALK.fit[personalityOf(hero).type]?.[choice] ?? 1;

// 面談に応じる（choice = 'later' で見送り）。戻り値: { state, result }。元の状態は変えない
export function answerTalk(state, choice) {
  const offer = talkOffer(state);
  if (!offer) throw new Error('いま届いている面談はありません');
  if (!offer.choices.includes(choice)) throw new Error('この話題にはない応じ方です');
  const next = structuredClone(state), hero = next.hero, cond = hero.play.cond, topic = TOPICS[offer.topic];
  const talk = (hero.talk ??= { log: [], rapport: {} });
  talk.log.push([offer.season, offer.round, offer.topic, choice]);
  if (talk.log.length > TALK.logMax) talk.log.splice(0, talk.log.length - TALK.logMax);
  const result = { topic: offer.topic, choice, partner: offer.partner, morale: 0, eval: 0, rapport: 0, relief: 0, fatigue: 0, drive: false, fit: null };
  startHeroArc(next, offer, choice); // 続きもの（B79-A5a）。スイッチ off・「あとで」では何もしない
  if (choice === 'later') return { state: next, result };
  const gain = TALK.gain[choice], fit = fitOf(hero, choice), morale0 = cond.morale;
  result.fit = fit > 1 ? 'good' : fit < 1 ? 'poor' : null;
  cond.morale = clamp(morale0 + motivationGain(hero, gain.morale * fit), 0, 100);
  result.morale = cond.morale - morale0;
  if (choice === 'listen' && topic.concern && cond.concerns?.[topic.concern] > 0) {
    const c0 = cond.concerns[topic.concern];
    cond.concerns[topic.concern] = clamp(c0 - listenRelief(hero), 0, 100);
    result.relief = c0 - cond.concerns[topic.concern];
  }
  if (choice === 'listen' && offer.topic === 'fatigue') { const f0 = cond.fatigue; cond.fatigue = clamp(f0 - TALK.rest, 0, 100); result.fatigue = f0 - cond.fatigue; }
  if (choice === 'challenge') { const until = state.clock.day + TALK.driveDays; if (!(cond.driveUntil >= until)) { cond.driveUntil = until; result.drive = true; } }
  if (topic.who === 'manager' && gain.eval) {
    const e0 = hero.eval; hero.eval = clamp(e0 + Math.round(gain.eval * fit), EVAL_MIN, EVAL_MAX); result.eval = hero.eval - e0;
  }
  const key = offer.partner.id, r0 = talk.rapport[key] ?? 0, r1 = clamp(r0 + Math.round(gain.rapport * fit), 0, TALK.rapportMax);
  if (r1 > 0) talk.rapport[key] = r1;
  result.rapport = r1 - r0;
  return { state: next, result };
}
// 監督が替わった・クラブが替わったとき、信頼の記録を整える（manager: 監督が同じか／mates: いまのチームメイトの id）。記録の履歴 log は残す
export function carryTalk(talk, { manager, mates }) {
  const keep = new Set(mates);
  return { log: talk.log, rapport: Object.fromEntries(Object.entries(talk.rapport).filter(([id]) => (id === 'manager' ? manager : keep.has(id)))) };
}
// 保存の検査（check.js から）。無ければ従来（面談なし）で通る
export function validTalk(talk, season, round) {
  const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  if (talk === undefined) return true;
  if (talk === null || typeof talk !== 'object' || Array.isArray(talk) || !Array.isArray(talk.log) || talk.log.length > TALK.logMax || talk.rapport === null || typeof talk.rapport !== 'object' || Array.isArray(talk.rapport)) return false;
  const bad = talk.log.some((e, i) => !Array.isArray(e) || e.length !== 4 || !int(e[0], 1, season) || !int(e[1], 0, ROUNDS) || (e[0] === season && e[1] > round) ||
    !Object.hasOwn(TOPICS, e[2]) || !(e[3] === 'later' || TOPICS[e[2]].choices.includes(e[3])) || (i && weekIndex(e[0], e[1]) <= weekIndex(talk.log[i - 1][0], talk.log[i - 1][1])));
  return !bad && Object.entries(talk.rapport).every(([id, n]) => id !== HERO_ID && id.length > 0 && id.length <= 24 && int(n, 1, TALK.rapportMax));
}

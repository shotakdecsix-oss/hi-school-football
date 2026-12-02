import { PURPOSE, randomInt } from './rng.js';

export const TALK = Object.freeze({
  // 発生条件と抽選率は初期値・未測定。
  minConcern: 30, unfamiliar: .6, shallowLink: .2, chance: 50, campChance: 25, rollMax: 99,
  perWeek: 3, playerGap: 7, topicGap: 14, expiresAfter: 3, historyLimit: 6,
  weekDays: 7, newcomerDays: 30, formationDays: 14, beforeMatchDays: 2,
  lightMorale: 5, consultationMorale: 6, driveDays: 7,
  linkGain: .03, linkMax: .04, sameGradeLink: 1.5, pairGap: 28,
  familiarityGain: .02, familiarityGap: 14, peekMin: 1, peekMax: 2,
  preferred: 1.5, neutral: 1, lessEffective: .5, bigStageDrawWeight: 2, moraleMax: 100,
});

const light = ['encourage', 'watch'];
const concerns = ['listen', 'encourage', 'challenge', 'watch'];
export const TALK_TOPICS = Object.freeze({
  recovery: { priority: 0, choices: ['listen', 'challenge', 'watch'], consultation: true },
  postMatch: { priority: 1, choices: light },
  playingTime: { priority: 2, choices: concerns, consultation: true, concern: 'playingTime' },
  workload: { priority: 2, choices: ['listen', 'encourage', 'watch'], consultation: true, concern: 'workload' },
  formation: { priority: 2, choices: ['assign', 'encourage', 'watch'], consultation: true },
  competition: { priority: 2, choices: ['challenge', 'assign', 'listen', 'watch'], consultation: true, concern: 'playingTime' },
  preMatch: { priority: 3, choices: light },
  newcomer: { priority: 4, choices: light },
});

const affinities = {
  competitive: { challenge: TALK.preferred, encourage: TALK.lessEffective },
  careful: { listen: TALK.preferred, challenge: TALK.lessEffective },
  jolly: { encourage: TALK.preferred, listen: TALK.lessEffective },
  diligent: { challenge: TALK.preferred, encourage: TALK.lessEffective },
  steady: { assign: TALK.lessEffective },
  leader: { assign: TALK.preferred, listen: TALK.lessEffective },
};

export function allowedChoice(topic, choice) {
  return Object.hasOwn(TALK_TOPICS, topic) && TALK_TOPICS[topic].choices.includes(choice);
}

// candidates に渡すのは選手・日程・試合記録から読み取った事実だけ。
export function talkCandidates({ day, players, recent, matchIn, blocked, weekStart }) {
  if (blocked || matchIn === 0 || recent.some(e => e.day === day) ||
      recent.filter(e => e.day >= weekStart && e.day < day).length >= TALK.perWeek) return [];
  const candidates = [];
  for (const p of players) {
    const history = recent.filter(e => e.player === p.id);
    if (history.some(e => day - e.day < TALK.playerGap)) continue;
    const add = (topic, trigger) => {
      if (!history.some(e => e.topic === topic && day - e.day < TALK.topicGap)) {
        candidates.push({ player: p.id, topic, trigger, prior: TALK_TOPICS[topic].priority,
          weight: topic === 'preMatch' && p.bigStageWeak ? TALK.bigStageDrawWeight : TALK.neutral });
      }
    };
    const nearMatch = matchIn > 0 && matchIn <= TALK.beforeMatchDays;
    if (!nearMatch && p.recovered) add('recovery', 'recovered');
    if (p.afterMatch) add('postMatch', p.afterMatch);
    if (matchIn === TALK.beforeMatchDays && p.starter) add('preMatch', 'starter');
    if (p.grade === 1 && p.daysSinceJoining >= 0 && p.daysSinceJoining < TALK.newcomerDays) add('newcomer', 'joined');
    if (nearMatch) continue;
    if (p.playingTime >= TALK.minConcern) add('playingTime', 'concern');
    if (p.workload >= TALK.minConcern) add('workload', 'concern');
    if (p.daysSinceFormation >= 0 && p.daysSinceFormation < TALK.formationDays && p.fam < TALK.unfamiliar) add('formation', 'unfamiliar');
    if (p.rival) add('competition', 'higherScore');
  }
  return candidates;
}

export function selectTalk(facts) {
  const { seed, day, matchIn } = facts;
  if (!talkDrawToday(facts)) return null;
  const candidates = talkCandidates(facts);
  if (!candidates.length) return null;
  const priority = c => c.topic === 'preMatch' && matchIn === TALK.beforeMatchDays ? -1 : c.prior;
  const draw = c => randomInt(seed, PURPOSE.talk, c.player + ':' + c.topic, day, 0, 0xffffffff) / c.weight;
  const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const { player, topic, trigger } = candidates.sort((a, b) => priority(a) - priority(b) ||
    draw(a) - draw(b) || compareId(a.player, b.player) || compareId(a.topic, b.topic))[0];
  return { player, topic, trigger };
}

export function talkDrawToday({ seed, day, camp }) {
  return randomInt(seed, PURPOSE.talk, 'offer', day, 0, TALK.rollMax) < (camp ? TALK.campChance : TALK.chance);
}

export function peekDays({ seed, weekStart, practiceDays }) {
  const days = [...new Set(practiceDays)].filter(day => day >= weekStart && day < weekStart + TALK.weekDays);
  const roll = day => randomInt(seed, PURPOSE.peek, 'practice', day, 0, 0xffffffff);
  const count = randomInt(seed, PURPOSE.peek, 'count', weekStart, TALK.peekMin, TALK.peekMax);
  return days.sort((a, b) => roll(a) - roll(b) || a - b).slice(0, count).sort((a, b) => a - b);
}

export function selectPeek({ seed, day, pairs }) {
  const options = [];
  for (const pair of pairs) {
    const ids = pair.ids.slice().sort();
    const add = topic => options.push({ day, ids, topic });
    if (pair.bothStart && pair.link < TALK.shallowLink) add('shallowLink');
    if (pair.sameGrade) add('sameGrade');
    if (pair.samePosition && !pair.sameGrade) add('seniorJunior');
    if (pair.rivals) add('rivals');
  }
  if (!options.length) return null;
  options.sort((a, b) => {
    const x = a.ids.join('|') + ':' + a.topic, y = b.ids.join('|') + ':' + b.topic;
    return x < y ? -1 : x > y ? 1 : 0;
  });
  return options[randomInt(seed, PURPOSE.peek, 'pair', day, 0, options.length - 1)];
}

// 高校監督モードが渡した事実から効きを返す。保存と行動枠の更新は呼び出し側で行う。
export function talkEffect({ topic, choice, personality, moraleRoom, encouragement, listening,
  concernValue = 0, coolingDown = false, pair, familiarityRoom = 0 }) {
  if (!allowedChoice(topic, choice)) throw new RangeError('会話の応じ方が不正です');
  if (choice === 'watch' || coolingDown) return {};
  const mult = affinities[personality]?.[choice] ?? TALK.neutral;
  const { consultation, concern } = TALK_TOPICS[topic];
  if (choice === 'encourage' || choice === 'listen' && topic === 'recovery') {
    const cap = consultation ? TALK.consultationMorale : TALK.lightMorale;
    return { morale: Math.min(moraleRoom, cap, Math.round(encouragement * mult)) };
  }
  if (choice === 'listen') return { concern, relief: Math.min(concernValue, Math.round(listening * mult)) };
  if (choice === 'challenge') return { driveDays: Math.round(TALK.driveDays * mult) };
  const effect = {};
  if (pair) effect.link = { ids: pair.ids, gain: linkGain(pair, mult) };
  if (topic === 'formation' && familiarityRoom > 0) {
    effect.fam = Math.min(familiarityRoom, TALK.familiarityGain, TALK.familiarityGain * mult);
  }
  return effect;
}

function linkGain({ sameGrade, room }, mult) {
  return Math.min(room, TALK.linkMax, TALK.linkGain * mult * (sameGrade ? TALK.sameGradeLink : 1));
}

export function peekEffect(pair) {
  return { link: { ids: pair.ids, gain: linkGain(pair, TALK.neutral) } };
}

const placeholders = new Set(['name', 'grade', 'position', 'formation', 'opponent']);
const placeholder = /\{([^{}]*)\}/g;

export function selectTalkLine({ seed, day, speaker, lines = [], name, grade, position, formation, opponent,
  recent = [], peek = false }) {
  const facts = { name, grade, position, formation, opponent };
  const usable = lines.filter(line => [...line.matchAll(placeholder)].every(([, key]) =>
    placeholders.has(key) && typeof facts[key] === 'string' && facts[key].trim()));
  const fresh = usable.filter(line => !recent.includes(line));
  const pool = fresh.length ? fresh : usable;
  if (!pool.length) return null;
  const index = randomInt(seed, peek ? PURPOSE.peek : PURPOSE.talk, `line:${speaker}`, day, 0, pool.length - 1);
  const template = pool[index];
  return { template, text: template.replace(placeholder, (_, key) => facts[key]) };
}

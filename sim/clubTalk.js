import { calendar, dayFromDate } from './clock.js';
import { cloneState } from './cold.js';
import { isOwnMatch, eligibleFor, opponentId } from './competitions.js';
import { baseSetup, replayInput, selectionScore } from './friendly.js';
import { addGenerationNotice } from './generation.js';
import { ownPlayers, isActivePlayer, primaryPosition } from './players.js';
import { matchPlayerStats, menuForDay } from './training.js';
import { isCampDay } from './clubActivities.js';
import { addFam, addLink, famOf, linkOf, pairKey, tacticKey } from './cohesion.js';
import { listenRelief, motivationGain } from './playerMood.js';
import { personalityOf } from './personality.js';
import { MEETING_COOLDOWN } from './condition.js';
import { actionUsed } from './recruiting.js';
import { TALK, TALK_TOPICS, allowedChoice, peekDays, peekEffect, selectPeek, selectTalk, talkDrawToday, talkEffect } from './talk.js';

const weekStartOf = day => day - (calendar(day).weekday + 6) % TALK.weekDays;
const rosterOf = state => ownPlayers(state).filter(isActivePlayer);
const official = (state, m) => !!state.comps[m.comp]?.profile;
const isNotice = e => e.kind === 'talk';
const priorityNotice = e => ['birthday', 'camp', 'campOpen', 'compEnd', 'retirement', 'generation'].includes(e.kind) ||
  e.kind === 'growth' && e.params?.breakthroughs?.length;
const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const hasPractice = plan => plan.menu !== 'match' && (plan.menu !== 'rest' || (plan.pm && plan.pm.menu !== 'rest'));

function lineupOf(match) {
  return match.own?.input?.lineups?.[0] ?? match.own?.input?.teams?.[0];
}

function postMatchFacts(state, matches, day) {
  const yesterday = matches.filter(m => m.day === day - 1 && m.res && official(state, m) && lineupOf(m));
  const facts = new Map();
  if (!yesterday.length) return facts;
  const priorApps = new Set(), priorStarts = new Set();
  const season = calendar(day).season;
  for (const match of matches) {
    if (!match.res || match.day >= day - 1 || calendar(match.day).season !== season || !lineupOf(match)) continue;
    for (const p of lineupOf(match).players) priorStarts.add(p.id);
    const input = replayInput(match);
    for (const [id, stats] of matchPlayerStats(input, match.own.sum.ev)) {
      if (stats.apps) priorApps.add(id);
    }
  }
  const players = rosterOf(state);
  for (const match of yesterday.sort((a, b) => compareId(a.id, b.id))) {
    const input = replayInput(match), stats = matchPlayerStats(input, match.own.sum.ev);
    const lineup = lineupOf(match), starters = new Set(lineup.players.map(p => p.id)), selected = new Set([...starters, ...lineup.bench.map(p => p.id)]);
    const eligible = eligibleFor(state, match);
    for (const p of players) {
      const played = stats.get(p.id), id = p.id;
      const trigger = starters.has(id) && !priorStarts.has(id) ? 'firstStart' :
        played?.apps && !priorApps.has(id) ? 'firstAppearance' :
        played?.g ? 'goal' : !selected.has(id) && eligible(p) ? 'outsideSquad' : null;
      if (trigger && !facts.has(id)) facts.set(id, { trigger, match });
      if (played?.apps) priorApps.add(id);
      if (starters.has(id)) priorStarts.add(id);
    }
  }
  return facts;
}

function positionsOf(players) {
  return players.map(p => {
    const position = primaryPosition(p);
    return { p, position, score: selectionScore(p, position) };
  });
}

function topByPosition(positions) {
  const top = new Map();
  for (const row of positions) {
    const before = top.get(row.position);
    if (!before || row.score > before.score || row.score === before.score && row.p.id < before.p.id) top.set(row.position, row);
  }
  return top;
}

// 同じ位置に、自分より選考点が高く、その差が自分の点の10%以内の相手がいるか（SHO 2026-12-02）。
function hasCloseRival(positions, row) {
  return positions.some(o => o.position === row.position && o.score > row.score && o.score <= row.score * (1 + TALK.rivalGap));
}

// advanceDay が複製した状態に対してだけ呼ぶ。
export function recordClubTalk(state) {
  const day = state.clock.day, weekStart = weekStartOf(day);
  const recent = [], recovered = new Set();
  let blocked = false;
  for (const item of state.inbox) {
    if (isNotice(item)) {
      if (item.params.expires <= day) item.done = true;
      if (day - item.day < TALK.topicGap) recent.push({ day: item.day, ...item.params });
    }
    if (item.day !== day) continue;
    if (priorityNotice(item)) blocked = true;
    if (item.kind === 'injury' && item.params.recovered) recovered.add(item.params.id);
  }
  if (state.club.talkLinks) {
    for (const [pair, when] of Object.entries(state.club.talkLinks)) {
      if (day - when >= TALK.pairGap) delete state.club.talkLinks[pair];
    }
    if (!Object.keys(state.club.talkLinks).length) delete state.club.talkLinks;
  }
  const seed = state.meta.seed, camp = isCampDay(state, day);
  if (blocked || !talkDrawToday({ seed, day, camp }) || recent.some(e => e.day === day) ||
      recent.filter(e => e.day >= weekStart).length >= TALK.perWeek) return;
  const matches = Object.values(state.matches).filter(m => isOwnMatch(state, m));
  if (matches.some(m => m.day === day)) return;
  const next = matches.filter(m => !m.res && m.day > day && m.day <= day + TALK.beforeMatchDays && official(state, m))
    .sort((a, b) => a.day - b.day || compareId(a.id, b.id))[0];
  const matchIn = next ? next.day - day : null;
  const starters = matchIn === TALK.beforeMatchDays ? baseSetup(state, eligibleFor(state, next)).selection.slice(0, 11) : [];
  const afterMatch = postMatchFacts(state, matches, day);
  const yearStart = dayFromDate(calendar(day).season, 4, 1), formation = tacticKey(state);
  const formationChanged = state.club.lineup.formationChangedDay, positions = positionsOf(rosterOf(state));
    const players = positions.map(row => {
    const p = row.p, { playingTime, workload } = p.play.cond.concerns ?? {};
    return { id: p.id, grade: p.grade, daysSinceJoining: day - yearStart, playingTime, workload,
      recovered: recovered.has(p.id), afterMatch: afterMatch.get(p.id)?.trigger,
      starter: starters.includes(p.id), bigStageWeak: p.play.traits?.includes('big_stage_weak'),
      daysSinceFormation: formationChanged === undefined ? -1 : day - formationChanged,
      fam: famOf(state, p.id, formation), rival: hasCloseRival(positions, row) };
  });
  const offer = selectTalk({ seed, day, camp, recent, weekStart, matchIn, players });
  if (offer) {
    const { player, topic } = offer;
    addGenerationNotice(state, 'talk', { player, topic, expires: day + TALK.expiresAfter }, false);
  }
}

export function talkDisplayFacts(state, notice) {
  const { player, topic } = notice.params, p = state.persons[player];
  if (!p?.play) return null;
  const matchDay = topic === 'afterMatch' ? notice.day - 1 : topic === 'beforeBigMatch' ? notice.day + TALK.beforeMatchDays : null;
  const matches = matchDay === null ? [] : Object.values(state.matches).filter(m => isOwnMatch(state, m));
  const after = topic === 'afterMatch' ? postMatchFacts(state, matches, notice.day).get(player) : null;
  const match = after?.match ?? matches.find(m => m.day === matchDay && official(state, m));
  return {
    name: p.name.join(''), grade: p.grade ? `${p.grade}年生` : undefined, position: primaryPosition(p),
    formation: tacticKey(state), opponent: match ? state.schools[opponentId(state, match)]?.name : undefined,
    personality: personalityOf(p).type, trigger: after?.trigger,
  };
}

function pairFacts(state, a, b) {
  const day = state.clock.day, link = linkOf(state, a.id, b.id), ids = [a.id, b.id].sort();
  return { ids, link, room: 1 - link, sameGrade: a.grade === b.grade,
    coolingDown: day - (state.club.talkLinks?.[pairKey(...ids)] ?? -Infinity) < TALK.pairGap };
}

function applyLink(state, { ids, gain }) {
  if (!state.club.cohesion || gain <= 0) return;
  addLink(state, ...ids, gain);
  (state.club.talkLinks ??= {})[pairKey(...ids)] = state.clock.day;
}

const coachKind = { encourage: 'meeting', listen: 'listen', challenge: 'challenge' };
const usedToday = (state, p, kind) => actionUsed(state) && state.club.actions.slots.some(a => a.kind === kind && a.target === p.id);

export function respondToTalk(state, noticeId, choice) {
  const day = state.clock.day, notice = state.inbox.find(e => isNotice(e) && e.id === noticeId);
  if (!notice || notice.done || notice.params.expires <= day) throw new Error('応じられる会話がありません');
  const { player, topic } = notice.params, p = state.persons[player];
  if (!isActivePlayer(p) || p.school !== state.ownSchool) throw new Error('現役の部員を選んでください');
  if (!allowedChoice(topic, choice)) throw new Error('会話の応じ方が不正です');
  const { consultation, concern } = TALK_TOPICS[topic], paid = consultation && choice !== 'watch';
  if (paid && state.inbox.some(e => e.need && !e.done)) throw new Error('先に届いた報告を確認してください');
  if (paid && actionUsed(state)) throw new Error('今日の行動は使用済みです');
  const cond = p.play.cond, hist = p.play.talk?.hist ?? [];
  const coolingDown = usedToday(state, p, coachKind[choice]) ||
    choice === 'encourage' && consultation && cond.meetUntil > day ||
    choice === 'encourage' && !consultation && hist.some(([d, t, c]) =>
      day - d < TALK.playerGap && c === 'encourage' && !TALK_TOPICS[t].consultation) ||
    choice === 'challenge' && cond.driveUntil > day;
  if (coolingDown) throw new Error('同じ働きかけの効果が残っています');
  const formation = tacticKey(state);
  let pair;
  if (choice === 'assign') {
    const positions = positionsOf(rosterOf(state)), own = positions.find(row => row.p.id === player);
    const top = topByPosition(positions).get(own.position);
    const partner = topic === 'newFormation' ? positions.filter(r => r.position === own.position && r.p.grade > p.grade)
      .sort((a, b) => b.p.grade - a.p.grade || b.score - a.score || compareId(a.p.id, b.p.id))[0]?.p :
      top.score > own.score ? top.p : undefined;
    if (partner && state.club.cohesion) {
      const facts = pairFacts(state, p, partner);
      if (!facts.coolingDown) pair = facts;
    }
  }
  const noRecentAssignment = !hist.some(([d, t, c]) => t === 'newFormation' && c === 'assign' && day - d < TALK.familiarityGap);
  const effect = talkEffect({ topic, choice, personality: personalityOf(p).type,
    moraleRoom: TALK.moraleMax - cond.morale, encouragement: motivationGain(p, consultation ? TALK.consultationMorale : TALK.lightMorale),
    listening: listenRelief(p), concernValue: cond.concerns?.[concern], pair,
    familiarityRoom: noRecentAssignment ? 1 - famOf(state, player, formation) : 0 });
  const next = cloneState(state), play = next.persons[player].play;
  if (effect.morale) play.cond.morale += effect.morale;
  if (effect.relief) play.cond.concerns[effect.concern] -= effect.relief;
  if (effect.driveDays) play.cond.driveUntil = day + effect.driveDays;
  if (effect.link) applyLink(next, effect.link);
  if (effect.fam) addFam(next, player, formation, effect.fam, true);
  if (paid) next.club.actions = { day, slots: [{ kind: 'talk', target: player }] };
  if (choice === 'encourage' && consultation) play.cond.meetUntil = day + MEETING_COOLDOWN;
  play.talk = { hist: [...hist, [day, topic, choice]].slice(-TALK.historyLimit) };
  next.inbox.find(e => e.id === noticeId && isNotice(e)).done = true;
  return { state: next, effect };
}

// ホームから読むたび同じ事実で再計算する。練習メニュー・先発・所属などが変われば候補も変わる。
export function homePeek(state) {
  const day = state.clock.day, weekStart = weekStartOf(day), seed = state.meta.seed;
  if (!peekDays({ seed, weekStart, practiceDays: [day] }).length || !hasPractice(menuForDay(state, day))) return null;
  const starters = new Set(baseSetup(state).selection.slice(0, 11)), positions = positionsOf(rosterOf(state));
  const pairs = [];
  for (let i = 0; i < positions.length; i++) {
    const a = positions[i];
    for (const b of positions.slice(i + 1)) {
      const samePosition = a.position === b.position;
      pairs.push({ ...pairFacts(state, a.p, b.p), samePosition, bothStart: starters.has(a.p.id) && starters.has(b.p.id),
        rivals: samePosition && a.score !== b.score });
    }
  }
  const peek = selectPeek({ seed, day, pairs });
  if (!peek) return null;
  const pair = pairFacts(state, ...peek.ids.map(id => state.persons[id]));
  return { ...peek, canJoin: !!state.club.cohesion && !pair.coolingDown && pair.room > 0 };
}

export function joinPeek(state, candidate) {
  const current = homePeek(state);
  if (!current?.canJoin || candidate?.day !== current.day || candidate.topic !== current.topic ||
      candidate.ids?.length !== current.ids.length || candidate.ids.some((id, i) => id !== current.ids[i])) {
    throw new Error('間に入れる会話がありません');
  }
  const next = cloneState(state), effect = peekEffect(pairFacts(state, ...current.ids.map(id => state.persons[id])));
  applyLink(next, effect.link);
  return { state: next, effect };
}

export function peekDisplayFacts(state, { ids, topic }) {
  let [speaker, partner] = ids.map(id => state.persons[id]);
  if (topic === 'upperLower' && speaker.grade > partner.grade) [speaker, partner] = [partner, speaker];
  const position = primaryPosition(speaker);
  return { speaker: speaker.id, partner: partner.id, name: partner.name.join(''),
    grade: speaker.grade ? `${speaker.grade}年生` : undefined,
    position: position === primaryPosition(partner) ? position : undefined, formation: tacticKey(state) };
}

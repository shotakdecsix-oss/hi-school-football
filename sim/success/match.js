// 自クラブの試合。試合前（prepareMatch: 起用の発表）と試合の実行（createMatchRunner・runMatch）は別々に呼べる。
// どちらも状態を変えない。結果は state.js の advanceWeek に渡して記録する。
import { MatchSession, HZ } from '../matchSession.js';
import { snapshot, restore, digestMatch } from '../../engine/match.js';
import { getStats, snapshotStats, restoreStats, STAT_KEYS } from '../../engine/stats.js';
import { snapshotExtreme, restoreExtreme } from '../../engine/extreme.js';
import { SUB_WINDOWS, SUB_RETRY, OUT_STREAK, LATE_MIN, SUB_MATCH_MIN, SUB_OPP_GAP, CUPS } from './consts.js';
import { cupFixture, cupRules, cupSeed, cupName } from './cup.js';
import { pkKicks } from '../matchClock.js';
import { HERO_ID } from './player.js';
import { createTeammates } from './club.js';
import { squad, ownIndex, nextFixture, clubStrength } from './fixture.js';
import { simpleScore } from './league.js';
import { selectLineup } from './lineup.js';
import { matchInput, inputTeam, matchAbilities } from './matchInput.js';
import { planSubs } from './subs.js';
import { P, rand } from './rng.js';
import { practiced, matchDay } from './week.js';
import { defaultInstr, checkInstr, centralSlot } from './practice.js';
import { matchRequest } from './request.js';
import { matchFacts, requestMet, fruits, RECEIVE } from './judge.js';
import { CUE, TRAIT_IDX } from '../../engine/cue.js';
import { rating } from './rating.js';
import { injured } from '../injuries.js';
import { matchInjuries } from '../matchEvents.js';

const MIN = 60 * HZ;
// 記録に残す出来事: 得点・シュート・ハーフ/終了・延長・セーブ・交代・カード・外れたシュート・怪我
const KEEP = new Set([1, 2, 4, 5, 7, 10, 14, 15, 17]); // 延長開始・怪我は出場時間と怪我の持ち越しに使う

export const matchSeed = (state) => rand(state.seed, P.matchSeed, `${state.season}:${state.round}`, 0, 0, 999999999);
// 直近で続けてメンバー外だった節の数
export function outStreak(state) {
  let n = 0;
  for (let i = state.matches.length - 1; i >= 0 && state.matches[i].hero.status === 'out'; i--) n++;
  return n;
}
export const subMatchSeed = (state) => rand(state.seed, P.subSeed, `${state.season}:${state.round}`, 0, 0, 999999999);
// 相手クラブの25人。強さ値とシードから毎回同じ。
export function opponentSquad(state, index) {
  const club = state.league.clubs[index];
  return createTeammates(state.seed, club.name, club.strength);
}
// 簡易モデルの自クラブの結果 [自クラブ, 相手]。他クラブの試合（state.js の advanceWeek）と同じ式・同じ鍵
function simpleOwnScore(state, fixture, key = `${state.season}:${state.round}:${fixture.home}-${fixture.away}`) {
  const [h, a] = simpleScore(state.seed, key, clubStrength(state, fixture.home), clubStrength(state, fixture.away));
  return fixture.isHome ? [h, a] : [a, h];
}
// 試合前: 今週の練習を済ませた状態で、起用の発表とエンジンの入力を作る。
// instr: 主人公が変える個人指示（省略は意識の初期値。null は指示なし）
// cup: true のとき、今週のカップ戦（cup.js の cupFixture）の試合。日・疲労は同じ週の練習のあとの状態、メンバー外の連続は数えない
export function prepareMatch(state, { instr, cup } = {}) {
  const tie = cup ? cupFixture(state) : null;
  if (cup && !tie) throw new Error('今週はカップ戦がありません');
  const fixture = tie ?? nextFixture(state);
  if (!fixture) throw new Error('次の試合がありません');
  const opponentIndex = fixture.isHome ? fixture.away : fixture.home;
  const week = practiced(state), own = squad(week), other = opponentSquad(state, opponentIndex), day = matchDay(state);
  const hero = week.hero, heroOut = injured(hero, day);
  const lineup = selectLineup(own, state.manager.style, { day, forceBench: !tie && outStreak(state) >= OUT_STREAK ? HERO_ID : undefined, rotate: tie ? CUPS[tie.cup].rotate : 0 });
  const opponentStyle = state.league.clubs[opponentIndex].style;
  const opponentLineup = selectLineup(other, opponentStyle);
  const has = (list) => list.some((p) => p.id === HERO_ID);
  const seed = tie ? cupSeed(state, tie) : matchSeed(state);
  const initial = defaultInstr(hero, opponentLineup.starters);
  const heroInstr = instr === undefined ? initial : checkInstr(instr);
  const status = has(lineup.starters) ? 'start' : has(lineup.bench) ? 'bench' : heroOut ? 'injured' : 'out';
  return { season: state.season, round: state.round, day: state.clock.day, fixture, opponent: state.league.clubs[opponentIndex].name,
    status,
    // メンバー外・欠場の週は、本戦をエンジンで回さず簡易モデルにする（設計 §3）。結果は他クラブの試合と同じ式・同じ鍵
    ...(status === 'out' || status === 'injured' ? { simple: { score: simpleOwnScore(state, fixture, tie ? `${state.season}:cup:${tie.cup}:${tie.stage}:${fixture.home}-${fixture.away}` : undefined) } } : {}),
    ...(tie ? { cup: { id: tie.cup, stage: tie.stage, name: cupName(tie.cup, tie.stage) } } : {}),
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([own, other]),
    input: matchInput(seed, inputTeam(lineup, state.manager.style, heroInstr), inputTeam(opponentLineup, opponentStyle), tie ? cupRules(tie.cup) : undefined) };
}
// 試合を進める。交代は決まった分（時刻）で CPU が決めるので、どんな刻みで進めても同じ結果になる。
// 画面は runner.session.view() などを読み、進めるときは runner.advance を使う（session.advance を直接呼ばない）。
export function createMatchRunner(prepared) {
  let session = new MatchSession(prepared.input, { day: prepared.day });
  let shift = null, next = 0, queue = null, early = null; // early: 終盤に入る前までの、主人公の「奪う＋インターセプト」
  const cues = [], PROBE = 55 * MIN; // 55分の tick は必ず後半。前半の追加時間のずれをここで読む
  function schedule() {
    queue = [];
    for (let k = 0; k < 2; k++) {
      SUB_WINDOWS.forEach(([from, span], w) => queue.push({ k, window: w, minute: from + rand(prepared.input.seed, P.subTime, `${k}`, w, 0, span - 1) }));
      queue.push({ k, window: 3, minute: SUB_RETRY });
    }
    queue.push({ k: 2, minute: LATE_MIN }); // 交代ではなく、統計を読む時点
    queue.sort((a, b) => a.minute - b.minute || a.k - b.k);
  }
  // 交代を入力に足して、同じ状態から作り直す（MatchSession.substitute と同じやり方。相手チームにも使う）
  function substitute({ k, window }) {
    const view = session.view();
    cues.push(...view.cues);
    const subs = planSubs({ input: session.input, events: view.events, frame: view.frame, k, roster: prepared.rosters[k], window });
    if (!subs.length) return;
    const old = session.match, saved = snapshot(old), input = structuredClone(session.input);
    for (const s of subs) {
      input.teams[k].bench[s.bench].ab = matchAbilities(s.player, s.pos);
      input.changes.push({ t: saved.t + 1, k, type: 'sub', slot: s.slot, bench: s.bench });
    }
    const stats = snapshotStats(old), extreme = snapshotExtreme(old);
    session = new MatchSession(input, { day: prepared.day });
    restore(session.match, saved);
    restoreStats(session.match, stats); restoreExtreme(session.match, extreme);
    session.match.cueG.set(old.cueG); session.match.cueP.set(old.cueP);
  }
  function advance(until = Infinity, stops = {}, trail = 0) {
    const frames = [], fresh = cues.length;
    for (;;) {
      const point = shift === null ? PROBE : next < queue.length ? queue[next].minute * MIN + shift : Infinity;
      const view = session.advance(Math.min(until, point), stops, trail);
      cues.push(...view.cues);
      if (view.trail) frames.push(...view.trail);
      if (!view.finished && view.frame.t >= point) {
        if (shift === null) { shift = view.frame.pend - 90 * MIN; schedule(); }
        else if (queue[next].k === 2) { early = defense(heroRow(session)); next++; }
        else substitute(queue[next++]);
        if (!view.stopped && view.frame.t < until) continue;
      }
      return { ...view, cues: cues.slice(fresh), ...(trail > 0 ? { trail: frames } : {}) };
    }
  }
  function result() {
    const view = session.result();
    cues.push(...view.cues);
    return summarize(prepared, session, view, cues, early);
  }
  return { advance, result, get session() { return session; } };
}
// 簡易モデルの試合の結果。エンジンを回さない。出場は先発11人の90分扱い（疲労・調子は本戦と同じ式）。再生記録は無い。
export function simpleMatch(prepared) {
  return { simple: true, season: prepared.season, round: prepared.round, plan: structuredClone(prepared.plan), score: [...prepared.simple.score],
    hero: { status: prepared.status, min: 0, stats: null, cues: [] }, judge: null, lateDefense: 0,
    minutes: Object.fromEntries(prepared.lineups[0].starters.map((p) => [p.id, 90])), replay: null };
}
export function runMatch(prepared) {
  if (prepared.simple) return simpleMatch(prepared);
  const runner = createMatchRunner(prepared);
  runner.advance();
  return runner.result();
}
// 主人公がピッチにいた枠と時間帯（出ていなければ null）
export function heroSpell(input, events) {
  let slot = input.teams[0].players.findIndex((p) => p.id === HERO_ID), from = 0, to = Infinity;
  for (const e of events) {
    if (e[2] !== 0) continue;
    if (e[1] === 10 && e[5] === 1) {
      if (input.teams[0].bench[e[4]].id === HERO_ID) { slot = e[3]; from = e[0]; }
      else if (e[3] === slot && e[0] >= from) to = Math.min(to, e[0]);
    }
    // 退場と、交代できない怪我でもピッチを離れる
    if ((e[1] === 14 && e[4] >= 2 || e[1] === 17 && e[5] === 2) && e[3] === slot && e[0] >= from) to = Math.min(to, e[0]);
  }
  return slot < 0 ? null : { slot, from, to };
}
// ロングフィードの吹き出しのうち、味方が受けたもの（時刻）。受けたかどうかは記録に無いので、
// 同じ入力をもう一度再生して、本人の成功パスが増えるかを見る。成果がロングフィードのときだけ使う（1試合分の計算が増える）。
export function receivedFeeds(input, day, times) {
  if (!times.length) return [];
  const replay = new MatchSession(input, { day });
  return times.filter((t) => {
    replay.advance(t);
    const before = heroRow(replay)?.pasOk ?? 0;
    replay.advance(t + RECEIVE);
    return (heroRow(replay)?.pasOk ?? 0) > before;
  });
}
// 要求・練習の成果・採点。成果は、意識している場面（試合前の focus）だけ。
function judgeHero(prepared, match) {
  const facts = matchFacts(match), ctx = { markSlot: prepared.markSlot, instr: prepared.instr };
  const position = prepared.rosters[0].find((p) => p.id === HERO_ID).play.mainPosition;
  const request = Object.fromEntries(Object.entries(prepared.request).map(([k, id]) => [k, { id, met: requestMet(id, facts, ctx) }]));
  return { ...request, fruits: fruits(prepared.focus?.scene, facts, ctx), rating: rating(facts, position, request.match.met) };
}
const round2 = (n) => Math.round(n * 100) / 100;
const heroRow = (session) => getStats(session.match).teams[0].players.find((p) => p.id === HERO_ID);
const defense = (row) => (row ? row.tklW + row.int : 0);
function summarize(prepared, session, view, cues, early) {
  const input = structuredClone(session.input), spell = heroSpell(input, view.events);
  const all = heroRow(session), row = all?.min > 0 ? all : undefined;
  // 0 の項目は省く（無い項目は 0）
  const stats = row ? Object.fromEntries(STAT_KEYS.filter((k) => k !== 'tick' && row[k]).map((k) => [k, round2(row[k])])) : null;
  const heroCues = spell ? cues.filter((c) => c[2] === 0 && c[3] === spell.slot && c[0] >= spell.from && c[0] <= spell.to).map((c) => [c[0], c[1], c[4], c[5]]) : [];
  const lateDefense = early === null ? 0 : defense(row) - early;
  const received = prepared.focus?.scene === 'long_feed' ?
    receivedFeeds(input, prepared.day, heroCues.filter((c) => c[1] === CUE.TRAIT && c[2] === TRAIT_IDX.long_feed).map((c) => c[0])) : [];
  const kicks = pkKicks(view.events), pk = kicks[0].length ? kicks.map((k) => k.filter((v) => v === 1).length) : null; // PK戦があれば [自校, 相手] の成功数
  const judge = judgeHero(prepared, { events: view.events, cues: heroCues, stats, spell, min: row ? row.min : 0, lateDefense, received });
  return {
    lateDefense, // 保存しない（測定用）
    season: prepared.season, round: prepared.round, plan: structuredClone(prepared.plan),
    score: [...view.score], // [自クラブ, 相手]
    ...(pk ? { pk } : {}),
    // 吹き出しは主人公の分だけ: [tick, 種類, コード, 補助]
    hero: { status: prepared.status, min: row ? round2(row.min) : 0, stats,
      cues: heroCues },
    judge,
    replay: { engine: view.engine, check: digestMatch(session.match), input, events: view.events.filter((e) => KEEP.has(e[1])).map((e) => e.map((v) => v + 0)) }, // -0 は保存すると 0 になるので、そろえる
  };
}

// ── サブ組の試合（設計 §3）──
// 本戦の出場が30分未満の週に、自クラブの先発から外れた選手（主人公を先発に）で、別クラブのサブ組と90分戦。
// main: 本戦の prepareMatch の戻り値、played: 本戦の結果。組めないとき（怪我・人数不足）は null。状態を変えない。
// cupMin: 同じ週のカップ戦での主人公の出場分（本戦と合わせて30分以上なら、サブ組の試合は組まない）
export function prepareSubMatch(state, main, played, { instr, cupMin = 0 } = {}) {
  if (state.phase !== 'season' || main.status === 'injured' || played.hero.min + cupMin >= SUB_MATCH_MIN) return null;
  // 本戦で怪我をしたら出られない
  if (played.replay && matchInjuries(played.replay.input, played.replay.events).some((x) => x.team === 0 && x.id === HERO_ID)) return null;
  const week = practiced(state), day = matchDay(state), hero = week.hero;
  if (injured(hero, day)) return null;
  const used = new Set(main.lineups[0].starters.map((p) => p.id)), rest = squad(week).filter((p) => !used.has(p.id));
  const healthy = rest.filter((p) => !injured(p, day));
  if (healthy.length < 11 || !healthy.some((p) => p.play.mainPosition === 'GK') || !healthy.some((p) => p.id === HERO_ID)) return null;
  const lineup = selectLineup(rest, state.manager.style, { day, forceStart: HERO_ID });
  // 相手: 自クラブと本戦の相手を除くクラブから1つ。そのクラブのサブ組 = 強さ −4 の別の25人
  const own = ownIndex(state), mainIndex = main.fixture.isHome ? main.fixture.away : main.fixture.home;
  const choices = state.league.clubs.map((_, i) => i).filter((i) => i !== own && i !== mainIndex);
  const index = choices[rand(state.seed, P.subOpp, `${state.season}:${state.round}`, 0, 0, choices.length - 1)], club = state.league.clubs[index];
  const other = createTeammates(state.seed, `${club.name}サブ`, club.strength + SUB_OPP_GAP, null, { season: state.season });
  const opponentLineup = selectLineup(other, club.style);
  const initial = defaultInstr(hero, opponentLineup.starters), heroInstr = instr === undefined ? initial : checkInstr(instr);
  return { sub: true, season: state.season, round: state.round, day: state.clock.day, opponent: club.name, opponentIndex: index,
    fixture: { round: state.round, isHome: true, sub: true }, status: 'start',
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([squad(week), other]),
    input: matchInput(subMatchSeed(state), inputTeam(lineup, state.manager.style, heroInstr), inputTeam(opponentLineup, club.style)) };
}

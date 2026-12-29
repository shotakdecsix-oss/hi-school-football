// Jリーグモードの自クラブの試合。試合前（prepareMatch）と実行（createRunner・runMatch）は別。どちらも状態を変えない。
// 交代は両チームとも CPU（サクセスの planSubs）。決まった分で決めるので、どんな刻みで進めても同じ結果になる。
import { MatchSession, HZ, EVENT, participants } from '../matchSession.js';
import { snapshot, restore } from '../../engine/match.js';
import { snapshotStats, restoreStats } from '../../engine/stats.js';
import { snapshotExtreme, restoreExtreme } from '../../engine/extreme.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { createTeammates } from '../success/club.js';
import { selectLineup } from '../success/lineup.js';
import { matchInput, inputTeam, matchAbilities } from '../success/matchInput.js';
import { planSubs } from '../success/subs.js';
import { SUB_WINDOWS } from '../success/consts.js';
import { successWeather } from '../success/weather.js';
import { proKit } from '../../data/proClubs.js';
import { schoolKit } from '../../data/kits.js';
import { applyLineupEvent } from '../lineup.js';
import { slotPositions } from '../friendly.js';
import { boostAb } from '../national/captain.js';
import { randomInt } from '../rng.js';
import { PP, BENCH_MAX } from './consts.js';
import { nextFixture, setupProblem } from './state.js';
import { cupFixture, cupRules, cupSeed, cupName } from './cup.js';
import { pkKicks } from '../matchClock.js';

const MIN = 60 * HZ;

// cup: true のとき、今週のカップ戦（cup.js の cupFixture）。日はリーグ戦の2日前、規定はカップの規定（延長・PK）、先発はリーグ戦と同じ設定
export function prepareMatch(state, { cup = false } = {}) {
  const tie = cup ? cupFixture(state) : null;
  if (cup && !tie) throw new Error('今週はカップ戦がありません');
  const fixture = tie ?? nextFixture(state);
  if (!fixture) throw new Error('次の試合がありません');
  const problem = setupProblem(state);
  if (problem) throw new Error(problem);
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const own = { formation: state.setup.formation, starters: state.setup.starters.map((id) => byId.get(id)), bench: state.setup.bench.map((id) => byId.get(id)) };
  const ownInput = inputTeam(own, 'std', undefined, state.setup.shape);
  for (const p of [...ownInput.players, ...ownInput.bench]) if (state.setup.instr?.[p.id]) p.instr = structuredClone(state.setup.instr[p.id]);
  const club = state.league.clubs.find((c) => c.name === fixture.opponent);
  const other = createTeammates(state.seed, club.name, club.strength, null, { real: state.real }), opp = selectLineup(other, club.style, { benchSize: BENCH_MAX });
  const seed = tie ? cupSeed(state, tie) : randomInt(state.seed, PP.matchSeed, `${state.season}:${state.round}`, 0, 0, 999999999);
  const day = 21 + state.round * 7 + (tie ? 2 : 5); // 季の始めから3週間後に開幕、節は週1（リーグ戦は5日目・カップ戦は3日目）
  return {
    season: state.season, round: state.round, day, fixture, opponent: club.name,
    ...(tie ? { cup: { id: tie.cup, stage: tie.stage, name: cupName(tie.cup, tie.stage) } } : {}),
    kits: [structuredClone(state.club.kit), proKit(club.name) ?? schoolKit(null, club.name)],
    lineups: [own, opp], rosters: structuredClone([state.players, other]),
    input: { ...matchInput(seed, { ...ownInput, tactics: structuredClone(state.setup.tactics), ...Object.fromEntries(['shape', 'zones', 'roles'].filter(k => state.setup[k] !== undefined).map(k => [k, structuredClone(state.setup[k])])) }, inputTeam(opp, club.style), tie ? cupRules(tie.cup) : undefined),
      ...successWeather(state, day, state.league.clubs[fixture.home].name) },
  };
}
export function createRunner(prepared) {
  let session = new MatchSession(prepared.input, { day: prepared.day }), shift = null, next = 0, queue = [];
  let manual = false; // 自校（team 0）の交代を手で操作したら、以後の自校の CPU 交代はしない（SHO 2026-12-13）
  // 途中交代で入る自校の能力。prepared.boost = 代表の主将の下駄（無ければそのまま）
  const ownAb = (player, pos) => boostAb(matchAbilities(player, pos), prepared.boost);
  const cues = [], PROBE = 55 * MIN; // 55分の tick は必ず後半。前半の追加時間のずれをここで読む
  function schedule() {
    for (let k = 0; k < 2; k++) SUB_WINDOWS.forEach(([from, span], window) =>
      queue.push({ k, window, minute: from + randomInt(prepared.input.seed, PP.subTime, `${k}`, window, 0, span - 1) }));
    queue.sort((a, b) => a.minute - b.minute || a.k - b.k);
  }
  function substitute({ k, window }) {
    if (k === 0 && manual) return;
    const view = session.view();
    cues.push(...view.cues);
    const subs = planSubs({ input: session.input, events: view.events, frame: view.frame, k, roster: prepared.rosters[k], window });
    if (!subs.length) return;
    const old = session.match, saved = snapshot(old), input = structuredClone(session.input);
    for (const s of subs) {
      input.teams[k].bench[s.bench].ab = k === 0 ? ownAb(s.player, s.pos) : matchAbilities(s.player, s.pos);
      input.changes.push({ t: saved.t + 1, k, type: 'sub', slot: s.slot, bench: s.bench });
    }
    session.rebuild(input);
  }
  function advance(until = Infinity, trail = 0, stops = {}) {
    const frames = [], posts = [], fresh = cues.length;
    for (;;) {
      const point = shift === null ? PROBE : next < queue.length ? queue[next].minute * MIN + shift : Infinity;
      const view = session.advance(Math.min(until, point), stops, trail);
      cues.push(...view.cues);
      if (view.trail) frames.push(...view.trail);
      if (view.posts) posts.push(...view.posts);
      if (view.stopped) return { ...view, cues: cues.slice(fresh), posts, ...(trail > 0 ? { trail: frames } : {}) };
      if (!view.finished && view.frame.t >= point) {
        if (shift === null) { shift = view.frame.pend - 90 * MIN; schedule(); }
        else substitute(queue[next++]);
        if (view.frame.t < until) continue;
      }
      return { ...view, cues: cues.slice(fresh), posts, ...(trail > 0 ? { trail: frames } : {}) };
    }
  }
  // 交代・入れ替えの前に、枠ごとの能力（bySlot）が無い選手に作る（戦術設定の無い入力。高校と同じく、入る位置の能力になる）
  function ensureBySlot() {
    const team = session.input.teams[0], positions = slotPositions(team.formation, team.shape);
    const byId = new Map(prepared.rosters[0].map((p) => [p.id, p]));
    for (const p of [...team.players, ...team.bench]) p.bySlot ??= positions.map((pos) => ownAb(byId.get(p.id), pos));
  }
  // 観戦中の自校の操作（高校モードの MatchSession と同じ操作）。呼ばなければ結果は変わらない
  function intervene(type, data) {
    let view;
    if (type === 'tactics') view = session.tactics(data.tactics);
    else if (type === 'zones') view = session.zones(data.zones, data.gone, data.roles);
    else if (type === 'sub') { ensureBySlot(); view = session.substitute(data.slot, data.bench); }
    else if (type === 'swap') { ensureBySlot(); view = session.swap(data.a, data.b); }
    else if (type === 'cancel') view = session.cancel(data.ref);
    else throw new Error('不明な試合操作です');
    if (type === 'sub' || type === 'cancel' && data.ref.type === 'sub') manual = true;
    cues.push(...view.cues);
    return { ...view, trail: [] };
  }
  function lineup(action, data) {
    if (action === 'sub' || action === 'swap' || action === 'zones') ensureBySlot();
    const view = session.lineup(action, data);
    if (action === 'sub') manual = true;
    cues.push(...view.cues);
    return { ...view, trail: [] };
  }
  const result = () => summarize(prepared, session.view());
  return { advance, result, intervene, lineup, get session() { return session; } };
}
// 記録: スコア・得点者・出場と得点とアシスト（自クラブ）
export function summarize(prepared, view) {
  if (!view.finished) throw new Error('試合が終わっていません');
  const { input, events } = view, teams = input.teams.map((t) => t.players.slice()), goals = [], players = {};
  const row = (id) => (players[id] ??= { apps: 0, g: 0, a: 0 });
  for (const p of teams[0]) row(p.id).apps = 1;
  for (const e of events) {
    if (applyLineupEvent(teams, e, input)) { if (e[1] === EVENT.SUB && e[2] === 0 && e[5] === 1) row(input.teams[0].bench[e[4]].id).apps = 1; continue; }
    if (e[1] !== EVENT.GOAL) continue;
    const [t, , side, scorer, assist, own] = e, at = (i) => teams[Math.floor(i / 11)]?.[i % 11];
    goals.push([Math.floor(t / MIN) + 1, side, at(scorer)?.name ?? '', own ? 1 : 0]);
    if (side === 0 && !own) {
      if (at(scorer)) row(at(scorer).id).g++;
      if (assist >= 0 && at(assist)) row(at(assist).id).a++;
    }
  }
  // カップ戦: PK戦があれば [自クラブ, 相手] の成功数
  const kicks = pkKicks(events), pk = kicks[0].length ? kicks.map((k) => k.filter((v) => v === 1).length) : null;
  return { round: prepared.round, score: [...view.frame.score], goals, players, engine: ENGINE_VERSION, ...(prepared.cup ? { cup: { id: prepared.cup.id, stage: prepared.cup.stage }, pk } : {}) };
}
export const matchPlayers = (view) => participants(view.input, view.events);
export function runMatch(prepared) {
  const runner = createRunner(prepared);
  runner.advance();
  return runner.result();
}

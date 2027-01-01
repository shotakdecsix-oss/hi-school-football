// 自クラブの試合。試合前（prepareMatch: 起用の発表）と試合の実行（createMatchRunner・runMatch）は別々に呼べる。
// どちらも状態を変えない。結果は state.js の advanceWeek に渡して記録する。
import { MatchSession, HZ, EVENT } from '../matchSession.js';
import { snapshot, restore, digestMatch, setChoiceStops, setOrder, setChoice, choiceEval, frame } from '../../engine/match.js';
import { attackSign } from '../../render/attackdir.js';
import { getStats, snapshotStats, restoreStats, STAT_KEYS } from '../../engine/stats.js';
import { snapshotExtreme, restoreExtreme } from '../../engine/extreme.js';
import { SUB_WINDOWS, SUB_RETRY, OUT_STREAK, LATE_MIN, SUB_MATCH_MIN, SUB_OPP_GAP, CUPS, CHOICE } from './consts.js';
import { cupFixture, cupRules, cupSeed, cupName } from './cup.js';
import { pkKicks } from '../matchClock.js';
import { HERO_ID } from './player.js';
import { createTeammates } from './club.js';
import { squad, ownIndex, nextFixture, clubStrength } from './fixture.js';
import { simpleScore } from './league.js';
import { selectLineup, canLineup } from './lineup.js';
import { matchInput, inputTeam, matchAbilities } from './matchInput.js';
import { planSubs } from './subs.js';
import { P, rand } from './rng.js';
import { practiced, matchDay } from './week.js';
import { defaultInstr, checkInstr, centralSlot } from './practice.js';
import { matchRequest } from './request.js';
import { matchFacts, requestMet, fruits, RECEIVE } from './judge.js';
import { CUE, TRAIT_IDX } from '../../engine/cue.js';
import { rating, choiceOutcome } from './rating.js';
import { injured } from '../injuries.js';
import { matchInjuries } from '../matchEvents.js';
import { ntWeek } from './nt.js';
import { successWeather } from './weather.js';
import { clubKits } from './kits.js';
import { prepareNtMatch } from './ntMatch.js';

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
  return createTeammates(state.seed, club.name, club.strength, null, { real: state.real });
}
// 簡易モデルの自クラブの結果 [自クラブ, 相手]。他クラブの試合（state.js の advanceWeek）と同じ式・同じ鍵
function simpleOwnScore(state, fixture, key = `${state.season}:${state.round}:${fixture.home}-${fixture.away}`) {
  const [h, a] = simpleScore(state.seed, key, clubStrength(state, fixture.home), clubStrength(state, fixture.away));
  return fixture.isHome ? [h, a] : [a, h];
}
// 試合前: 今週の練習を済ませた状態で、起用の発表とエンジンの入力を作る。
// instr: 主人公が変える個人指示（省略は意識の初期値。null は指示なし）
// cup: true のとき、今週のカップ戦（cup.js の cupFixture）の試合。日・疲労は同じ週の練習のあとの状態、メンバー外の連続は数えない
// 代表の窓の週（B65。招集済みで、練習のあとに怪我をしていない）は status 'nt': 主人公はクラブの試合に出ず（先発・ベンチに入れない）、本戦は簡易モデル。prepared.nt に招集の内容
// nt: true のとき、窓の週の代表の親善試合（game 本目。ntMatch.js の prepareNtMatch）。招集済みで怪我をしていない週だけ
export function prepareMatch(state, { instr, cup, nt, game } = {}) {
  if (nt) return prepareNtMatch(state, game ?? 0, { instr });
  const tie = cup ? cupFixture(state) : null;
  if (cup && !tie) throw new Error('今週はカップ戦がありません');
  const fixture = tie ?? nextFixture(state);
  if (!fixture) throw new Error('次の試合がありません');
  const opponentIndex = fixture.isHome ? fixture.away : fixture.home;
  const week = practiced(state), own = squad(week), other = opponentSquad(state, opponentIndex), day = matchDay(state);
  const hero = week.hero, heroOut = injured(hero, day), call = tie ? null : ntWeek(state), away = !!call && !heroOut;
  const lineup = selectLineup(away ? own.filter((p) => p.id !== HERO_ID) : own, state.manager.style, { day, forceBench: !tie && outStreak(state) >= OUT_STREAK ? HERO_ID : undefined, rotate: tie ? CUPS[tie.cup].rotate : 0 });
  const opponentStyle = state.league.clubs[opponentIndex].style;
  const opponentLineup = selectLineup(other, opponentStyle);
  const has = (list) => list.some((p) => p.id === HERO_ID);
  const seed = tie ? cupSeed(state, tie) : matchSeed(state);
  const initial = defaultInstr(hero, opponentLineup.starters);
  const heroInstr = instr === undefined ? initial : checkInstr(instr);
  const status = away ? 'nt' : has(lineup.starters) ? 'start' : has(lineup.bench) ? 'bench' : heroOut ? 'injured' : 'out';
  return { season: state.season, round: state.round, day: state.clock.day, fixture, opponent: state.league.clubs[opponentIndex].name,
    kits: clubKits(state, state.league.clubs[opponentIndex].name),
    status,
    // メンバー外・欠場の週は、本戦をエンジンで回さず簡易モデルにする（設計 §3）。結果は他クラブの試合と同じ式・同じ鍵
    ...(status === 'out' || status === 'injured' || status === 'nt' ? { simple: { score: simpleOwnScore(state, fixture, tie ? `${state.season}:cup:${tie.cup}:${tie.stage}:${fixture.home}-${fixture.away}` : undefined) } } : {}),
    ...(tie ? { cup: { id: tie.cup, stage: tie.stage, name: cupName(tie.cup, tie.stage) } } : {}),
    ...(away ? { nt: call } : {}),
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([own, other]),
    // 天候は公式戦（リーグ・カップ）だけ。カップは週の3日目、リーグは試合日
    input: { ...matchInput(seed, inputTeam(lineup, state.manager.style, heroInstr), inputTeam(opponentLineup, opponentStyle), tie ? cupRules(tie.cup) : undefined),
      ...successWeather(state, tie ? state.clock.day + 2 : day, state.league.clubs[fixture.home].name) } };
}
// 主人公の決定的場面で止まる上限（B29）。フル出場で CHOICE.max、途中出場は残り時間に比例（from: 入った tick）
const HERO_OFF = { [EVENT.SUB]: true, [EVENT.CARD]: true, [EVENT.INJURY]: true, [EVENT.HALF]: true }; // 主人公の出入りと、前後半の替わり目（止まる回数が変わる）（runner の advance が arm し直す）
export const choiceMax = (from) => Math.round(CHOICE.max * Math.max(0, Math.min(1, (90 - from / MIN) / 90)));
// 前半に使える回数（SHO 2027-01-01）: 全体 max のうち1回は後半のために残す（攻撃・守備とも）。後半以降（延長も）は残りを全部使える
export const halfCap = (max, half) => (half === 1 ? Math.max(0, max - 1) : max);
// 試合を進める。交代は決まった分（時刻）で CPU が決めるので、どんな刻みで進めても同じ結果になる。
// 画面は runner.session.view() などを読み、進めるときは runner.advance を使う（session.advance を直接呼ばない）。
// choice: true のとき、主人公の決定的場面で止まる（B29。advance の戻り値に choice = 場面の情報）。runner.choose で選んでから advance で続ける。
// 止まっても「おまかせ」で続ければ、止めない試合と同じ結果（エンジンの約束）。runner.setChoiceOn(false) で以後は止めない。
export function createMatchRunner(prepared, { choice = false } = {}) {
  let session = new MatchSession(prepared.input, { day: prepared.day }), choiceOn = choice;
  let shift = null, next = 0, queue = null, early = null, pushOn = false; // pushOn: 「指示」ボタンで押した「次の判断で止める」（止まるまで保つ。交代で試合を作り直しても arm が入れ直す）
  // early: 終盤に入る前までの、主人公の「奪う＋インターセプト」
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
  // 後ろのポジション（CB・SB・DM）は相手ゴール近くでボールを持つことがまれなので、攻撃の場面を広く取る（敵陣に入った攻撃参加と、遠めのシュートも止める）。止めるだけで、試合の結果は変えない
  const heroPos = prepared.rosters[0].find((p) => p.id === HERO_ID)?.play?.mainPosition;
  const BACK = ['CB', 'LB', 'RB', 'DM'].includes(heroPos);
  const backStops = { dist: 50, xg: 0.02, passP: 0.5, fwd: 6, gap: 3 * MIN };
  // 守備の決定的場面（「プレーする」だけ）: 相手が自陣でボールを持ち、主人公が近くにいるとき。試合を止めるだけで、結果は選んだ指示（order）でだけ変わる
  const DEF = { max: 3, gap: 8 * MIN, ball: 17, near: 12, min: 2 };
  let defN = 0, defAt = -DEF.gap, defHit = null, total = 0; // total: 攻撃の自動の止まりの、試合全体の上限（画面の n/max 用）
  function defenseStop(spell) {
    if (!choiceOn || !spell || !(spell.slot > 0) || spell.to !== Infinity || defN >= DEF.max) return null;
    const from = spell.from, i = spell.slot;
    return (m) => {
      if (m.t < from || m.t - defAt < DEF.gap || m.t % 5 || m.hold) return false;
      const f = frame(m);
      if (!(f.own > 11) || defN >= halfCap(DEF.max, f.half)) return false;
      const bx = f.ball[0], by = f.ball[1], gs = attackSign(f.half) || 1;
      if (bx * gs > -DEF.ball) return false; // 自陣の深い側だけ
      const x = f.xy[2 * i], y = f.xy[2 * i + 1], d = Math.sqrt((bx - x) ** 2 + (by - y) ** 2);
      if (!(d >= DEF.min && d <= DEF.near)) return false;
      defN++; defAt = m.t; defHit = { defense: true, t: m.t, x, y };
      return true;
    };
  }
  // 止める設定を、いまの主人公の持ち場と残り時間に合わせる（交代で作り直した試合・途中出場・退いたあと）。止まっている間は呼ばない
  function arm() {
    const spell = choiceOn ? heroSpell(session.input, session.match.log) : null, m = session.match;
    const on = !!spell && spell.slot > 0 && spell.to === Infinity && m.t >= spell.from, max = on ? choiceMax(spell.from) : 0;
    session.pauseIf = defenseStop(spell);
    total = max > 0 ? max + (BACK ? 1 : 0) : 0;
    const cap = halfCap(total, frame(m).half);
    // 押した「次の判断で止める」は上限 0 でも止まる（B64: 押した発動は無制限。自動の最大 3 回・間には数えない）
    setChoiceStops(m, on && (cap > 0 || pushOn) ? { k: 0, slot: spell.slot, ...(BACK ? backStops : {}), max: cap, ...(pushOn ? { next: true } : {}) } : null);
  }
  function choose(pick) {
    const m = session.match;
    setChoice(m, pick); // 止まっていない・候補の無い種類・二重の選択は例外
    const change = structuredClone(m.input.changes.at(-1));
    session.input.changes.push(change); // 交代で試合を作り直しても、選択が残るように（MatchSession.instr と同じ）
    return change;
  }
  // 止まった出来事を、呼び出し側の stops が頼んでいたか（MatchSession.advance と同じ判定。止まった出来事はその種類の最後の記録）
  function asked(type, stops) {
    if (stops[type]) return true;
    const e = session.match.log.findLast((x) => x[1] === type);
    return !!e && e[2] === 0 && (stops.ownRed && type === EVENT.CARD && (e[4] === 2 || e[4] === 3) || stops.ownInjury && type === EVENT.INJURY && e[5] > 0);
  }
  function advance(until = Infinity, stops = {}, trail = 0) {
    const frames = [], posts = [], fresh = cues.length;
    for (;;) {
      if (!session.match.hold) arm();
      const point = shift === null ? PROBE : next < queue.length ? queue[next].minute * MIN + shift : Infinity;
      // 主人公の出入り（交代・退場・離脱）で止める設定が変わるので、その出来事で一度戻って arm し直す（呼び出し側が頼んでいない止まりは続ける）
      const view = session.advance(Math.min(until, point), choiceOn ? { ...stops, ...HERO_OFF } : stops, trail);
      if (view.choice && !view.choice.push) view.choice.max = total; // 前半は上限を1つ少なくして止めているので、表示は全体の回数に戻す
      if (view.choice?.push) pushOn = false; // 押した分で止まった（使い切り）
      cues.push(...view.cues);
      if (view.trail) frames.push(...view.trail);
      if (view.posts) posts.push(...view.posts);
      if (defHit) { const defense = defHit; defHit = null; return { ...view, defense, cues: cues.slice(fresh), posts, ...(trail > 0 ? { trail: frames } : {}) }; }
      if (!view.finished && view.frame.t >= point) {
        if (shift === null) { shift = view.frame.pend - 90 * MIN; schedule(); }
        else if (queue[next].k === 2) { early = defense(heroRow(session)); next++; }
        else substitute(queue[next++]);
        if (!view.stopped && !view.choice && view.frame.t < until) continue;
      }
      if (view.stopped && !view.choice && !view.finished && view.frame.t < until && !asked(view.stopped, stops)) continue;
      return { ...view, cues: cues.slice(fresh), posts, ...(trail > 0 ? { trail: frames } : {}) };
    }
  }
  function result() {
    const view = session.result();
    cues.push(...view.cues);
    return summarize(prepared, session, view, cues, early);
  }
  // 「指示」ボタン（B64）: 主人公の次の判断で止める。止まるまで有効（ボールを持つまで待つ）。何度押しても同じ。観戦（止める設定が入っている試合）だけ
  function push() {
    if (!choiceOn) throw new Error('この試合では指示できません');
    if (session.match.hold) return false; // もう止まっている
    pushOn = true; arm();
    return true;
  }
  // 動きの指示（engine の order）を主人公に入れる。観戦の試合だけ。主人公が出ていないときは例外
  function order(act, o) {
    if (!choiceOn) throw new Error('この試合では指示できません');
    const spell = heroSpell(session.input, session.match.log), m = session.match;
    if (!spell || !(spell.slot > 0) || m.t < spell.from || spell.to !== Infinity) throw new Error('いまは指示できません');
    setOrder(m, 0, spell.slot, act, o);
    const change = structuredClone(m.input.changes.at(-1));
    session.input.changes.push(change);
    return change;
  }
  // 止まっている間の候補の見込み（engine の choiceEval。状態を変えない）。候補が無ければ null
  const evalChoice = (cand) => choiceEval(session.match, cand);
  return { advance, result, choose, push, order, evalChoice, get pushing() { return pushOn; }, get choiceOn() { return choiceOn; }, setChoiceOn(on) { choiceOn = !!on; if (!on) { pushOn = false; session.pauseIf = null; setChoiceStops(session.match, null); } },
    get held() { return session.match.hold ?? null; }, get session() { return session; } };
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
// 再生用: 試合を1回だけ最後まで進めながら、主人公の統計の増えた時刻を拾う（試合の結果は runMatch と同じ。刻みを変えても同じ結果になる）。
// 戻り値 { result, marks, events }。marks: [{ t, kind: 'key'|'tackle'|'lost'|'miss', n }]。t は増えた刻み（step）の真ん中。key=キーパス・tackle=奪う+インターセプト・lost=ボールを失う・miss=パスの失敗。保存しない。
export function runMatchMarks(prepared, step = 2 * HZ) {
  if (prepared.simple) return { result: simpleMatch(prepared), marks: [], events: [] };
  const runner = createMatchRunner(prepared), marks = [];
  const read = () => { const r = heroRow(runner.session); return r?.min > 0 ? { key: r.key, tackle: r.tklW + r.int, lost: r.disp, miss: r.pas - r.pasOk } : null; };
  let before = null;
  for (let t = step; ; t += step) {
    const view = runner.advance(t), now = read();
    if (now) {
      for (const kind of ['key', 'tackle', 'lost', 'miss']) if (before && now[kind] > before[kind]) marks.push({ t: Math.max(0, view.frame.t - (step >> 1)), kind, n: now[kind] - before[kind] });
      before = now;
    }
    if (view.finished) break;
  }
  const events = runner.session.view().events; // 記録に残さない出来事（セーブ・ファウル）も含む全部。再生の採点の割り当てに使う（保存しない）
  return { result: runner.result(), marks, events };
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
// 決定的場面の選択（おまかせ以外）の良し悪し（B29）。同じ入力をもう一度進めて、選んだ時刻と CHOICE.window 秒後の主人公の統計の差を見る
// （パスの成功・ボールを失った、は記録に無いため。receivedFeeds と同じやり方。選択が無ければ計算しない）。戻り値 [{ t, choice, out: 1|0|-1 }]
const CHOICE_KEYS = ['goals', 'ast', 'shots', 'sot', 'pas', 'pasOk', 'disp', 'fouled'];
// facts（任意の Map）を渡すと、時刻 → 統計の増え＋saved（本人のシュートを相手 GK が止めた）を入れる。戻り値と採点は変えない
export function choiceOutcomes(input, day, facts) {
  const picks = input.changes.filter((c) => c.type === 'choice' && c.k === 0 && c.choice !== 'auto').sort((a, b) => a.t - b.t);
  if (!picks.length) return [];
  const span = CHOICE.window * HZ, times = [...new Set(picks.flatMap((c) => [c.t, c.t + span]))].sort((a, b) => a - b);
  const replay = new MatchSession(input, { day }), rows = new Map();
  for (const t of times) {
    replay.advance(t);
    const row = heroRow(replay);
    rows.set(t, Object.fromEntries(CHOICE_KEYS.map((k) => [k, row?.[k] ?? 0])));
  }
  return picks.map((c) => {
    const a = rows.get(c.t), b = rows.get(c.t + span);
    const d = Object.fromEntries(CHOICE_KEYS.map((k) => [k, b[k] - a[k]]));
    facts?.set(c.t, { ...d, saved: keeperSaved(replay.match.log, c.slot, c.t, c.t + span) });
    return { t: c.t, choice: c.choice, out: choiceOutcome(d) };
  });
}
// (from, to] の自チーム持ち場 slot のシュートのうち、次のシュートより先に相手 GK のセーブが記録されたものがあるか
export function keeperSaved(log, slot, from, to) {
  let mine = false;
  for (const e of log) {
    if (e[0] <= from || e[0] > to) continue;
    if (e[1] === EVENT.SHOT) mine = e[2] === 0 && e[3] === slot;
    else if (mine && e[1] === EVENT.SAVE && e[2] === 1) return true;
  }
  return false;
}
// 要求・練習の成果・採点。成果は、意識している場面（試合前の focus）だけ。
function judgeHero(prepared, match) {
  const facts = matchFacts(match), ctx = { markSlot: prepared.markSlot, instr: prepared.instr };
  const position = prepared.rosters[0].find((p) => p.id === HERO_ID).play.mainPosition;
  const request = Object.fromEntries(Object.entries(prepared.request).map(([k, id]) => [k, { id, met: requestMet(id, facts, ctx) }]));
  return { ...request, fruits: fruits(prepared.focus?.scene, facts, ctx), rating: rating(facts, position, request.match.met), choices: match.choices };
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
  const choices = row ? choiceOutcomes(input, prepared.day) : [];
  const judge = judgeHero(prepared, { events: view.events, cues: heroCues, stats, spell, min: row ? row.min : 0, lateDefense, received, choices });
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
  if (state.phase !== 'season' || main.status === 'injured' || main.status === 'nt' || played.hero.min + cupMin >= SUB_MATCH_MIN) return null;
  // 本戦で怪我をしたら出られない
  if (played.replay && matchInjuries(played.replay.input, played.replay.events).some((x) => x.team === 0 && x.id === HERO_ID)) return null;
  const week = practiced(state), day = matchDay(state), hero = week.hero;
  if (injured(hero, day)) return null;
  const used = new Set(main.lineups[0].starters.map((p) => p.id)), rest = squad(week).filter((p) => !used.has(p.id));
  // 負傷者が重なって先発（GK1＋外野手10）を組めないときは、サブ組の試合なし（進行は止めない）
  if (!rest.some((p) => p.id === HERO_ID) || !canLineup(rest, day)) return null;
  const lineup = selectLineup(rest, state.manager.style, { day, forceStart: HERO_ID });
  // 相手: 自クラブと本戦の相手を除くクラブから1つ。そのクラブのサブ組 = 強さ −4 の別の25人
  const own = ownIndex(state), mainIndex = main.fixture.isHome ? main.fixture.away : main.fixture.home;
  const choices = state.league.clubs.map((_, i) => i).filter((i) => i !== own && i !== mainIndex);
  const index = choices[rand(state.seed, P.subOpp, `${state.season}:${state.round}`, 0, 0, choices.length - 1)], club = state.league.clubs[index];
  const other = createTeammates(state.seed, club.name, club.strength + SUB_OPP_GAP, null, { season: state.season, real: state.real, sub: true, gap: SUB_OPP_GAP });
  const opponentLineup = selectLineup(other, club.style);
  const initial = defaultInstr(hero, opponentLineup.starters), heroInstr = instr === undefined ? initial : checkInstr(instr);
  return { sub: true, season: state.season, round: state.round, day: state.clock.day, opponent: club.name, opponentIndex: index, kits: clubKits(state, club.name),
    fixture: { round: state.round, isHome: true, sub: true }, status: 'start',
    plan: structuredClone(state.plan), focus: structuredClone(hero.focus), instr: heroInstr ?? null, defaultInstr: initial ?? null,
    request: { match: matchRequest(state), season: state.manager.seasonRequest },
    markSlot: heroInstr?.mark ?? centralSlot(opponentLineup.starters),
    lineups: [lineup, opponentLineup], rosters: structuredClone([squad(week), other]),
    input: matchInput(subMatchSeed(state), inputTeam(lineup, state.manager.style, heroInstr), inputTeam(opponentLineup, club.style)) };
}

// 長期プレイの自動進行（画面なし。sim/ を直接呼ぶ）。
// 使い方: node tools/longplay.mjs --level weak|standard|strong --policy omakase|kodawari|hochi --seed 1 --years 10 --out DIR
//   任せる(omakase): おすすめの練習（バランス）・自動の先発・戦術は標準。候補を1回ずつ視察し、おすすめ表示の選手に声をかける。通知は画面の既定。
//   こだわる(kodawari): 下の KODAWARI の方針。
//   放置(hochi): 開始時の週の練習のまま。勧誘・合宿・スポンサー以外の操作をしない（比較用）。
//   --parts recruit,training,tactics,club … kodawari のうち指定した部分だけ使い、残りは任せる（差の内訳用）。
// 出力: DIR/<level>_<policy>_<seed>.json（年ごとの数字・全試合・エラー）。年ごとに .ckpt.gz を残し、同じ指定で再実行すると続きから。
// まとめて回すのは tools/longplay-run.mjs、集計は tools/longplay-report.mjs。
import fs from 'node:fs';
import zlib from 'node:zlib';
import { newSeasonState, stepDay, changeState, finishMatchState, nextSeasonState } from '../sim/session.js';
import { pendingReports, acknowledgeReport, seasonEnded } from '../sim/seasonReview.js';
import { needsResponse } from '../sim/advance.js';
import { dueMatch, prepareOfficial, eligibleFor, opponentId, powerOf, winnerOf, seasonCompetitions, isOwnMatch } from '../sim/competitions.js';
import { baseSetup, hasStartingEleven, saveBaseSetup, automaticLineup, selectionScore, slotPositions } from '../sim/friendly.js';
import { todayBreakthrough, acknowledgeBreakthrough } from '../sim/growthTracking.js';
import { proNews } from '../sim/careers.js';
import { successionPending, successionView, inheritAceNumber } from '../sim/succession.js';
import { setCaptain, welcomeFemaleManager } from '../sim/captain.js';
import { captainScore } from '../sim/playerMood.js';
import { ownPlayers, isActivePlayer, roleScore, primaryPosition } from '../sim/players.js';
import { talkNoticeOpen, introLine } from '../sim/talkView.js';
import { respondToTalk } from '../sim/clubTalk.js';
import { TALK_TOPICS } from '../sim/talk.js';
import { respondToArc } from '../sim/arcClub.js';
import { arcChoices } from '../sim/arc.js';
import { isPopupTalk, interruptMode } from '../sim/interrupts.js';
import { reserveTiredSubs, AUTO_SUB_DEFAULT } from '../sim/fatigueSuggest.js';
import { calendar } from '../sim/clock.js';
import { MatchSession } from '../sim/matchSession.js';
import { matchXg } from '../sim/matchEvents.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import { changeWeek, changeRestThreshold } from '../sim/training.js';
import { setTeamFocus, setPlayerFocus } from '../sim/trainingFocus.js';
import { coachAction, campReason } from '../sim/clubActivities.js';
import { answerSponsor, sponsorOf } from '../sim/sponsor.js';
import { chooseGoal } from '../sim/coach.js';
import { goalPromptNeeded } from '../sim/yearGoals.js';
import { upgradeGround, nextGroundUpgrade, FINANCE, fmgrMonthly } from '../sim/finance.js';
import { setEquipPlan, equipSubOf, planCost, EQUIP_SLOTS } from '../sim/equipPlans.js';
import { recruitmentAction, recruitingOpen, discoverRecruit, recruitRecommendation, estimatedRank, admissionChance, actionUsed } from '../sim/recruiting.js';
import { standingOf } from '../sim/standing.js';
import { highSchoolRank, FIELD_AXES } from '../sim/playerPresentation.js';
import { AB } from '../engine/abil.js';
import { serialize, deserialize } from '../sim/save.js';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const level = arg('level', 'weak'), policy = arg('policy', 'omakase'), seed = Number(arg('seed', 1)), years = Number(arg('years', 10));
const outDir = arg('out', 'longplay-out'), kind = arg('kind', 'public');
const parts = arg('parts', policy === 'kodawari' ? 'recruit,training,tactics,club' : '').split(',').filter(Boolean);
const K = part => parts.includes(part);
const label = policy === 'kodawari' && parts.length < 4 ? `only-${parts.join('+')}` : policy;

const errors = [], errorSeen = new Map(), matches = [], yearRows = [];
const note = (where, e, state) => {
  const key = `${where}: ${e?.message ?? e}`;
  errorSeen.set(key, (errorSeen.get(key) ?? 0) + 1);
  if (errorSeen.get(key) === 1) errors.push({ where, message: e?.message ?? String(e), day: state?.clock.day, stack: e?.stack?.split('\n').slice(1, 4).join(' | ') });
};
const attempt = (state, where, fn, silent = false) => { try { return changeState(state, fn); } catch (e) { if (!silent) note(where, e, state); return state; } };

// ---------- こだわる方針（KODAWARI） ----------
// 練習: 午前・午後を固定で組む（月:基礎/パス 火:フィジカル/シュート 水:休 木:守備/戦術 金:シュート/戦術軽め 土:紅白戦/基礎 日:休）。疲労60以上は個別に休ませる。
//   個人の重点: 3年は長所を伸ばす、1・2年は短所を鍛える。毎日の行動枠: 勧誘期間は勧誘、それ以外はやる気の低い選手を励ます→主力に個別指導。
// 戦術: 4月に先発の点の合計が最大の陣形を選ぶ。試合ごとに相手の力で切替（格上: 引いて速攻 / 格下: 高い位置で奪う / 互角: 標準）。
// 勧誘: 全候補を視察し切る→探して増やす→今の1年生の平均より上の候補に、伸び幅×入部率の順で最大12人まで声をかける。
// 運営: マネージャーを迎える・用具を収入の範囲で上げる・積立がたまればグラウンド整備・合宿は春夏とも。
const S = (menu, intensity = 'normal') => ({ menu, intensity });
const KWEEK = [[S('basic'), S('pass')], [S('physical'), S('shoot')], [S('rest'), S('rest')], [S('defense'), S('tactics')], [S('shoot'), S('tactics', 'light')], [S('scrimmage'), S('basic')], [S('rest'), S('rest')]]
  .map(([am, pm]) => ({ ...am, pm }));
const manager = { menu: 'manager', intensity: 'normal', theme: 'balanced' };
const FORMS = ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-1-4-1', '5-3-2'];
const DEFENSIVE = { line: -0.5, pressZone: -0.5, risk: -0.5, build: 0.5, onWin: 1 };
const ATTACKING = { line: 0.5, pressZone: 0.5, pressPower: 0.5, risk: 0.3, onLose: 0.5 };

const players = s => ownPlayers(s).filter(isActivePlayer);

function seasonSetup(state) {
  let s = state;
  if (policy === 'omakase') s = attempt(s, 'week', x => changeWeek(x, Array.from({ length: 7 }, () => ({ ...manager, pm: { ...manager } }))));
  if (K('training')) {
    s = attempt(s, 'week', x => changeWeek(x, KWEEK));
    s = attempt(s, 'rest', x => changeRestThreshold(x, 60));
    for (const p of players(s)) s = attempt(s, 'focus', x => setPlayerFocus(x, p.id, p.grade === 3 ? 'strength' : 'weakness'));
  } else if (policy !== 'hochi' && policy !== 'omakase') s = attempt(s, 'week', x => changeWeek(x, Array.from({ length: 7 }, () => ({ ...manager, pm: { ...manager } }))));
  if (K('tactics')) {
    let best = null;
    for (const formation of FORMS) {
      const selection = automaticLineup(s, formation);
      if (!selection) continue;
      const pos = slotPositions(formation);
      const score = selection.slice(0, 11).reduce((n, id, i) => n + selectionScore(s.persons[id], pos[i]), 0);
      if (!best || score > best.score) best = { formation, selection, score };
    }
    if (best) s = attempt(s, 'formation', x => saveBaseSetup(x, { ...baseSetup(x), formation: best.formation, roles: undefined, zones: undefined, selection: best.selection }));
    const cap = players(s).filter(p => p.grade >= 2).sort((a, b) => captainScore(b) - captainScore(a))[0];
    if (cap) s = attempt(s, 'captain', x => setCaptain(x, cap.id));
  }
  return s;
}

function matchSetup(state, fixture) {
  const setup = baseSetup(state, eligibleFor(state, fixture));
  const confirmed = { ...setup, selection: setup.selection.filter(Boolean) };
  if (K('tactics')) {
    const diff = powerOf(state, opponentId(state, fixture)) - powerOf(state, state.ownSchool);
    confirmed.tactics = { ...confirmed.tactics, ...(diff > 0.7 ? DEFENSIVE : diff < -0.7 ? ATTACKING : {}) };
  }
  return confirmed;
}

// ---------- 通知（ui/devAuto.js（B205）と同じ扱い） ----------
function autoNotices(state) {
  let next = state;
  const apply = (where, f) => { next = attempt(next, where, f); };
  const today = k => next.inbox.filter(e => e.kind === k && e.day === next.clock.day && !e.done);
  const big = todayBreakthrough(next);
  if (big) apply('breakthrough', s => acknowledgeBreakthrough(s, big.id));
  for (const e of pendingReports(next)) apply('report', s => acknowledgeReport(s, e.id));
  for (const k of ['campOpen', 'compEnd', 'birthday']) for (const e of today(k)) apply(k, s => acknowledgeReport(s, e.id));
  for (const id of proNews(next)?.ids ?? []) apply('proNews', s => acknowledgeReport(s, id));
  if (successionPending(next)) {
    const view = successionView(next);
    if (view.captain && view.candidates.length) apply('captain', s => setCaptain(s, view.candidates[0].id));
    for (const { no } of view.numbers) {
      const to = players(next).sort((a, b) => b.grade - a.grade || a.play.no - b.play.no)[0];
      try { next = changeState(next, s => inheritAceNumber(s, no, to?.id ?? null)); }
      catch { apply('ace', s => inheritAceNumber(s, no, null)); }
    }
  }
  const first = (choices, respond) => { for (const c of choices) { try { next = changeState(next, s => respond(s, c).state); return; } catch { /* 次の選択肢 */ } } };
  for (const e of today('talk')) if (isPopupTalk(e) && talkNoticeOpen(next, e) && introLine(next, e))
    first(TALK_TOPICS[e.params.topic].choices, (s, c) => respondToTalk(s, e.id, c));
  for (const e of today('arc')) if (e.params.expires > next.clock.day) {
    const run = next.club.arcs?.run.find(r => r.type === e.params.type && r.a === e.params.a && r.b === e.params.b && r.ep === e.params.ep);
    if (run) first(arcChoices(run.type, run.ep), (s, c) => respondToArc(s, e.id, c));
  }
  return next;
}

// ---------- 毎日の操作 ----------
const canAct = s => !actionUsed(s) && !needsResponse(s);
function recruitDay(s) {
  if (!recruitingOpen(s) || !s.recruit.pool.length || !canAct(s)) return s;
  const r = s.recruit, invited = Object.keys(r.offers).length;
  const scout = (need) => r.pool.find(id => (r.obs[id] || 0) < need);
  if (K('recruit')) {
    const unseen = scout(100);
    if (unseen) return attempt(s, 'scout', x => recruitmentAction(x, unseen, 'scout'));
    if (r.pool.length < 24 && calendar(s.clock.day).month !== 1) return attempt(s, 'discover', x => discoverRecruit(x));
    if (invited < 12) {
      // 声かけで入る選手は一般入部の枠を置き換えるので、今の1年生の平均より上の候補だけに声をかける
      const bar = mean(players(s).filter(p => p.grade === 1).map(roleScore)) ?? 0;
      const value = id => (roleScore(s.persons[id]) - bar) * admissionChance(s, id);
      const best = r.pool.filter(id => !r.offers[id] && value(id) > 0).sort((a, b) => value(b) - value(a))[0];
      if (best) return attempt(s, 'invite', x => recruitmentAction(x, best, 'invite'));
    }
    return s;
  }
  const unseen = scout(1);
  if (unseen) return attempt(s, 'scout', x => recruitmentAction(x, unseen, 'scout'));
  if (invited < 12) {
    const pick = r.pool.find(id => !r.offers[id] && ['おすすめ', '戦力として期待', '補強向き'].includes(recruitRecommendation(s, id).label));
    if (pick) return attempt(s, 'invite', x => recruitmentAction(x, pick, 'invite'));
  }
  return s;
}
function clubDay(state) {
  let s = state;
  if (policy === 'hochi') {
    if (sponsorOf(s)?.status === 'offer') s = attempt(s, 'sponsor', x => answerSponsor(x, true));
    return s;
  }
  if (sponsorOf(s)?.status === 'offer') s = attempt(s, 'sponsor', x => answerSponsor(x, true));
  if (goalPromptNeeded(s)) s = attempt(s, 'goal', x => chooseGoal(x, 1), true);
  if (canAct(s) && !campReason(s)) s = attempt(s, 'camp', x => coachAction(x, 'camp'));
  s = recruitDay(s);
  if (K('club') && calendar(s.clock.day).date === 2) {
    const f = s.club.finance, kindOf = s.schools[s.ownSchool].kind, income = FINANCE[kindOf].annual + FINANCE[kindOf].monthly * 12;
    const upkeep = FINANCE.maintenance[s.schools[s.ownSchool].facility];
    if (!s.club.fmgr && f.budget + f.savings >= 60) s = attempt(s, 'fmgr', x => welcomeFemaleManager(x));
    const plan = equipSubOf(s).next;
    const slot = [...EQUIP_SLOTS].filter(k => plan[k] < 3).sort((a, b) => plan[a] - plan[b])[0];
    if (slot && (planCost({ ...plan, [slot]: plan[slot] + 1 }) + fmgrMonthly(s)) * 12 <= income - upkeep - 20)
      s = attempt(s, 'equip', x => setEquipPlan(x, slot, plan[slot] + 1));
    const work = nextGroundUpgrade(s);
    if (work && work.after >= 40) s = attempt(s, 'ground', x => upgradeGround(x));
  }
  if (K('training') && canAct(s)) {
    const squad = players(s);
    const low = squad.filter(p => (p.play.cond.morale ?? 50) < 40).sort((a, b) => a.play.cond.morale - b.play.cond.morale)[0];
    if (low) { const before = s; s = attempt(s, 'meeting', x => coachAction(x, 'meeting', low.id), true); if (s !== before) return s; }
    const star = squad.filter(p => !(p.play.cond.instruction?.until > s.clock.day) && !p.play.conversion && !(p.play.cond.injury?.until > s.clock.day))
      .sort((a, b) => roleScore(b) - roleScore(a))[s.clock.day % 5];
    if (star) {
      const weak = [...Array(27).keys()].sort((a, b) => star.play.ab[a] - star.play.ab[b])[0];
      s = attempt(s, 'instruction', x => coachAction(x, 'instruction', star.id, weak), true);
    }
  }
  return s;
}

// ---------- 試合 ----------
let matchMs = 0;
async function doMatch(state) {
  const fixture = dueMatch(state), comp = state.comps[fixture.comp];
  const confirmed = matchSetup(state, fixture);
  if (!hasStartingEleven(confirmed.selection)) throw new Error(`先発11人がそろわない（${comp.code} 部員${players(state).length}人）`);
  const session = prepareOfficial(state, confirmed, fixture.id);
  session.practice = comp.code === 'friendly';
  const t0 = performance.now();
  const sim = new MatchSession(session.input, { day: state.clock.day });
  let view = sim.view();
  // 「終了まで」と同じ: ゲーム内30秒ごとに体力の自動交代を見ながら最後まで
  for (let guard = 0; !view.finished && view.frame.half !== 5; guard++) {
    if (guard > 2000) throw new Error('試合が終わらない');
    view = (await reserveTiredSubs(view, { persons: state.persons, limit: AUTO_SUB_DEFAULT, sub: (slot, bench) => sim.substitute(slot, bench) })).view;
    view = sim.advance((Math.floor(view.frame.t / 600) + 1) * 600);
  }
  if (!view.finished) view = sim.advance(Infinity);
  const result = sim.result();
  const next = finishMatchState(state, session, result);
  matchMs += performance.now() - t0;
  const done = next.matches[fixture.id], i = session.selfAway ? 1 : 0;
  const gf = i ? done.res.a : done.res.h, ga = i ? done.res.h : done.res.a;
  const shots = [0, 0];
  for (const e of result.events) if (e[1] === 2) shots[e[2]]++;
  const xg = matchXg(result.events, ENGINE_VERSION) || [];
  const won = done.res.pk ? winnerOf(done) === state.ownSchool : gf > ga;
  matches.push({
    year: calendar(state.clock.day).season, month: calendar(state.clock.day).month, comp: comp.code, opp: state.schools[opponentId(state, fixture)].name,
    diff: +(powerOf(state, opponentId(state, fixture)) - powerOf(state, state.ownSchool)).toFixed(2),
    gf, ga, pk: !!done.res.pk, won, shots, xg: [+(xg[0] ?? 0).toFixed(2), +(xg[1] ?? 0).toFixed(2)],
    subs: result.events.filter(e => e[1] === 10 && e[2] === 0 && e[5] === 1).length, ex: result.extreme?.length ?? 0
  });
  return next;
}

// ---------- 年の記録 ----------
const RANKS = ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];
const mean = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null;
function squadShot(s) {
  const list = players(s), ranks = {};
  for (const p of list) { const r = highSchoolRank(roleScore(p)); ranks[r] = (ranks[r] || 0) + 1; }
  const top = list.map(roleScore).sort((a, b) => b - a).slice(0, 11);
  const best11 = list.slice().sort((a, b) => roleScore(b) - roleScore(a)).slice(0, 11).filter(p => primaryPosition(p) !== 'GK');
  const axes = Object.fromEntries(FIELD_AXES.map(([name, keys]) => [name, mean(best11.map(p => keys.reduce((n, k) => n + p.play.ab[AB[k]], 0) / keys.length))]));
  return {
    best: mean(top.slice(0, 1)), axes, ab15: list.reduce((n, p) => n + p.play.ab.filter(v => v >= 150).length, 0),
    size: list.length, byGrade: [1, 2, 3].map(g => list.filter(p => p.grade === g).length), ranks,
    top11: mean(top), power: +powerOf(s, s.ownSchool).toFixed(2), standing: standingOf(s),
    gradeScore: [1, 2, 3].map(g => mean(list.filter(p => p.grade === g).map(roleScore)))
  };
}
function yearRow(state, start, extra) {
  const year = calendar(state.clock.day).season, own = state.ownSchool;
  const comps = seasonCompetitions(state, year).filter(c => c.teams.includes(own)).map(c => {
    const mine = Object.values(state.matches).filter(m => m.comp === c.id && isOwnMatch(state, m) && m.res);
    const wins = mine.filter(m => winnerOf(m) === own).length;
    return { code: c.code, name: c.name, teams: c.teams.length, played: mine.length, wins, champion: c.champion === own,
      ...(c.kind === 'league' ? { rank: c.table.findIndex(r => r[0] === own) + 1, tier: c.tier } : { rounds: c.plan.days.length }) };
  });
  const gains = Object.entries(state.club.training.baseline).filter(([id]) => state.persons[id])
    .map(([id, ab]) => ({ g: state.persons[id].grade, v: roleScore(state.persons[id]) - roleScore({ ...state.persons[id], play: { ...state.persons[id].play, ab } }) }));
  const inbox = state.inbox.filter(e => e.day > start);
  const kinds = {};
  for (const e of inbox) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
  const topics = {};
  for (const e of inbox) if (e.kind === 'talk') topics[e.params.topic] = (topics[e.params.topic] || 0) + 1;
  const text = serialize(state);
  const f = state.club.finance;
  return {
    year, comps, gain: [1, 2, 3].map(g => mean(gains.filter(x => x.g === g).map(x => x.v))),
    end: squadShot(state), kinds, topics,
    popups: inbox.filter(e => e.need || interruptMode(e) !== 'home').length,
    finance: { budget: f.budget, savings: f.savings, facility: state.schools[own].facility, step: f.groundStep ?? 0, equip: planCost(equipSubOf(state).next), fmgr: state.club.fmgr?.n ?? 0, sponsor: sponsorOf(state)?.status ?? null },
    alumni: Object.values(state.archive.alumni || {}).filter(a => a.log.some(l => l[1] > 0)).length,
    nt: Object.values(state.archive.alumni || {}).filter(a => a.cur?.nt).length,
    saveKB: Math.round(Buffer.byteLength(text) / 1024), gzipKB: Math.round(zlib.gzipSync(text).length / 1024),
    ...extra
  };
}

// ---------- 本体 ----------
const T = {};
const timed = (k, fn) => { const t = performance.now(); try { return fn(); } finally { T[k] = (T[k] || 0) + performance.now() - t; } };
async function main() {
  const began = performance.now();
  fs.mkdirSync(outDir, { recursive: true });
  const base = `${outDir}/${level}_${label}_${seed}`, ckpt = `${base}.ckpt.gz`;
  const maxSec = Number(arg('maxsec', 0)); // 0=無制限。超えたら日の区切りで途中保存して終わる（同じ指定で再実行すると続きから）
  let partial = null;
  const write = extra => fs.writeFileSync(ckpt, zlib.gzipSync(JSON.stringify({ state: serialize(state), initial, yearRows, matches, errors, errorCounts: Object.fromEntries(errorSeen), secBefore: secBefore + (performance.now() - began) / 1000, ...extra }), { level: 1 }));
  let state, initial, done = 0, secBefore = 0, ended = null;
  if (fs.existsSync(ckpt)) { // 途中から再開
    const c = JSON.parse(zlib.gunzipSync(fs.readFileSync(ckpt)));
    state = deserialize(c.state); ({ initial, done, secBefore } = c); partial = c.partial ?? null;
    yearRows.push(...c.yearRows); matches.push(...c.matches); errors.push(...c.errors);
    for (const [k, v] of Object.entries(c.errorCounts)) errorSeen.set(k, v);
  } else {
    state = newSeasonState(seed, { pref: 'kanagawa', schoolKind: kind, level });
    initial = squadShot(state);
  }
  for (let y = done; y < years && !ended; y++) {
    const t0 = performance.now(), mm = matchMs, prev = partial;
    partial = null;
    const start = prev?.start ?? state.clock.day - 1;
    if (!prev) state = seasonSetup(state);
    const april = prev?.april ?? squadShot(state);
    let roundTrips = prev?.roundTrips ?? 0, sameAfterLoad = prev?.sameAfterLoad ?? null, guard = prev?.guard ?? 0;
    const secOf = () => (prev?.sec ?? 0) + (performance.now() - t0) / 1000, matchSecOf = () => (prev?.matchSec ?? 0) + (matchMs - mm) / 1000;
    while (!seasonEnded(state)) {
      if (++guard > 1500) { ended = '日が進まない'; break; }
      if (maxSec && (performance.now() - began) / 1000 > maxSec) {
        write({ done: y, partial: { start, april, roundTrips, sameAfterLoad, guard: guard - 1, sec: secOf(), matchSec: matchSecOf() } });
        console.log(`途中保存 ${level} ${label} seed${seed} ${y + 1}年目 day${state.clock.day}`);
        process.exit(0);
      }
      try {
        state = timed('notices', () => autoNotices(state));
        state = timed('club', () => clubDay(state));
        state = timed('notices', () => autoNotices(state));
        if (dueMatch(state)) { state = await doMatch(state); continue; }
        const cal = calendar(state.clock.day);
        if (cal.date === 15) { // 保存して読み直し、読み直した方で続ける
          try { state = timed('save', () => deserialize(serialize(state))); roundTrips++; } catch (e) { note('save', e, state); }
          if (cal.month === 6) sameAfterLoad = timed('compare', () => compareAfterLoad(state));
        }
        let r = timed('step', () => stepDay(state));
        if (!r.advanced) { note('stuck', r.reason, state); r = stepDay(state, { force: true }); if (!r.advanced) { ended = `進めない: ${r.reason}`; break; } }
        state = r.state;
      } catch (e) { note('day', e, state); ended = e.message; break; }
    }
    const retired = Object.keys(state.archive.retired || {}).length;
    try { yearRows.push(yearRow(state, start, { april, roundTrips, sameAfterLoad, retired, sec: +secOf().toFixed(1), matchSec: +matchSecOf().toFixed(1), ms: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v)])) })); }
    catch (e) { note('yearRow', e, state); }
    if (ended) break;
    try {
      state = autoNotices(state);
      const invited = Object.keys(state.recruit.offers).length, pool = state.recruit.pool.length, rec = state.recruit.year;
      state = nextSeasonState(state);
      const result = state.archive.records[`recruit:${rec}`];
      const joined = (result?.joined || []).map(id => state.persons[id]);
      const entrants = players(state).filter(p => p.grade === 1);
      yearRows.at(-1).recruit = {
        pool, invited, joined: joined.length, joinedScore: mean(joined.map(roleScore)), joinedRanks: joined.map(p => highSchoolRank(roleScore(p))),
        entrants: entrants.length, entrantScore: mean(entrants.map(roleScore))
      };
    } catch (e) { note('transition', e, state); ended = e.message; }
    const row = yearRows.at(-1);
    if (!ended) write({ done: y + 1 });
    console.log(`${level} ${label} seed${seed} ${row.year}: 格${row.end.standing} 力${row.end.power} 部員${row.end.size} ${row.comps.filter(c => c.code !== 'friendly').map(c => c.code + (c.rank ? c.rank + '位(段' + c.tier + ')' : c.wins + '勝' + (c.champion ? '優勝' : ''))).join(' ')} ${row.sec}s`);
  }
  fs.writeFileSync(`${base}.json`, JSON.stringify({
    level, policy: label, seed, kind, years: yearRows, initial, ended, matches, errors, errorCounts: Object.fromEntries(errorSeen),
    sec: +(secBefore + (performance.now() - began) / 1000).toFixed(1)
  }));
  fs.rmSync(ckpt, { force: true });
  if (errors.length) console.log('errors:', JSON.stringify(Object.fromEntries(errorSeen)).slice(0, 600));
  console.log(`done ${level} ${label} seed${seed} ${((performance.now() - began) / 1000).toFixed(0)}s`);
}
// 読み直した状態と、読み直さない状態を20日進めて同じになるか
function compareAfterLoad(state) {
  const forward = input => {
    let s = input;
    for (let i = 0; i < 20 && !dueMatch(s) && !seasonEnded(s); i++) { s = autoNotices(s); const r = stepDay(s, { force: true }); if (!r.advanced) break; s = r.state; }
    return s;
  };
  try {
    const a = forward(structuredClone(state)), b = forward(deserialize(serialize(state)));
    return JSON.stringify(a) === JSON.stringify(b) ? true : JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)) ? 'order' : false;
  } catch (e) { note('compare', e, state); return false; }
}
const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;

await main();

// 高校モードの成長バランス測定（ゲームの挙動を変えない。sim/ は読むだけ。簡易試合＋出場の成長加算だけ再現）
// 使い方: node tools/growthbalance.mjs --level weak|standard|strong --mode none|light|daily --seed N [--years 10]
//          [--play cohesion|all] [--brief 1]  … cohesion=戦い方を1つ（堅守カウンター）に固定し戦術練習を週3コマ / all=それに加えて設備も整備。brief=年ごとの要約1行だけ出す
//          [--variant base|capA|cost|rival|diffHard|diffEasy|bonus|bonus2] --out 結果.json
// mode: none=視察・勧誘をしない（一般入部のみ）/ light=最初の12人だけ視察・勧誘 / daily=10月以降は毎日（探す→視察4回→声かけ12人）
// variant は「ゲームには入れない」試算。定数は変えず、測定側で効果を模す（README は docs/log の作業メモ）。
import { writeFile } from 'node:fs/promises';
import { newGame } from '../sim/state.js';

import { MatchSession } from '../sim/matchSession.js';
import { completeOfficial, otherLevel, createSeason, dueMatch, resolveOtherMatches, processRetirement, simpleResult, eligibleFor, prepareOfficial } from '../sim/competitions.js';
import { KANAGAWA_REAL } from '../sim/seasonProfile.js';
import { advanceDay } from '../sim/advance.js';
import { processReports } from '../sim/seasonReview.js';
import { financeMonth } from '../sim/finance.js';
import { equipmentMonth } from '../sim/equipment.js';
import { recoverInjuries } from '../sim/injuries.js';
import { recordBirthdays } from '../sim/birthdays.js';
import { recordCampOpen } from '../sim/clubActivities.js';
import { recordYearEvents } from '../sim/yearEvents.js';
import { recordGrowthHistoryDaily } from '../sim/growthHistory.js';
import { recordClubTalk } from '../sim/clubTalk.js';
import { recordClubArcs } from '../sim/arcClub.js';
import { seasonEnded, acknowledgeReport, pendingReports } from '../sim/seasonReview.js';
import { NAME_MATERIALS } from '../sim/materials.js';
import { initializePlayerTraining, changeWeek } from '../sim/training.js';
import { saveBaseSetup } from '../sim/friendly.js';
import { TACTIC_STYLES } from '../data/tacticStyles.js';
import { nextGroundUpgrade, upgradeGround } from '../sim/finance.js';
import { famOf } from '../sim/cohesion.js';
import { intakeOf } from '../sim/standing.js';
import { startNextSeason } from '../sim/seasonTransition.js';
import { syncCoach } from '../sim/coach.js';
import { cloneState } from '../sim/cold.js';
import { baseSetup, prepareFriendly } from '../sim/friendly.js';
import { recordTrainingMatch, processTrainingDay } from '../sim/training.js';
import { addPlayers, ownPlayers, isActivePlayer, primaryPosition, roleScore, roleAbilityKeys } from '../sim/players.js';
import { highSchoolRank } from '../sim/playerPresentation.js';
import { AB, NAB } from '../engine/abil.js';
import { calendar, dayFromDate } from '../sim/clock.js';
import { campReason, campWindow, coachAction, isCampDay, CAMP_GAIN } from '../sim/clubActivities.js';
import { ensureCandidates, discoverRecruit, recruitmentAction, recruitingOpen, estimatedRank } from '../sim/recruiting.js';
import { standingOf } from '../sim/standing.js';
import { hash4, hashStr } from '../engine/core/rng.js';

const arg = (n, f) => { const i = process.argv.indexOf('--' + n); return i < 0 ? f : process.argv[i + 1]; };
const level = arg('level', 'standard'), mode = arg('mode', 'daily'), seed = +arg('seed', 1), years = +arg('years', 8);
const variant = arg('variant', 'base'), out = arg('out', null), inplace = arg('inplace', '1') === '1';
const RANKS = 'SABCDEFG', rankOf = p => highSchoolRank(roleScore(p));
const keysOf = p => roleAbilityKeys(primaryPosition(p)).map(k => AB[k]);

// ---- 変種（試算用。ゲームのコードは変えない）
const parts = variant.split('+'), has = n => parts.includes(n), num = re => { const m = parts.map(p => re.exec(p)).find(Boolean); return m ? +m[1] : null; };
const V = {
  growthMul: num(/^g([0-9.]+)$/) ?? (has('diffHard') ? 0.8 : has('diffEasy') ? 1.2 : 1), // 能力の伸びの倍率（難易度の試算）
  costFactor: has('cost') ? 0.5 : 1,                                  // 視察・勧誘をした日は練習の伸びが半分
  bonusUnit: num(/^b([0-9.]+)$/) ?? (has('bonus') ? 0.4 : has('bonus2') ? 0.8 : 0), // 勝ち1回あたりの成長ボーナス（総合値の単位×重み）
  cap: has('capA') || has('capCamp'),
  campOld: has('campOld') || has('capCamp'), // 合宿の覚醒を B105 以前の人数（2〜3人）に戻した場合の試算
  rival: has('rival'),
  inject: has('inject'), // 毎年、最上位の素質層の新入生を4人足す（入部時の評価が高い選手の伸びの標本を増やす。順位・勧誘は乱さない）
  engine: has('engine') // 公式戦（友好試合以外）を実エンジンで最後まで回す（遅い。全国出場の年を実エンジンで測る）
};
// 格で来る選手のランクの上限（試算）: S は格80以上、A は格50以上、B は格20以上
const capScore = std => std >= 80 ? 1e9 : std >= 50 ? 104.9 : std >= 20 ? 91.9 : 79.9;
const LOSS = { S: .6, A: .4, B: .2 }; // 強豪校との取り合いで負ける基本確率（格が高いほど減る）

const ledgerKeys = ['train', 'campBoost', 'match', 'brkMatch', 'brkTrain', 'brkChallenge', 'brkSpont', 'campBreak', 'bonus', 'other'];
const zero = () => Object.fromEntries(ledgerKeys.map(k => [k, 0]));
const meta = new Map(); // pid -> {origin, entry, cum:{}, w:{train,camp,match arrays}, last}
const addMeta = (p, origin) => {
  if (meta.has(p.id)) return;
  meta.set(p.id, { origin, entry: roleScore(p), entryRank: rankOf(p), cum: zero(), pts: { train: Array(NAB).fill(0), camp: Array(NAB).fill(0), match: Array(NAB).fill(0) }, last: Array(NAB).fill(0), lastCamp: false });
};

let s = syncCoach(createSeason(newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level }), KANAGAWA_REAL));
const play = arg('play', 'none'), brief = arg('brief', '0') === '1';
const STYLE = TACTIC_STYLES.find(x => x.id === 'counter');
if (play !== 'none') {
  const lineup = s.club.lineup, setup = baseSetup(s);
  s = saveBaseSetup(s, { ...setup, tactics: { ...STYLE.tac } });
  s.club.lineup = { ...s.club.lineup, starters: lineup.starters, subs: lineup.subs }; // 先発は固定しない（従来どおり自動で組み直す）
  s = changeWeek(s, ['basic', 'tactics', 'rest', 'defense', 'tactics', 'tactics', 'rest'].map(menu => ({ menu, intensity: 'normal' })));
}
function facilityDay() {
  if (play !== 'all' || calendar(s.clock.day).date !== 1) return;
  try { const w = nextGroundUpgrade(s); if (w && w.after >= 0) s = upgradeGround(s); } catch (e) { }
}
for (const p of ownPlayers(s)) addMeta(p, 'initial');

// ---- 試合（簡易結果＋出場の成長加算を再現）
function playOwn(fixture) {
  if (V.engine && s.comps[fixture.comp]?.code !== 'friendly') {
    const setup = baseSetup(s, eligibleFor(s, fixture)), session = prepareOfficial(s, setup, fixture.id);
    const ms = new MatchSession(session.input, { day: session.day }); ms.advance(Infinity); const res = ms.result();
    const before = new Map(ownPlayers(s).filter(isActivePlayer).map(p => [p.id, s.club.training.progress[p.id]?.points.slice()]));
    { const f = s.matches[fixture.id], opp = f.home === s.ownSchool ? f.away : f.home, sc = session.selfAway ? res.score.slice().reverse() : res.score, own = f.home === s.ownSchool ? sc[0] : sc[1], oth = f.home === s.ownSchool ? sc[1] : sc[0];
      matchLog.push({ month: calendar(s.clock.day).month, lv: otherLevel(s.schools[opp]), w: own > oth ? 1 : own === oth ? 0.5 : 0, gf: own, ga: oth });
      if (brief) { const side = session.input.teams.map(t => { const ps = t.players.slice(0, 11), mine = ps.some(q => s.persons[q.id]?.school === s.ownSchool), rs = ps.map(q => s.persons[q.id]).filter(Boolean).map(roleScore), of = ps.slice(1); return { mine, rs: rs.length ? +(rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(1) : null, ab: +(of.reduce((a, q) => a + q.ab.reduce((x, y) => x + y, 0) / q.ab.length, 0) / of.length).toFixed(2) }; });
        const me = side[0].mine ? 0 : 1; console.log('M ' + JSON.stringify([calendar(s.clock.day).season, s.comps[fixture.comp].code, own > oth ? 1 : own === oth ? 0.5 : 0, side[me].rs, side[1 - me].rs, side[me].ab, side[1 - me].ab, own, oth])); } }
    s = completeOfficial(s, session, res);
    for (const [id, b] of before) { const m = meta.get(id), pr = s.club.training.progress[id]; if (m && b && pr) for (let k = 0; k < NAB; k++) m.pts.match[k] += pr.points[k] - b[k]; }
    return;
  }
  const result = simpleResult(s, fixture);
  const before = new Map(ownPlayers(s).filter(isActivePlayer).map(p => [p.id, s.club.training.progress[p.id]?.points.slice()]));
  try {
    const friendly = s.comps[fixture.comp]?.code === 'friendly';
    const setup = baseSetup(s, friendly ? undefined : eligibleFor(s, fixture));
    const session = friendly ? prepareFriendly(s, setup) : prepareOfficial(s, setup, fixture.id);
    fixture.res = result;
    recordTrainingMatch(s, { input: session.input, events: [] }, fixture.id);
    for (const [id, b] of before) { const m = meta.get(id), pr = s.club.training.progress[id]; if (m && b && pr) for (let k = 0; k < NAB; k++) m.pts.match[k] += pr.points[k] - b[k]; }
    // 公式戦に勝ったら出場選手へ成長ボーナス（試算）
    if (V.bonusUnit && !friendly && won(fixture)) {
      const comp = s.comps[fixture.comp], ri = comp?.rounds ? comp.rounds.findIndex(r => r.includes(fixture.id)) : 0, n = comp?.rounds?.length || 1;
      const w = (1 + 2 * (ri + 1) / n) * (comp?.code === 'league' ? .5 : 1);
      for (const pl of session.input.teams[0].players) {
        const p = s.persons[pl.id]; if (!p) continue;
        const ks = keysOf(p), gain = V.bonusUnit * w;
        for (const k of ks) p.play.ab[k] += gain; // roleScore は主要キーの平均なので、総合値がちょうど gain 上がる
        const m = meta.get(p.id); if (m) m.cum.bonus += gain;
      }
    }
  } catch (e) { fixture.res ??= result; if (!globalThis.__w) { globalThis.__w = 1; console.error("playOwn:", e.message); } }
  resolveOtherMatches(s); processRetirement(s);
}
const won = f => f.res && (f.home === s.ownSchool ? f.res.h > f.res.a || (f.res.h === f.res.a && f.res.pk && f.res.pk[0] > f.res.pk[1]) : f.res.a > f.res.h || (f.res.h === f.res.a && f.res.pk && f.res.pk[1] > f.res.pk[0]));

// ---- 視察・勧誘の方針
const std = () => standingOf(s);
let capped = new Set();
function applyCap() { // 候補の能力を格の上限へ（variant capA）
  if (!V.cap) return;
  for (const id of s.recruit.pool) {
    if (capped.has(id)) continue; capped.add(id);
    const p = s.persons[id], sc = roleScore(p), c = capScore(std());
    if (sc > c) { const f = c / sc; for (let k = 0; k < NAB; k++) p.play.ab[k] = Math.round(p.play.ab[k] * f * 10) / 10; }
  }
}
let actedToday = false;
function recruitDay() {
  actedToday = false;
  if (mode === 'none' || !recruitingOpen(s)) return;
  const c = calendar(s.clock.day), dayIdx = c.month >= 10 ? s.clock.day - dayFromDate(c.season, 10, 1) : s.clock.day - dayFromDate(c.season - 1, 10, 1);
  const pool = s.recruit.pool, invited = Object.keys(s.recruit.offers).length;
  const remaining = dayFromDate(c.month >= 10 ? c.season + 1 : c.season, 1, 31) - s.clock.day;
  const full = pool.filter(id => (s.recruit.obs[id] || 0) >= 100);
  const needInvite = Math.min(12, pool.length) - invited;
  try {
    if (mode === 'daily' && pool.length < 24 && dayIdx < 45) { s = discoverRecruit(s); actedToday = true; applyCap(); return; }
    const inviteTime = remaining <= needInvite + 2 || pool.every(id => (s.recruit.obs[id] || 0) >= 100);
    if (inviteTime && needInvite > 0) {
      const cand = pool.filter(id => !s.recruit.offers[id] && (s.recruit.obs[id] || 0) > 0 && !s.recruit.hidden?.includes(id))
        .sort((a, b) => roleScore(s.persons[b]) - roleScore(s.persons[a]));
      if (cand.length) { s = recruitmentAction(s, cand[0], 'invite'); actedToday = true; }
      return;
    }
    // 視察: 見立てが高い順に、4回（100）まで
    const todo = pool.filter(id => (s.recruit.obs[id] || 0) < 100 && !s.recruit.hidden?.includes(id))
      .sort((a, b) => ((s.recruit.obs[b] || 0) > 0) - ((s.recruit.obs[a] || 0) > 0) || roleScore(s.persons[b]) - roleScore(s.persons[a]));
    if (todo.length) { s = recruitmentAction(s, todo[0], 'scout'); actedToday = true; }
  } catch (e) { /* 使用済みなど */ }
}
// 夏・春の合宿は、できる日に予約（実際のプレイで普通にやる想定）
function campDay() {
  if (s.club.actions.day === s.clock.day && s.club.actions.slots.length) return;
  if (!campWindow(s.clock.day) || campReason(s)) return;
  try { s = coachAction(s, 'camp'); } catch (e) { }
}

// advanceDay（sim/advance.js）と同じ順序の処理を、複製なしで直接進める（測定を速くするため。--inplace 0 で本物の advanceDay）
function advanceInPlace(st) {
  const day0 = st.clock.day;
  st.clock.day++; st.club.actions = { day: st.clock.day, slots: [] };
  ensureCandidates(st); processTrainingDay(st, day0); financeMonth(st); equipmentMonth(st); recoverInjuries(st);
  resolveOtherMatches(st); processRetirement(st); processReports(st, day0); recordBirthdays(st); recordCampOpen(st);
  recordYearEvents(st); recordGrowthHistoryDaily(st); recordClubTalk(st); recordClubArcs(st);
  return st;
}
// ---- 1日進める＋成長の内訳
const roleDelta = (p0, p1, ks) => ks.reduce((a, k) => a + (p1.play.ab[k] - p0.play.ab[k]), 0) / ks.length;
function stepDay() {
  const before = s, day0 = before.clock.day, camp = isCampDay(before, day0);
  const pre = new Map(ownPlayers(before).filter(isActivePlayer).map(p => [p.id, { ab: p.play.ab.slice(), pts: before.club.training.progress[p.id]?.points.slice(), pos: p }]));
  const oldIds = new Set(before.inbox.map(e => e.id));
  let after, snap = null;
  if (inplace) { if (calendar(day0 + 1).weekday === 1) snap = cloneState(before); after = advanceInPlace(s); }
  else { const r = advanceDay(s); if (!r.advanced) throw new Error(r.reason); after = r.state; snap = before; }
  // 負担（variant cost）: 視察・勧誘をした日の練習の伸びを減らす（週末に締める日は対象外）
  const newNotices = after.inbox.filter(e => !oldIds.has(e.id));
  const growth = newNotices.find(e => e.kind === 'growth'), campN = newNotices.find(e => e.kind === 'camp');
  if (V.campOld && campN?.params.players?.length) { // 先頭（くじ順）から (人数-3) 人だけ残し、あとの人の加算を取り消す
    const keep = Math.max(0, campN.params.players.length - 3);
    for (const pid of campN.params.players.slice(keep)) { for (const [k, g] of campN.params.gains[pid]) after.persons[pid].play.ab[k] -= g; delete campN.params.gains[pid]; }
    campN.params.players = campN.params.players.slice(0, keep);
  }
  const closeDay = !!growth;
  if (V.costFactor !== 1 && actedToday && !closeDay) for (const [id, b] of pre) { const pr = after.club.training.progress[id]; if (pr && b.pts) for (let k = 0; k < NAB; k++) pr.points[k] = b.pts[k] + V.costFactor * (pr.points[k] - b.pts[k]); }
  // 難易度（variant diff）: 能力の伸びに倍率
  if (V.growthMul !== 1) for (const [id, b] of pre) { const p = after.persons[id]; if (p) for (let k = 0; k < NAB; k++) p.play.ab[k] = b.ab[k] + V.growthMul * (p.play.ab[k] - b.ab[k]); }
  // 週の飛躍を除いた世界（同じ入力で breakthrough だけ止める）
  let noBrk = null;
  if (growth?.params.breakthroughs?.length && (snap || !inplace)) {
    const c = cloneState(snap ?? before); c.clock.day++;
    for (const p of ownPlayers(c)) p.play.breakthroughDay ??= -999;
    try { processTrainingDay(c, day0); noBrk = c; } catch (e) { noBrk = null; }
  }
  const trig = new Map((growth?.params.breakthroughs || []).map(b => [b.id, b.trigger]));
  for (const [id, b] of pre) {
    const p1 = after.persons[id], m = meta.get(id); if (!p1 || !m || !isActivePlayer(p1)) continue;
    const ks = keysOf(b.pos), nk = ks.length;
    const total = ks.reduce((a, k) => a + (p1.play.ab[k] - b.ab[k]), 0) / nk;
    // 点の記録（通常の日だけ。週の最後の日は直前の日と同じとみなす）
    const pr = after.club.training.progress[id];
    if (pr && b.pts) {
      for (let k = 0; k < NAB; k++) {
        let add = closeDay ? (m.last[k] * (camp === m.lastCamp ? 1 : camp ? CAMP_GAIN : 1 / CAMP_GAIN)) : pr.points[k] - b.pts[k];
        if (add < 0) add = 0;
        if (!closeDay) m.last[k] = add;
        if (camp) { m.pts.train[k] += add / CAMP_GAIN; m.pts.camp[k] += add * (1 - 1 / CAMP_GAIN); } else m.pts.train[k] += add;
      }
      if (!closeDay) m.lastCamp = camp;
    }
    let campB = 0;
    if (campN?.params.gains?.[id]) campB = campN.params.gains[id].filter(([k]) => ks.includes(k)).reduce((a, [, g]) => a + g, 0) / nk;
    let brk = 0;
    if (trig.has(id) && noBrk) { const q = noBrk.persons[id]; if (q) brk = ks.reduce((a, k) => a + (p1.play.ab[k] - q.play.ab[k]), 0) / nk; }
    const t = trig.get(id), bk = t === 'match' ? 'brkMatch' : t === 'training' ? 'brkTrain' : t === 'challenge' ? 'brkChallenge' : 'brkSpont';
    m.cum.campBreak += campB; if (brk) m.cum[bk] += brk;
    const regular = total - campB - brk;
    if (closeDay) { // 通常の伸びを、点の割合で 練習／合宿の日の上乗せ／試合の出場 に分ける
      const sum = f => ks.reduce((a, k) => a + f[k], 0), tr = sum(m.pts.train), cp = sum(m.pts.camp), ma = sum(m.pts.match), tot = tr + cp + ma;
      if (tot > 0) { m.cum.train += regular * tr / tot; m.cum.campBoost += regular * cp / tot; m.cum.match += regular * ma / tot; } else m.cum.other += regular;
      m.pts = { train: Array(NAB).fill(0), camp: Array(NAB).fill(0), match: Array(NAB).fill(0) };
    } else m.cum.other += regular; // 週の途中の変化（合宿の直接加算以外は通常ない）
  }
  s = after; return after;
}

// ---- 年のループ
const yearsOut = [], sPlayers = [], monthly = [], matchLog = []; // monthly: 毎月1日の先発11の平均（月別の伸びの調査）
for (let y = 1; y <= years; y++) {
  const startDay = s.clock.day, own = { n: 0 };
  while (!seasonEnded(s)) {
    for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
    const m = dueMatch(s);
    if (m) { playOwn(m); own.n++; continue; }
    { const cc = calendar(s.clock.day); if (cc.date === 1 && ![1,2,3].includes(cc.month) || cc.date === 1 && cc.month <= 3) { const key = `${cc.year}-${cc.month}`; if (monthly.at(-1)?.key !== key) { const t = ownPlayers(s).filter(isActivePlayer).map(roleScore).sort((a, b) => b - a).slice(0, 11); monthly.push({ key, y, month: cc.month, top11: +(t.reduce((a, b) => a + b, 0) / 11).toFixed(2) }); } } }
    campDay(); recruitDay(); applyCap(); facilityDay();
    stepDay();
  }
  for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
  const year = calendar(s.clock.day).season;
  // 年度末（卒業前）の部員のランク、S の人
  const act = ownPlayers(s).filter(isActivePlayer), cnt = Object.fromEntries([...RANKS].map(r => [r, 0]));
  const top = act.map(p => ({ p, sc: roleScore(p) })).sort((a, b) => b.sc - a.sc);
  for (const p of act) cnt[rankOf(p)]++;
  // 学年別のランク人数（3年の引退者も含む現役の在籍者）と、入部時からの軌跡
  const gradeRank = { 1: {}, 2: {}, 3: {} };
  for (const g of [1, 2, 3]) for (const r of RANKS) gradeRank[g][r] = 0;
  for (const p of ownPlayers(s)) if (p.status === 'student' && gradeRank[p.grade]) { gradeRank[p.grade][rankOf(p)]++; const m = meta.get(p.id); if (m) (m.byGrade ??= {})[p.grade] = roleScore(p); }
  const starters = top.slice(0, 11), sCountXI = starters.filter(x => rankOf(x.p) === 'S').length;
  for (const { p, sc } of top.filter(x => rankOf(x.p) === 'S')) { const m = meta.get(p.id); sPlayers.push({ year: y, origin: m?.origin, grade: p.grade, score: +sc.toFixed(1), entry: +(m?.entry ?? 0).toFixed(1), cum: m ? Object.fromEntries(Object.entries(m.cum).map(([k, v]) => [k, +v.toFixed(2)])) : null }); }
  // 勧誘の候補・声かけ・入部の分布
  const rk = ids => { const o = Object.fromEntries([...RANKS].map(r => [r, 0])); for (const id of ids) o[rankOf(s.persons[id])]++; return o; };
  const poolR = rk(s.recruit.pool), invR = rk(Object.keys(s.recruit.offers));
  // 取り合い（variant rival）: 声かけた選手のうち、強豪校に取られる人を外す（年度更新の直前）
  if (V.rival) for (const id of Object.keys(s.recruit.offers)) { const r = rankOf(s.persons[id]), pl = (LOSS[r] || 0) * Math.max(0, 1 - std() / 200); if (pl && hash4(seed, hashStr(id), 777, y) / 4294967296 < pl) delete s.recruit.offers[id]; }
  // 年のまとめ（自校の成績）
  const results = [];
  for (const c of Object.values(s.comps)) if (c.teams?.includes(s.ownSchool)) results.push([c.code, c.kind, c.champion === s.ownSchool ? 'W' : (c.table ? (c.table.findIndex(r => r[0] === s.ownSchool) + 1) : null), c.rounds?.length ?? null]);
  const cupWinsByComp = {}, stageByComp = {};
  for (const c of Object.values(s.comps)) if (c.kind === 'cup' && c.teams?.includes(s.ownSchool)) { let w = 0; for (const id of c.rounds.flat()) { const f = s.matches[id]; if (f?.res && (f.home === s.ownSchool || f.away === s.ownSchool) && won(f)) w++; } cupWinsByComp[c.code] = [w, c.rounds.length, c.champion === s.ownSchool]; let k = -1; c.rounds.forEach((r, i) => { if (r.some(id => { const f = s.matches[id]; return f?.res && (f.home === s.ownSchool || f.away === s.ownSchool); })) k = i; }); stageByComp[c.code] = [k, c.rounds.length]; }
  const row = { year: y, std: +std().toFixed(1), squad: act.length, cnt, gradeRank, sCountXI, sCount: cnt.S, meanTop11: +(starters.reduce((a, x) => a + x.sc, 0) / 11).toFixed(1), poolR, invR, ownMatches: own.n, cupWins: cupWinsByComp, stage: stageByComp };
  if (y === 1) row.initDelta = +(act.filter(p => meta.get(p.id)?.origin === 'initial').reduce((a, p) => a + roleScore(p) - meta.get(p.id).entry, 0) / Math.max(1, act.filter(p => meta.get(p.id)?.origin === 'initial').length)).toFixed(2);
  { const ids = top.slice(0, 11).map(x => x.p.id); row.fam = +(ids.reduce((a, id) => a + famOf(s, id), 0) / ids.length).toFixed(2); }
  const wasYear = s.recruit.year;
  s = startNextSeason(s);
  const rec = s.archive.records[`recruit:${wasYear}`];
  row.joined = rec ? rk(rec.joined) : null; row.invitedN = rec?.invited.length ?? 0; row.joinedN = rec?.joined.length ?? 0;
  const joinedSet = new Set(rec?.joined || []);
  let injected = new Set();
  if (V.inject) {
    const intake = intakeOf(s, 'general'), roles = ['CB', 'CM', 'FW', 'RW'];
    const ids = addPlayers(s, NAME_MATERIALS, s.ownSchool, roles.map(() => 1), wasYear + 1, roles, 0, [0, 0, 0, 0], intake.shift);
    s.schools[s.ownSchool].roster.push(...ids); for (const id of ids) initializePlayerTraining(s, s.persons[id]); injected = new Set(ids);
  }
  const newcomers = ownPlayers(s).filter(p => p.grade === 1);
  const gen = Object.fromEntries([...RANKS].map(r => [r, 0]));
  for (const p of newcomers) { addMeta(p, injected.has(p.id) ? 'inject' : joinedSet.has(p.id) ? 'recruit' : 'general'); if (!joinedSet.has(p.id) && !injected.has(p.id)) gen[rankOf(p)]++; }
  row.general = gen;
  capped = new Set();
  yearsOut.push(row);
}
// 総括の台帳（年あたりの総合値の伸びの内訳。全部員の累積を人年で割る）
const led = zero(); let personYears = 0;
for (const m of meta.values()) { for (const k of ledgerKeys) led[k] += m.cum[k]; }
const traj = [...meta.values()].filter(m => m.origin !== 'initial' && m.byGrade).map(m => ({ origin: m.origin, entry: +m.entry.toFixed(1), rank: m.entryRank, g: [1, 2, 3].map(g => m.byGrade[g] === undefined ? null : +m.byGrade[g].toFixed(1)) }));
const outObj = { traj, level, mode, variant, seed, years, yearsOut, monthly, matchLog, sPlayers, ledger: Object.fromEntries(Object.entries(led).map(([k, v]) => [k, +v.toFixed(2)])), players: meta.size };
if (brief) {
  console.log(`B234 recruit=${mode} play=${play} seed=${seed}`);
  for (const r of yearsOut) console.log(JSON.stringify([r.year, r.std, r.meanTop11, r.fam, r.cupWins, r.stage, r.joinedN]));
} else if (out) await writeFile(out, JSON.stringify(outObj)); else console.log(JSON.stringify(outObj, null, 1).slice(0, 6000));

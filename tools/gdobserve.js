// ゲームデザイン観察: 「何もしない監督」と「賢い監督」の差、練習構成だけの差、格の推移を測る（観察のみ。ゲームのコードは変えない）。
// 使い方:
//   node tools/gdobserve.js trace [seed] [weak|mid|strong]             1回の3年を通して、年ごとの大会別の成績点と格を表示（格の調査用）
//   node tools/gdobserve.js grid [--seeds 1,2,3] [--reps 2] [--years 3] [--out /tmp/gd.json] [--only 条件名,…] [--schools weak,mid]
//        条件 × 学校 × 種 × 反復 を回して JSON に保存し、平均±標準誤差を表で出す（速い版。自校の試合は簡易モデル）
//   node tools/gdobserve.js show /tmp/gd.json                     保存した結果を表にする
// 条件: rec（おすすめ・バランスを全コマに）, clever2（既定の週＋全員『短所を鍛える』＋毎日の励まし）, clever3（同『長所を伸ばす』）, idle（何もしない）, clever（賢い）, run（走り込みだけ）, tech（技術だけ）, rest（休養多め）, weekdef（既定の週）
// 注意: 簡易モデルは「選手の能力の平均」だけで勝敗が決まる（起用・戦術・試合経験・試合中の怪我は効かない）。実エンジンでの確認は --engine（遅い。3年で約13分）。
import { newGame } from '../sim/state.js';
import { createSeason, dueMatch, resolveOtherMatches, processRetirement, simpleResult, seasonCompetitions, prepareOfficial, completeOfficial, powerOf } from '../sim/competitions.js';
import { KANAGAWA_REAL } from '../sim/seasonProfile.js';
import { advanceDay } from '../sim/advance.js';
import { seasonEnded, acknowledgeReport, pendingReports } from '../sim/seasonReview.js';
import { startNextSeason } from '../sim/seasonTransition.js';
import { seasonScore, standingOf } from '../sim/standing.js';
import { syncCoach } from '../sim/coach.js';
import { changeWeek } from '../sim/training.js';
import { setTeamFocus } from '../sim/trainingFocus.js';
import { coachAction } from '../sim/clubActivities.js';
import { ownPlayers, isActivePlayer } from '../sim/players.js';
import { calendar } from '../sim/clock.js';
import { setEquipPlan, equipSubOf, EQUIP_SLOTS } from '../sim/equipPlans.js';
import { writeFile, readFile } from 'node:fs/promises';

const START = { strong: { pref: 'kanagawa', schoolKind: 'private', level: 'strong' }, weak: { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }, mid: { pref: 'kanagawa', schoolKind: 'private', level: 'standard' } };
const mean = a => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
const se = a => a.length > 1 ? sd(a) / Math.sqrt(a.length) : 0;

const entry = (menu, intensity = 'normal') => ({ menu, intensity });
const WEEKS = {
  weekdef: null, // 既定のまま（月〜日: 基礎・パス・休・守備・戦術・紅白戦・休）
  run: ['running', 'running', 'rest', 'running', 'running', 'running', 'rest'].map(m => entry(m)),
  tech: ['basic', 'pass', 'rest', 'basic', 'pass', 'basic', 'rest'].map(m => entry(m)),
  rest: ['basic', 'rest', 'rest', 'pass', 'rest', 'defense', 'rest'].map(m => entry(m)),
};
const abMean = s => mean(ownPlayers(s).filter(isActivePlayer).map(p => mean(p.play.ab)));
const abTop = s => { const v = ownPlayers(s).filter(isActivePlayer).map(p => mean(p.play.ab)).sort((a, b) => b - a).slice(0, 11); return mean(v); };

function setWeek(state, cond) {
  if (cond === 'rec') { const e = { menu: 'manager', intensity: 'normal', theme: 'balanced' }; return changeWeek(state, Array.from({ length: 7 }, () => ({ ...e, pm: e }))); } // おすすめ（バランス）を14コマ全部に
  if (cond === 'clever2') return setTeamFocus(state, 'weakness'); // 既定の週 + 全員「短所を鍛える」
  if (cond === 'clever3') return setTeamFocus(state, 'strength'); // 既定の週 + 全員「長所を伸ばす」
  if (cond === 'clever') {
    const e = (theme) => ({ menu: 'manager', intensity: 'normal', theme });
    return changeWeek(state, [e('balanced'), e('technique'), e('recovery'), e('defense'), e('attack'), e('balanced'), e('recovery')]);
  }
  return WEEKS[cond] ? changeWeek(state, WEEKS[cond]) : state;
}
// 賢い監督の1日の行動: 士気のいちばん低い選手に励ます（無理なら奮起・個別指導）
function cleverAction(state) {
  const day = state.clock.day;
  if (state.club.actions.day === day && state.club.actions.slots.length) return state;
  const ps = ownPlayers(state).filter(isActivePlayer).sort((a, b) => (a.play.cond.morale ?? 50) - (b.play.cond.morale ?? 50));
  for (const p of ps.slice(0, 6)) {
    for (const [kind, key] of [['meeting'], ['instruction', weakestAb(p)]]) {
      try { return coachAction(state, kind, p.id, key); } catch (e) { /* 使えない */ }
    }
  }
  return state;
}
const weakestAb = p => { let k = 0; p.play.ab.forEach((v, i) => { if (i < 27 && v < p.play.ab[k]) k = i; }); return k; };

// 用具の方針（条件名の後ろに +none / +weak / +core / +allmid / +max。例: weekdef+core）
//   none=全部なし / weak=靴と器具を弱 / core=靴と器具（技術）を中 / allmid=全部中 / max=全部強
const EQUIP_MODES = { weak: { shoes: 1, gear: 1 }, core: { shoes: 2, gear: 2 }, allmid: Object.fromEntries(EQUIP_SLOTS.map(k => [k, 2])), max: Object.fromEntries(EQUIP_SLOTS.map(k => [k, 3])) };
function equipPolicy(s, mode) {
  for (const [slot, level] of Object.entries(EQUIP_MODES[mode] ?? {})) if (equipSubOf(s).next[slot] !== level) s = setEquipPlan(s, slot, level);
  return s;
}
export function runOne({ seed, school = 'weak', cond = 'idle', years = 3, engine = false, trace = false }) {
  const [baseCond, eqMode] = cond.split('+');
  let s = createSeason(newGame(seed, START[school]), KANAGAWA_REAL);
  s = syncCoach(s);
  s = setWeek(s, baseCond);
  const out = { seed, school, cond, years: [], std0: standingOf(s), ab0: abMean(s) };
  let injuries = 0;
  const seen = new Set();
  let paidMonths = 0, stopMonths = 0, month = '';
  for (let y = 0; y < years; y++) {
    const startAb = abMean(s), startMap = Object.fromEntries(ownPlayers(s).filter(isActivePlayer).map(p => [p.id, mean(p.play.ab)]));
    while (!seasonEnded(s)) {
      for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
      const m = dueMatch(s);
      if (m) {
        if (engine) throw new Error('--engine は未実装（別途 sim/test の通し実行を参照）');
        m.res = simpleResult(s, m);
        resolveOtherMatches(s); processRetirement(s);
      } else {
        if (baseCond === 'clever' || baseCond === 'clever2' || baseCond === 'clever3') s = cleverAction(s);
        if (eqMode) s = equipPolicy(s, eqMode);
        const r = advanceDay(s); if (!r.advanced) throw new Error('進めません: ' + JSON.stringify(r).slice(0, 120));
        s = r.state;
        const c = calendar(s.clock.day), key = c.year + '-' + c.month;
        if (key !== month) { month = key; if (s.club.equipSub) s.club.equipSub.stopped ? stopMonths++ : paidMonths++; }
      }
      for (const p of ownPlayers(s)) { const u = p.play.cond.injury?.until; if (u && !seen.has(p.id + ':' + u)) { seen.add(p.id + ':' + u); injuries++; } }
    }
    for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
    const year = calendar(s.clock.day - 1).season, own = s.ownSchool;
    const kept = ownPlayers(s).filter(p => isActivePlayer(p) && p.id in startMap).map(p => [mean(p.play.ab) - startMap[p.id], p]);
    const keptTop = kept.sort((a, b) => b[1].play.ab.reduce((x, y) => x + y, 0) - a[1].play.ab.reduce((x, y) => x + y, 0)).slice(0, 11);
    const comps = seasonCompetitions(s, year).filter(c => c.teams.includes(own));
    const lg = comps.find(c => c.kind === 'league');
    const rank = lg ? lg.table.findIndex(r => r[0] === own) + 1 : null;
    const row = lg?.table.find(r => r[0] === own);
    const rec = { year, tier: lg?.tier, n: lg?.table.length, rank, row: row ? row.slice(1) : null, score: seasonScore(s, year), std: standingOf(s),
      parts: comps.map(c => [c.code, c.kind === 'league' ? rank : (c.champion === own ? 'V' : cupWon(s, c, own)), c.teams.length]),
      abEnd: abMean(s), topEnd: abTop(s), grow: mean(kept.map(k => k[0])), growTop: mean(keptTop.map(k => k[0])), budget: s.club.finance?.budget, savings: s.club.finance?.savings };
    s = startNextSeason(s);
    rec.stdAfter = standingOf(s); rec.members = ownPlayers(s).filter(isActivePlayer).length; rec.injuriesCum = injuries;
    rec.tierNext = s.schools[own].tier;
    rec.paidMonths = paidMonths; rec.stopMonths = stopMonths;
    out.years.push(rec);
    if (trace) console.log(JSON.stringify(rec));
  }
  return out;
}

const cupWon = (s, c, own) => Object.values(s.matches).filter(m => m.comp === c.id && m.res && (m.home === own || m.away === own) && (m.home === own ? m.res.h > m.res.a || (m.res.h === m.res.a && m.res.pk && m.res.pk[0] > m.res.pk[1]) : m.res.a > m.res.h || (m.res.h === m.res.a && m.res.pk && m.res.pk[1] > m.res.pk[0]))).length;
// 短い期間（日数）だけ進めて、残った選手の能力の伸び（平均）を返す。試験用（sim/test/balance.js）
export function growthRun({ seed, school = 'mid', cond = 'idle', days = 100 }) {
  let s = syncCoach(createSeason(newGame(seed, START[school]), KANAGAWA_REAL));
  s = setWeek(s, cond);
  const start = Object.fromEntries(ownPlayers(s).filter(isActivePlayer).map(p => [p.id, mean(p.play.ab)]));
  const seen = new Set();
  while (s.clock.day < days) {
    for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
    const m = dueMatch(s);
    if (m) { m.res = simpleResult(s, m); resolveOtherMatches(s); processRetirement(s); continue; }
    if (cond === 'clever2' || cond === 'clever3' || cond === 'clever') s = cleverAction(s);
    s = advanceDay(s).state;
    for (const p of ownPlayers(s)) { const u = p.play.cond.injury?.until; if (u) seen.add(p.id + ':' + u); }
  }
  return { grow: mean(Object.keys(start).map(id => mean(s.persons[id].play.ab) - start[id])), inj: seen.size };
}
function table(results) {
  const key = r => r.school + '/' + r.cond;
  const groups = {};
  for (const r of results) (groups[key(r)] ??= []).push(r);
  const lines = [];
  const years = results[0].years.length;
  const metrics = [['最終年の順位', r => r.years[years - 1].rank], ['3年の平均順位', r => mean(r.years.map(y => y.rank))],
    ['3年の勝点', r => r.years.reduce((n, y) => n + (y.row ? y.row[y.row.length - 1] : 0), 0)],
    ['残留者の能力伸び(3年合計)', r => r.years.reduce((n, y) => n + y.grow, 0)], ['残留した上位11の伸び(3年合計)', r => r.years.reduce((n, y) => n + y.growTop, 0)],
    ['3年目の上位11の能力平均', r => r.years[years - 1].topEnd], ['3年平均の得失点差(1試合)', r => mean(r.years.map(y => y.row ? (y.row[4] - y.row[5]) / y.row[0] : NaN))],
    ['年度末の予算(3年平均・万円)', r => mean(r.years.map(y => y.budget))], ['怪我の累計', r => r.years[years - 1].injuriesCum], ['格(最後)', r => r.years[years - 1].stdAfter], ['部員数(最後)', r => r.years[years - 1].members]];
  for (const [name, f] of metrics) {
    lines.push(`\n## ${name}`);
    for (const g of Object.keys(groups).sort()) { const v = groups[g].map(f).filter(Number.isFinite); lines.push(`${g.padEnd(14)} n=${String(v.length).padStart(2)}  平均 ${mean(v).toFixed(2)} ± ${se(v).toFixed(2)}`); }
  }
  return lines.join('\n');
}

const [cmd, ...rest] = process.argv.slice(2);
const arg = (n, d) => { const i = rest.indexOf('--' + n); return i >= 0 ? rest[i + 1] : d; };
if (import.meta.url === `file://${process.argv[1]}`) {
  if (cmd === 'trace') {
    const seed = +(rest[0] || 1), school = rest[1] || 'weak';
    runOne({ seed, school, cond: arg('cond', 'idle'), trace: true });
  } else if (cmd === 'grid') {
    const seeds = arg('seeds', '1,2,3').split(',').map(Number), reps = +arg('reps', 2), years = +arg('years', 3);
    const conds = arg('only', 'idle,clever,run,tech,rest,weekdef').split(','), schools = arg('schools', 'weak,mid').split(',');
    const results = [];
    for (const school of schools) for (const cond of conds) for (const sd0 of seeds) for (let r = 0; r < reps; r++) {
      const seed = sd0 * 100 + r; // 反復は別の種（試合の乱数・入部者が変わる）
      results.push(runOne({ seed, school, cond, years }));
      process.stderr.write('.');
    }
    process.stderr.write('\n');
    await writeFile(arg('out', '/tmp/gd.json'), JSON.stringify(results));
    console.log(table(results));
  } else if (cmd === 'show') {
    console.log(table(JSON.parse(await readFile(rest[0], 'utf8'))));
  } else console.log('使い方は冒頭のコメントを参照');
}

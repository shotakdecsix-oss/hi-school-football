import {chooseSeasonFocus,canChooseSeasonFocus} from '../trainingSeason.js';
let measuredMatches=[];
// 成長の速さと能力の形の測定（B209・B143）。ゲームのコードは変えず、sim/ を読むだけ。
// 使い方: node tools/growthShape.mjs shape  [--seeds 60] [--from 1]                    生成時の能力分布・ポジション別の形（高校の開始時・一般入部・サクセス）
//         node tools/growthShape.mjs grow   [--seeds 8] [--from 1] [--level weak] [--years 1] [--out f.json]   1週・1か月・1年の伸び、急伸の原因
//         node tools/growthShape.mjs show f.json …                                     grow の結果を表にする
// grow の進め方: 既定の週＋夏・春の合宿。視察・勧誘・励ましはしない。自校の試合は簡易結果＋先発の出場経験（growthbalance.mjs と同じ再現）。
import { writeFileSync, readFileSync } from 'node:fs';
import { newGame } from '../../sim/state.js';
import { createSeason, dueMatch, resolveOtherMatches, processRetirement, simpleResult, eligibleFor, prepareOfficial, seasonCompetitions, powerOf } from '../../sim/competitions.js';
import { KANAGAWA_REAL } from '../../sim/seasonProfile.js';
import { advanceDay } from '../../sim/advance.js';
import { processReports, seasonEnded, acknowledgeReport, pendingReports } from '../../sim/seasonReview.js';
import { startNextSeason } from '../../sim/seasonTransition.js';
import { financeMonth } from '../../sim/finance.js';
import { equipmentMonth } from '../../sim/equipment.js';
import { recoverInjuries } from '../../sim/injuries.js';
import { ensureCandidates } from '../../sim/recruiting.js';
import { syncCoach } from '../../sim/coach.js';
import { baseSetup, prepareFriendly } from '../../sim/friendly.js';
import { recordTrainingMatch, processTrainingDay } from '../../sim/training.js';
import { campReason, campWindow, coachAction } from '../../sim/clubActivities.js';
import { addPlayers, ownPlayers, isActivePlayer, primaryPosition, roleScore, roleAbilityKeys, roleAbilityAverage, POSITIONS } from '../../sim/players.js';
import { NAME_MATERIALS } from '../../sim/materials.js';
import { intakeOf } from '../../sim/standing.js';
import { highSchoolRank } from '../../sim/playerPresentation.js';
import { weekSteps } from '../../sim/trainingFeel.js';
import { createRookie, createClubPlayer, HERO_POSITIONS } from '../../sim/success/player.js';
import { AB } from '../../engine/abil.js';

const args = process.argv.slice(3), arg = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const KEYS = Object.keys(AB), RANKS = 'GFEDCBAS', LEVELS = ['weak', 'standard', 'strong'], NAMES = { weak: '弱小', standard: '標準', strong: '強豪' };
const start = (level) => ({ pref: 'kanagawa', schoolKind: 'public', level });
const mean = (a) => a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const pct = (a, f) => (100 * a.filter(f).length / (a.length || 1)).toFixed(1);
const f1 = (v) => Number.isFinite(v) ? v.toFixed(1) : '-';
// その選手が使う能力（外野手は GK 専用5つを除く27。GK は GK 専用5＋足元・判断・身体）
const GK_USED = ['GKR', 'GKC', 'GK1', 'GKH', 'GKD', 'PAS', 'LNG', 'TRP', 'DEC', 'VIS', 'POS', 'ANT', 'CMP', 'CON', 'LDR', 'SPD', 'ACC', 'AGI', 'STM', 'STR', 'JMP', 'BAL'];
const used = (pos) => pos === 'GK' ? GK_USED : KEYS.slice(0, AB.GKR);

function shapeRow(label, players, ab = (p) => p.play.ab, pos = primaryPosition) {
  const all = players.flatMap((p) => used(pos(p)).map((k) => ab(p)[AB[k]])), roles = players.flatMap((p) => roleAbilityKeys(pos(p)).map((k) => ab(p)[AB[k]]));
  const score = players.map((p) => roleAbilityAverage(ab(p), pos(p)));
  const gap = players.map((p, i) => score[i] - mean(used(pos(p)).filter((k) => !roleAbilityKeys(pos(p)).includes(k)).map((k) => ab(p)[AB[k]])));
  // 主要能力のうち、本人の能力の下から3分の1に入るものがある選手（ポジションと形が合わない目安）
  const odd = players.filter((p) => { const v = used(pos(p)).map((k) => ab(p)[AB[k]]), cut = q(v, 1 / 3); return roleAbilityKeys(pos(p)).filter((k) => ab(p)[AB[k]] < cut).length >= 2; }).length;
  return `| ${label} | ${players.length} | ${f1(mean(all))} | ${q(all, .1)}／${q(all, .5)}／${q(all, .9)} | ${pct(all, (v) => v <= 10)} | ${pct(all, (v) => v < 20)} | ${pct(roles, (v) => v <= 10)} | ${pct(roles, (v) => v < 20)} | ${f1(mean(score))}±${f1(sd(score))} | ${f1(mean(gap))} | ${pct(gap, (v) => v < 0)} | ${(100 * odd / players.length).toFixed(1)} |`;
}
const HEAD = '| 集団 | 人数 | 全能力の平均 | 下10%／中央／上10% | 全能力が10ちょうど% | 20未満% | 主要能力が10% | 主要能力20未満% | 総合（主要の平均）±SD | 主要−その他 | 主要がその他以下の人% | 主要2つ以上が自分の下位1/3の人% |\n|---|---|---|---|---|---|---|---|---|---|---|---|';

function shape() {
  const n = +arg('seeds', 60), from = +arg('from', 1), groups = {}, byPos = {};
  for (const level of LEVELS) for (let s = from; s < from + n; s++) {
    const st = newGame(s, start(level));
    for (const p of ownPlayers(st)) (groups[`${NAMES[level]} 開始時${p.grade}年`] ??= []).push(p), (byPos[level] ??= {})[primaryPosition(p)] ??= [], byPos[level][primaryPosition(p)].push(p);
    const it = intakeOf(st, 'general'), ids = addPlayers(st, NAME_MATERIALS, st.ownSchool, Array(12).fill(1), 2027, null, 0, it.thr, it.shift);
    for (const id of ids) (groups[`${NAMES[level]} 新入生`] ??= []).push(st.persons[id]);
  }
  for (let s = from; s < from + n * 4; s++) for (const position of HERO_POSITIONS) (groups['サクセス 主人公'] ??= []).push(createRookie(s, { position }));
  for (let s = from; s < from + n; s++) for (const role of POSITIONS) (groups['サクセス クラブの選手（J3級 目安85）'] ??= []).push(createClubPlayer(s, { key: 'x', id: role, role, target: 85, age: 22, no: 9, usedNames: new Set() }));
  console.log(`## 生成時の形（種 ${from}〜${from + n - 1}。内部値。表示は÷10）\n${HEAD}`);
  for (const [k, v] of Object.entries(groups)) console.log(shapeRow(k, v));
  for (const level of LEVELS) {
    console.log(`\n### ポジション別: ${NAMES[level]}（開始時の全学年）\n| 位置 | 人数 | 主要能力の平均（各能力） | 主要−その他 | 高い順の能力（平均の上位5） |\n|---|---|---|---|---|`);
    for (const pos of POSITIONS) {
      const ps = byPos[level][pos], avg = Object.fromEntries(used(pos).map((k) => [k, mean(ps.map((p) => p.play.ab[AB[k]]))]));
      const role = roleAbilityKeys(pos), other = used(pos).filter((k) => !role.includes(k));
      console.log(`| ${pos} | ${ps.length} | ${role.map((k) => `${k} ${f1(avg[k])}`).join('・')} | ${f1(mean(role.map((k) => avg[k])) - mean(other.map((k) => avg[k])))} | ${Object.entries(avg).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${f1(v)}`).join('・')} |`);
    }
  }
}

// ---- 成長
function playOwn(s, fixture) {
  const result = simpleResult(s, fixture);
  if (s.comps[fixture.comp]?.code !== 'friendly') { const own = fixture.home === s.ownSchool ? result.h : result.a, opp = fixture.home === s.ownSchool ? result.a : result.h; measuredMatches.push(own > opp ? 1 : own === opp ? .5 : 0); }
  const friendly = s.comps[fixture.comp]?.code === 'friendly';
  const setup = baseSetup(s, friendly ? undefined : eligibleFor(s, fixture)), session = friendly ? prepareFriendly(s, setup) : prepareOfficial(s, setup, fixture.id);
  fixture.res = result; recordTrainingMatch(s, { input: session.input, events: [] }, fixture.id);
  resolveOtherMatches(s); processRetirement(s);
}
function step(s) { // advanceDay と同じ順。成長に関係しない記録（会話・誕生日など）は省く
  const day0 = s.clock.day; s.clock.day++; s.club.actions = { day: s.clock.day, slots: [] };
  ensureCandidates(s); processTrainingDay(s, day0); financeMonth(s); equipmentMonth(s); recoverInjuries(s); resolveOtherMatches(s); processRetirement(s); processReports(s, day0);
  return s;
}
export function growRun(seed, level, years = 1) {
  let s = syncCoach(createSeason(newGame(seed, start(level)), KANAGAWA_REAL));
  measuredMatches = []; const weeks = [], months = [], yearRows = [], error = [];
  const snap = () => new Map(ownPlayers(s).filter(isActivePlayer).map((p) => [p.id, { sc: roleScore(p), ab: p.play.ab.slice(), grade: p.grade }]));
  let campCarry = {};
  for (let y = 1; y <= years; y++) {
    const y0 = snap(); let m0 = y0, last = s.clock.day, w0 = y0;
    while (!seasonEnded(s)) {
      for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
      for (const e of s.inbox) if (e.need) e.done = true;
      if (process.env.SEASON_TRIAL && canChooseSeasonFocus(s)) s=chooseSeasonFocus(s,'running');
      const m = dueMatch(s);
      if (m) { try { playOwn(s, m); } catch (e) { error.push(e.message); m.res ??= simpleResult(s, m); resolveOtherMatches(s); processRetirement(s); } continue; }
      if (campWindow(s.clock.day) && !campReason(s)) try { s = coachAction(s, 'camp'); } catch { /* できない日 */ }
      const seen = new Set(s.inbox.map((e) => e.id)); step(s);
      for (const e of s.inbox) if (!seen.has(e.id)) {
        if (e.kind === 'camp') for (const [id, g] of Object.entries(e.params.gains)) campCarry[id] = g.reduce((a, [, v]) => a + v, 0) / roleAbilityKeys(primaryPosition(s.persons[id])).length;
        if (e.kind !== 'growth') continue;
        const now = snap(), brk = new Map((e.params.breakthroughs ?? []).map((b) => [b.id, b.trigger])), rate = new Map((e.params.ratings ?? []).map((r) => [r.id, r]));
        const up = weekSteps(e.params.changes, e.params.ratings).length, rows = [];
        for (const [id, a] of now) { const b = w0.get(id); if (!b) continue;
          const r = rate.get(id), top = Math.max(...a.ab.map((v, k) => v - b.ab[k]));
          rows.push([+b.sc.toFixed(1), +(a.sc - b.sc).toFixed(2), top, brk.has(id) ? brk.get(id) : campCarry[id] ? 'camp' : '', r ? RANKS.indexOf(r.to[1]) - RANKS.indexOf(r.from[1]) : 0, r && r.from[0] !== null ? r.to[0] - r.from[0] : 0, a.grade]); }
        weeks.push({ y, up, n: rows.length, rows }); w0 = now; campCarry = {};
      }
      if (s.clock.day - last >= 28) { const now = snap(); for (const [id, a] of now) if (m0.has(id)) months.push([+m0.get(id).sc.toFixed(1), +(a.sc - m0.get(id).sc).toFixed(2)]); m0 = now; last = s.clock.day; }
    }
    for (const p of ownPlayers(s)) if (y0.has(p.id)) { const b = y0.get(p.id), keys = used(primaryPosition(p));
      yearRows.push([+b.sc.toFixed(1), +(roleScore(p) - b.sc).toFixed(2), RANKS.indexOf(highSchoolRank(roleScore(p))) - RANKS.indexOf(highSchoolRank(b.sc)), p.grade, +mean(keys.map((k) => p.play.ab[AB[k]] - b.ab[AB[k]])).toFixed(2), y, keys.map((k) => [b.ab[AB[k]], p.play.ab[AB[k]] - b.ab[AB[k]]])]); }
    const all = ownPlayers(s), lg = seasonCompetitions(s).find((c) => c.kind === 'league' && c.teams.includes(s.ownSchool));
    (s.shapeEnd ??= []).push({ y, power: powerOf(s, s.ownSchool), score: all.map((p) => [p.grade, +roleScore(p).toFixed(1)]), rank: lg ? lg.table.findIndex((r) => r[0] === s.ownSchool) + 1 : null });
    const end = s.shapeEnd; delete s.shapeEnd;
    for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
    for (const e of s.inbox) if (e.need) e.done = true;
    if (y < years) { s = startNextSeason(s); for (const e of s.inbox) if (e.need) e.done = true; }
    s.shapeEnd = end; w0 = snap();
  }
  return { seed, level, weeks, months, years: yearRows, end: s.shapeEnd, error, measuredMatches };
}
const BANDS = [[0, 20], [20, 32], [32, 44], [44, 56], [56, 68], [68, 80], [80, 200]], inBand = ([lo, hi]) => (v) => v >= lo && v < hi;
function show(runs) {
  for (const level of LEVELS) {
    const rs = runs.filter((r) => r.level === level); if (!rs.length) continue;
    const wk = rs.flatMap((r) => r.weeks), rows = wk.flatMap((w) => w.rows), mo = rs.flatMap((r) => r.months), yr = rs.flatMap((r) => r.years), errs = rs.flatMap((r) => r.error);
    console.log(`\n## ${NAMES[level]}（${rs.length}種・${wk.length}週）${errs.length ? ` ※試合の再現の失敗 ${errs.length}（${errs[0]}）` : ''}`);
    console.log(`- 総合の伸び: 1週 平均${mean(rows.map((r) => r[1])).toFixed(2)}・上1% ${q(rows.map((r) => r[1]), .99).toFixed(1)}・最大 ${Math.max(...rows.map((r) => r[1])).toFixed(1)}／4週 平均${f1(mean(mo.map((r) => r[1])))}・上5% ${f1(q(mo.map((r) => r[1]), .95))}／1年 平均${f1(mean(yr.map((r) => r[1])))}・上5% ${f1(q(yr.map((r) => r[1]), .95))}`);
    console.log(`- 週報の「能力アップ」人数: 平均 ${f1(mean(wk.map((w) => w.up)))}（中央 ${q(wk.map((w) => w.up), .5)}・上10% ${q(wk.map((w) => w.up), .9)}）／在籍 ${f1(mean(wk.map((w) => w.n)))}人`);
    const per = 1 / rs.length / (Math.max(...rs.flatMap((r) => r.weeks.map((w) => w.y))));
    console.log(`- 1年1校あたり: 1週でランク1段以上 ${f1(rows.filter((r) => r[4] >= 1).length * per)}人・2段以上 ${(rows.filter((r) => r[4] >= 2).length * per).toFixed(2)}人・★2つ以上 ${(rows.filter((r) => r[5] >= 2).length * per).toFixed(2)}人・★が1つ上がる ${f1(rows.filter((r) => r[5] === 1).length * per)}人／下がる ${f1(rows.filter((r) => r[5] < 0).length * per)}人`);
    const big = rows.filter((r) => r[1] >= 8), cause = {}; for (const r of big) cause[r[3] || '通常の練習・試合'] = (cause[r[3] || '通常の練習・試合'] ?? 0) + 1;
    console.log(`- 1週で総合+8（表示0.8）以上: 1年1校 ${(big.length * per).toFixed(2)}人。原因 ${JSON.stringify(cause)}`);
    const by = (k) => rows.filter((r) => r[3] === k), src = ['', 'camp', 'match', 'training', 'challenge', 'spontaneous'];
    console.log(`- 週の伸びの合計に占める割合と1回の大きさ: ${src.map((k) => { const v = by(k); return v.length ? `${k || '通常'} ${(100 * v.reduce((a, r) => a + r[1], 0) / rows.reduce((a, r) => a + r[1], 0)).toFixed(0)}%（1回 +${mean(v.map((r) => r[1])).toFixed(1)}）` : ''; }).filter(Boolean).join('・')}`);
    console.log('\n| 総合の帯（期首） | 1週の平均 | 4週の平均 | 1年の平均 | 1年のランク上昇（段） | 1年の人数 |\n|---|---|---|---|---|---|');
    for (const b of BANDS) { const ok = inBand(b), a = rows.filter((r) => ok(r[0])), m = mo.filter((r) => ok(r[0])), y = yr.filter((r) => ok(r[0])); if (a.length) console.log(`| ${b[0] / 10}〜${b[1] / 10} | ${mean(a.map((r) => r[1])).toFixed(2)} | ${f1(mean(m.map((r) => r[1])))} | ${f1(mean(y.map((r) => r[1])))} | ${y.length ? mean(y.map((r) => r[2])).toFixed(2) : '-'} | ${y.length} |`); }
    const cells = yr.flatMap((r) => r[6]);
    console.log(`\n能力1つずつの1年の伸び（期首の値の帯）: ${BANDS.map((b) => { const v = cells.filter((c) => inBand(b)(c[0])); return v.length ? `${b[0] / 10}〜: +${f1(mean(v.map((c) => c[1])))}` : ''; }).filter(Boolean).join('／')}`);
    const ends = rs.flatMap((r) => r.end), ys = [...new Set(ends.map((e) => e.y))];
    for (const y of ys) { const e = ends.filter((x) => x.y === y), sc = e.flatMap((x) => x.score);
      const cnt = [...RANKS].reverse().map((r) => `${r} ${(sc.filter((x) => highSchoolRank(x[1]) === r).length / e.length).toFixed(1)}`).join('・');
      console.log(`${y}年目の年度末: 1校の人数 ${cnt}／先発級11人の平均 ${f1(mean(e.map((x) => mean(x.score.map((v) => v[1]).sort((a, b) => b - a).slice(0, 11)))))}／県リーグの順位 平均 ${f1(mean(e.map((x) => x.rank)))}`); }
  }
}
const cmd = process.argv[2];
if (import.meta.url === `file://${process.argv[1]}`) {
  if (cmd === 'shape') shape();
  else if (cmd === 'grow') {
    const from = +arg('from', 1), n = +arg('seeds', 8), years = +arg('years', 1), levels = arg('level', LEVELS.join(',')).split(','), runs = [];
    for (const level of levels) for (let s = from; s < from + n; s++) runs.push(growRun(s, level, years));
    if (arg('out')) writeFileSync(arg('out'), JSON.stringify(runs)); else show(runs);
  } else if (cmd === 'show') show(args.filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(f, 'utf8'))));
  else console.log('使い方は冒頭のコメントを参照');
}

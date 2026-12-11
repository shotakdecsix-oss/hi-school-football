// T の能力の境目（E1）を決めるための観察: ゲームを既定の遊び方で進め、節目の日のスタメン11人の「能力の水準」（engine の lineupLevel。
// 試合の入力と同じ能力＝調子・疲労・適性込み）と連携の平均を出す（sim/extremeOutlook.js の lineupOutlook をそのまま使う。観察のみ）。
//   node tools/xtlevel.js [--seeds 1,2,3,4] [--schools weak,mid,strong] [--cond weekdef] [--years 3] [--out /tmp/xtlevel.json]
//   node tools/xtlevel.js show /tmp/xtlevel.json
// 条件は tools/gdobserve.js と同じ（weekdef=既定の週・rec=おすすめ）。自校の試合は簡易モデル（gdobserve と同じ）。種は調整 1〜99999。
import { writeFile, readFile } from 'node:fs/promises';
import { newGame } from '../sim/state.js';
import { createSeason, dueMatch, resolveOtherMatches, processRetirement, simpleResult } from '../sim/competitions.js';
import { KANAGAWA_REAL } from '../sim/seasonProfile.js';
import { advanceDay } from '../sim/advance.js';
import { seasonEnded, acknowledgeReport, pendingReports } from '../sim/seasonReview.js';
import { startNextSeason } from '../sim/seasonTransition.js';
import { syncCoach } from '../sim/coach.js';
import { changeWeek } from '../sim/training.js';
import { calendar } from '../sim/clock.js';
import { baseSetup } from '../sim/friendly.js';
import { lineupOutlook } from '../sim/extremeOutlook.js';
import { extremeUnlock } from '../sim/matchSession.js';

const START = { strong: { pref: 'kanagawa', schoolKind: 'private', level: 'strong' }, weak: { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }, mid: { pref: 'kanagawa', schoolKind: 'private', level: 'standard' } };
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, se = (v) => v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean(v)) ** 2, 0) / (v.length - 1) / v.length) : 0;
// 節目: 各年の 4月・7月・10月・1月 の1日
const isMark = (c) => c.date === 1 && [4, 7, 10, 1].includes(c.month);

function runOne({ seed, school, cond, years }) {
  let s = syncCoach(createSeason(newGame(seed, START[school]), KANAGAWA_REAL));
  if (cond === 'rec') { const e = { menu: 'manager', intensity: 'normal', theme: 'balanced' }; s = changeWeek(s, Array.from({ length: 7 }, () => ({ ...e, pm: e }))); }
  const pts = [];
  const look = (tag) => { const o = lineupOutlook(s, baseSetup(s), s.clock.day); if (o.full) pts.push({ tag, day: s.clock.day, abil: o.abil, link: o.link, fam: o.fam, tier: o.tier }); };
  for (let y = 0; y < years; y++) {
    while (!seasonEnded(s)) {
      for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
      const m = dueMatch(s);
      if (m) { m.res = simpleResult(s, m); resolveOtherMatches(s); processRetirement(s); continue; }
      const r = advanceDay(s); if (!r.advanced) throw new Error('進めません: ' + JSON.stringify(r).slice(0, 120));
      s = r.state;
      const c = calendar(s.clock.day);
      if (isMark(c)) look(`${y + 1}年${c.month}月`);
      if (extremeUnlock(s.clock.day)[0] && !extremeUnlock(s.clock.day - 1)[0]) look('解禁日（2年目10/1）');
    }
    for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
    s = startNextSeason(s);
  }
  return { seed, school, cond, pts };
}
function show(rs) {
  const g = {};
  for (const r of rs) for (const p of r.pts) (g[`${r.school}|${p.tag}`] ??= []).push(p);
  const order = ['weak', 'mid', 'strong'], lines = ['学校 節目 n | 能力の水準 平均±SE（最小〜最大） | 連携 平均 | 習熟 平均 | T の段階 0/1/2/3 の数（解禁前は まだ）'];
  for (const k of Object.keys(g).sort((a, b) => order.indexOf(a.split('|')[0]) - order.indexOf(b.split('|')[0]) || g[a][0].day - g[b][0].day)) {
    const v = g[k], a = v.map((p) => p.abil);
    lines.push(`${k.replace('|', ' ')} ${v.length} | ${mean(a).toFixed(2)}±${se(a).toFixed(2)}（${Math.min(...a).toFixed(2)}〜${Math.max(...a).toFixed(2)}） | ${(mean(v.map((p) => p.link)) * 100).toFixed(0)}% | ${(mean(v.map((p) => p.fam)) * 100).toFixed(0)}% | ${v[0].tier === 'locked' ? 'まだ' : [0, 1, 2, 3].map((t) => v.filter((p) => p.tier === t).length).join('/')}`);
  }
  return lines.join('\n');
}
const [cmd, ...rest] = process.argv.slice(2);
const arg = (n, d) => { const a = [cmd, ...rest], i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : d; };
if (cmd === 'show') console.log(show(JSON.parse(await readFile(rest[0], 'utf8'))));
else {
  const seeds = arg('seeds', '1,2,3,4').split(',').map(Number), schools = arg('schools', 'weak,mid,strong').split(','), cond = arg('cond', 'weekdef'), years = +arg('years', 3);
  const rs = [];
  for (const school of schools) for (const seed of seeds) { rs.push(runOne({ seed, school, cond, years })); process.stderr.write('.'); }
  process.stderr.write('\n');
  await writeFile(arg('out', '/tmp/xtlevel.json'), JSON.stringify(rs));
  console.log(show(rs));
}

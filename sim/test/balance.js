// バランス調整（2026-11-29 SHO決定）: 格の式（C案）・練習の伸びの順序と大きさ・おすすめの伸び
import assert from 'node:assert/strict';
import { leagueScore, cupScore, seasonScore, updateStanding, W_LEAGUE } from '../standing.js';
import { KANAGAWA_REAL } from '../seasonProfile.js';
import { growthRun } from '../../tools/gdobserve.js';
import { pickMenu } from '../trainingAdvice.js';

// --- 格の式 ---
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const table = n => Array.from({ length: n }, (_, i) => ['T' + i, 0, 0, 0, 0, 0, 0]);
const lg = (tier, rank) => { const t = table(10); [t[0], t[rank - 1]] = [t[rank - 1], t[0]]; t[rank - 1] = ['A', 0, 0, 0, 0, 0, 0]; return { profile: KANAGAWA_REAL.id, season: 2026, kind: 'league', code: 'league', tier, teams: t.map(r => r[0]), table: t, status: 'complete' }; };
const cup = (code, champion = null, teams = 178) => ({ profile: KANAGAWA_REAL.id, season: 2026, kind: 'cup', code, teams: ['A', ...Array(teams - 1).fill('x')], champion, status: 'complete' });
const game = (league, cups, wins = {}) => {
  const comps = { L: { id: 'L', ...league } }, matches = {};
  cups.forEach((c, i) => { comps['C' + i] = { id: 'C' + i, ...c }; for (let r = 0; r < (wins['C' + i] || 0); r++) matches['m' + i + r] = { comp: 'C' + i, home: 'A', away: 'x', res: { h: 1, a: 0 } }; });
  return { ownSchool: 'A', comps, matches, schools: { A: { rep: { std: 50 } } }, meta: { start: { level: 'standard' } } };
};
assert.equal(KANAGAWA_REAL.tiers.length, 6);
near(leagueScore({ table: table(10), tier: 0 }, 'T0', 6), 100);             // K1 首位
near(leagueScore({ table: table(10), tier: 5 }, 'T9', 6), 0);               // K6 最下位
near(leagueScore({ table: table(10), tier: 2 }, 'T1', 6), 100 * (1 - (2 + 1 / 9) / 6)); // K3 2位
assert.ok(leagueScore({ table: table(10), tier: 1 }, 'T9', 6) > leagueScore({ table: table(10), tier: 2 }, 'T0', 6) - 20, '段が上のほうが点が高い（K2最下位 ≈ K3 首位）');
assert.ok(leagueScore({ table: table(10), tier: 0 }, 'T9', 6) > leagueScore({ table: table(10), tier: 5 }, 'T1', 6), 'K1 最下位は K6 2位より上');
near(leagueScore({ table: table(10) }, 'T0', 0), 100); near(leagueScore({ table: table(10) }, 'T9', 0), 0); // 段なしは従来の組内順位
near(cupScore(2, 8), 50); near(cupScore(0, 8), 0); near(cupScore(8, 8), 99);
// K2 2位＋総体優勝＋選手権・新人戦は初戦敗退
let s = game(lg(1, 2), [cup('interhigh', 'A'), cup('championship'), cup('rookie', null, 64)]);
near(seasonScore(s, 2026), W_LEAGUE * 100 * (1 - (1 + 1 / 9) / 6) + (1 - W_LEAGUE) * (100 + 0 + 0) / 3);
// 昔の問題: 標準（格 50）が K4→K3 に昇格して 2位・カップ 2勝ずつでも下がっていた → 上がる
s = game(lg(2, 2), [cup('interhigh'), cup('championship'), cup('rookie', null, 64)], { C0: 2, C1: 2, C2: 2 });
assert.ok(seasonScore(s, 2026) > 50, `昇格して2位を続ける学校は上がる: ${seasonScore(s, 2026)}`);
updateStanding(s, 2026); assert.ok(s.schools.A.rep.std > 50);
// 弱小: K6 最下位・カップ初戦敗退 → 0 のまま。最下位でも少し勝てば（K6 7位・カップ1勝）ゆっくり上がる
s = game(lg(5, 10), [cup('interhigh'), cup('championship'), cup('rookie', null, 64)]); s.schools.A.rep.std = 0;
near(seasonScore(s, 2026), 0); updateStanding(s, 2026); assert.equal(s.schools.A.rep.std, 0);
s = game(lg(5, 7), [cup('interhigh'), cup('championship'), cup('rookie', null, 64)], { C0: 1 }); s.schools.A.rep.std = 0;
updateStanding(s, 2026); assert.ok(s.schools.A.rep.std > 0 && s.schools.A.rep.std < 6, `弱小はゆっくり上がる: ${s.schools.A.rep.std}`);
// リーグが無い（カップだけ）場合はカップの点
s = game({ kind: 'friendly', profile: null, season: 0, teams: [], table: [] }, [cup('interhigh', 'A')]);
near(seasonScore(s, 2026), 100);
console.log('OK 格の式（C案: 段込みのリーグ 0.7・カップ √ 0.3）');

// --- 練習の効き（簡易版・1年弱。残った選手の能力の伸びの平均。tools/gdobserve.js と同じ）---
const SEEDS = [11, 12, 13];
const G = {}, g = cond => { const rs = SEEDS.map(seed => growthRun({ seed, school: 'mid', cond, days: 360 })); G[cond] = rs.reduce((a, b) => a + b.inj, 0) / SEEDS.length; return rs.reduce((a, b) => a + b.grow, 0) / SEEDS.length; };
const idle = g('idle'), clever = g('clever2'), run = g('run'), rest = g('rest'), rec = g('rec');
const r = x => (x / idle).toFixed(2);
console.log(`  伸び（既定=1）: 賢い ${r(clever)}／走り込みだけ ${r(run)}／休養多め ${r(rest)}／おすすめ ${r(rec)}（既定 ${idle.toFixed(2)}）`);
assert.ok(clever / idle > 1.25 && clever / idle < 1.6, `賢い監督は既定の +25〜60%（1年目は大きく、3年合計では +30〜36% に落ち着く）: ${r(clever)}`);
assert.ok(run / idle < 0.75 && rest / idle < 0.8, '偏った週は大きく伸びが落ちる（罰）');
assert.ok(rec / idle > 1.04 && rec / idle < 1.3, `おすすめは既定より良い（1年目 +10〜20%・3年合計で +9〜10%）: ${r(rec)}`);
console.log(`  怪我（1年弱の平均件数）: 既定 ${G.idle.toFixed(1)}／おすすめ ${G.rec.toFixed(1)}／走り込みだけ ${G.run.toFixed(1)}／休養多め ${G.rest.toFixed(1)}`);
assert.ok(G.rec <= G.idle * 1.3 + 1, 'おすすめの怪我は既定の週と同程度（休養日が入る）');
assert.ok(G.run > G.idle * 1.8 && G.rest < G.idle, '走り込みだけは怪我が増え、休養多めは減る（倍率は変えていない）');
assert.ok(rec < clever, 'おすすめは賢い監督（重点＋励まし）に及ばない');
console.log('OK 練習の効き（賢い > おすすめ > 既定 ≫ 偏った週）');

// --- おすすめの週に休養が入る（毎週 水曜・日曜は午前・午後とも休養。試合の日でなければ）---
import { recommendSession, ADVICE_REST_DAYS } from '../trainingAdvice.js';
import { newGame } from '../state.js';
import { calendar } from '../clock.js';
{
  const st = newGame(31), days = Array.from({ length: 28 }, (_, d) => d);
  const restDays = days.filter(d => ADVICE_REST_DAYS.includes(calendar(d).weekday));
  assert.ok(restDays.length >= 8);
  for (const d of restDays) for (const i of [0, 1]) assert.equal(recommendSession(st, d, i, 'balanced').menu, 'rest');
  const others = days.filter(d => !ADVICE_REST_DAYS.includes(calendar(d).weekday) && d > 0);
  assert.ok(others.some(d => recommendSession(st, d, 0, 'balanced').menu !== 'rest'), '他の日は練習する');
  console.log('OK おすすめの週の休養日');

  const day = others.find(d => recommendSession(st, d, 0, 'balanced').menu !== 'rest');
  const fixture = { day: day - 1, home: st.ownSchool, comp: 'practice', res: { h: 1, a: 0 } };
  const state = { ...st, matches: { fixture }, comps: { practice: { code: 'friendly' } } };
  for (const i of [0, 1]) {
    assert.deepEqual(recommendSession(state, day, i, 'balanced'), recommendSession(st, day, i, 'balanced'));
    const official = { ...state, comps: { practice: { code: 'league' } } };
    assert.equal(recommendSession(official, day, i, 'balanced').menu, 'rest');
  }
  console.log('OK おすすめ練習は練習試合の翌日も通常どおり');
}

// --- おすすめのメニュー選び: チームの弱点に合うものが上位 ---
const mk = ab => ({ play: { ab } });
const weakDef = Array.from({ length: 8 }, () => { const ab = Array(40).fill(60); return mk(ab); });
import('../../engine/abil.js').then(({ AB }) => {
  for (const p of weakDef) { p.play.ab[AB.TCK] = 30; p.play.ab[AB.MRK] = 30; p.play.ab[AB.POS] = 30; }
  const picks = [0, 1, 2, 3].map(t => pickMenu(weakDef, ['basic', 'pass', 'defense', 'tactics'], t));
  assert.ok(picks.includes('defense') && !picks.includes('pass'), `守備が弱いチームは守備組織を選ぶ: ${picks}`);
  console.log('OK おすすめのメニュー選び（チームの弱点に合う）');
});

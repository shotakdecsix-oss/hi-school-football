// T の条件「連携×能力」（E1）の境目を決めるための測定: node tools/xtab.js 試合数 [最初の種] > out.jsonl ; node tools/xtab.js --sum out.jsonl [ABIL1,ABIL2,ABIL3]
// チーム0の能力を一律に 10+d（相手は 10）× 連携の育成段階（xtrun の熟成1〜3）。流れの中の崩し→シュートを全部書き出し、
// 集計で段階を「連携 × 能力の水準（lineupLevel）」で当てて、T の発動（tier>0 の認定。組なしで数える）の回数/試合を出す。
// 種は調整 1〜99999、確認 100000 以上（CLAUDE.md）。
// 追加（2026-12-11）: 環境変数 DIFFS=-5.5,-2.5（生の能力差の並び）・MIRROR=1（相手も同じ能力＝ゲーム内の同格どうし）。
// E3: LINKS=0.42,0.47,0.57 で熟成1〜3の連携を差し替える（戦術理解は熟成のまま。ゲーム内の実測の連携で測るため）。
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { createMatch, stepMatch } from '../engine/match.js';
import { enableExtreme, lineupLevel, tierOf, XT_TIERS, XT_CAP, XT_MIN_PASS, XT_MIN_OT } from '../engine/extreme.js';
import { I, PHASE } from '../engine/consts.js';
import { sampleInput } from '../engine/sample.js';
import { RULES } from '../data/rules.js';

// tools/xtrun.js と同じ育成段階・入力（xtrun は読み込むと実行されるので写す）
const STAGES = [['入学直後', 0.5, 0], ['中間', 0.75, 0.35], ['熟成1', 0.9, 0.68], ['熟成2', 0.94, 0.78], ['熟成3', 0.98, 0.9]];
if (process.env.LINKS) process.env.LINKS.split(',').map(Number).forEach((v, n) => { STAGES[2 + n] = [STAGES[2 + n][0], STAGES[2 + n][1], v]; });
function stageInput(seed, [, fam, link], diff) {
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10 + diff, abilAway: MIRROR ? 10 + diff : 10, rules: { ...RULES.league } });
  const t = inp.teams[0], all = [...t.players, ...(t.bench || [])];
  for (const p of all) p.fam = fam;
  t.link = [];
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) t.link.push([all[a].id, all[b].id, link]);
  return inp;
}

export const DIFFS = process.env.DIFFS ? process.env.DIFFS.split(',').map(Number) : [-4, -2, -1, 0, 2], STG = [2, 3, 4]; // 熟成1〜3
const MIRROR = process.env.MIRROR === '1';
function run({ seed, stage, diff }) {
  const inp = stageInput(seed, STAGES[stage], diff);
  const m = enableExtreme(createMatch(inp), { teams: [0], all: true });
  while (m.N[I.PHASE] !== PHASE.END) stepMatch(m);
  return { seed, stage, diff, link: STAGES[stage][2], abil: lineupLevel(inp.teams[0].players.map((p) => p.ab)), score: [m.N[I.SCORE], m.N[I.SCORE + 1]],
    list: m.xt.seqs.map(({ passes, oneTouch, beaten, xg }) => ({ passes, oneTouch, beaten, xg })) };
}
// 段階 tier のときの T の認定の回数（判定は engine/extreme.js の judge と同じ: パス・ワンタッチ・その段階の基準・上限。退場の途中変化は無視）
export const tCount = (list, tier) => {
  if (!tier) return 0;
  const th = XT_TIERS[tier - 1]; let n = 0;
  for (const s of list) {
    if (s.passes < XT_MIN_PASS || s.oneTouch < XT_MIN_OT || s.beaten < th.beaten || s.xg < th.xg) continue;
    if (n < (th.cap ?? XT_CAP)) n++;
  }
  return n;
};
if (isMainThread && process.argv[2] === '--sum') {
  const rows = readFileSync(process.argv[3], 'utf8').trim().split('\n').map(JSON.parse);
  const th = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
  const tiers = th ? XT_TIERS.map((t, n) => ({ ...t, abil: th[n] })) : XT_TIERS;
  const g = new Map();
  for (const r of rows) { const k = `${r.diff} ${r.stage}`; if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  console.log('能力差 水準 連携 試合 | 従来の段階で T/試合 (±SE) | 段階1 2 3 を当てたとき | この境目の段階 → T/試合 | 勝ち点率%');
  for (const [k, l] of [...g].sort((a, b) => a[1][0].stage - b[1][0].stage || a[1][0].diff - b[1][0].diff)) {
    const r0 = l[0], old = r0.stage - 1; // xtrun の熟成k（fam・連携とも届く）は従来の段階 k
    const mean = (f) => { const v = l.map(f), a = v.reduce((x, y) => x + y, 0) / v.length, sd = Math.sqrt(v.reduce((x, y) => x + (y - a) ** 2, 0) / Math.max(1, v.length - 1)); return [a, sd / Math.sqrt(v.length)]; };
    const [o, se] = mean((r) => tCount(r.list, old)), per = [1, 2, 3].map((t) => mean((r) => tCount(r.list, t))[0].toFixed(2));
    const nt = tierOf(r0.link, r0.abil, tiers), [nw, nse] = mean((r) => tCount(r.list, nt));
    const pts = l.reduce((a, r) => a + (r.score[0] > r.score[1] ? 3 : r.score[0] === r.score[1] ? 1 : 0), 0) / (3 * l.length) * 100;
    console.log(`${String(r0.diff).padStart(3)} ${r0.abil.toFixed(2)} ${r0.link.toFixed(2)} ${l.length} | ${o.toFixed(2)} ±${se.toFixed(2)} (段階${old}) | ${per.join(' ')} | 段階${nt} → ${nw.toFixed(2)} ±${nse.toFixed(2)} | ${pts.toFixed(0)}`);
  }
} else if (isMainThread) {
  const N = +process.argv[2], s0 = +(process.argv[3] || 9100), jobs = [];
  for (let s = 0; s < N; s++) for (const diff of DIFFS) for (const stage of STG) jobs.push({ seed: s0 + s, stage, diff });
  let next = 0, alive = 2;
  for (let w = 0; w < 2; w++) {
    const wk = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) process.exitCode = 0; } };
    wk.on('message', (r) => { console.log(JSON.stringify(r)); give(); });
    wk.on('error', (e) => { console.error(e); process.exit(1); });
    give();
  }
} else parentPort.on('message', (j) => parentPort.postMessage(run(j)));

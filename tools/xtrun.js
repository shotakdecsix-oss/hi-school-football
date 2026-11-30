// 連携の認定の発生数を測るための材料を出す: node tools/xtrun.js 試合数 [最初の種] > out.jsonl
// 能力差 0・−2（チーム0の全員 10・8、相手 10）× 育成段階。流れの中の崩し→シュートを全部書き出し、基準は tools/xtsum.js で当てる。
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { enableExtreme } from '../engine/extreme.js';
import { I, PHASE, EV } from '../engine/consts.js';
import { RULES } from '../data/rules.js';

export const STAGES = [['入学直後', 0.5, 0], ['中間', 0.75, 0.35], ['熟成1', 0.9, 0.68], ['熟成2', 0.94, 0.78], ['熟成3', 0.98, 0.9]];
export function stageInput(seed, [, fam, link], diff) {
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10 + diff, abilAway: 10, rules: { ...RULES.league } });
  const t = inp.teams[0], all = [...t.players, ...(t.bench || [])];
  for (const p of all) p.fam = fam;
  t.link = [];
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) t.link.push([all[a].id, all[b].id, link]);
  return inp;
}
function run({ seed, stage, diff }) {
  const m = enableExtreme(createMatch(stageInput(seed, STAGES[stage], diff)), { teams: [0], all: true });
  while (m.N[I.PHASE] !== PHASE.END) stepMatch(m);
  const list = m.xt.seqs.map((s) => ({ ...s, goal: m.log.some((e) => e[1] === EV.GOAL && e[2] === 0 && e[0] >= s.shot && e[0] < s.shot + 100) ? 1 : 0 }));
  return { seed, stage, diff, score: [m.N[I.SCORE], m.N[I.SCORE + 1]], list };
}
if (isMainThread) {
  const N = +process.argv[2], s0 = +(process.argv[3] || 9100), jobs = [];
  for (let s = 0; s < N; s++) for (const diff of [0, -2]) for (let stage = 0; stage < STAGES.length; stage++) jobs.push({ seed: s0 + s, stage, diff });
  let next = 0, alive = 2;
  for (let w = 0; w < 2; w++) {
    const wk = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) process.exitCode = 0; } };
    wk.on('message', (r) => { console.log(JSON.stringify(r)); give(); });
    wk.on('error', (e) => { console.error(e); process.exit(1); });
    give();
  }
} else parentPort.on('message', (j) => parentPort.postMessage(run(j)));

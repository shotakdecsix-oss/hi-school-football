// growthbalance.mjs を設定の組み合わせで並列に回す（既にある結果はとばす）。
// 使い方: node tools/growthbalance-all.mjs 出力ディレクトリ 並列数 "level:mode:variant:seed" ...   （seed は 1-5 のような範囲も可）
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
const [dir, par, ...specs] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const jobs = [];
for (const sp of specs) {
  const [level, mode, variant, seeds] = sp.split(':'), [a, b] = seeds.split('-').map(Number);
  for (let sd = a; sd <= (b ?? a); sd++) jobs.push({ level, mode, variant, seed: sd, out: `${dir}/${level}_${mode}_${variant}_${sd}.json` });
}
let next = 0, alive = 0;
const run = () => {
  while (alive < +par && next < jobs.length) {
    const j = jobs[next++]; if (existsSync(j.out)) continue; alive++;
    const c = spawn('node', ['tools/growthbalance.mjs', '--level', j.level, '--mode', j.mode, '--variant', j.variant, '--seed', j.seed, '--years', process.env.YEARS ?? '8', '--out', j.out], { stdio: 'inherit' });
    c.on('exit', code => { alive--; console.log(`done ${j.out} code=${code}`); run(); });
  }
  if (!alive && next >= jobs.length) console.log('ALL DONE');
};
run();

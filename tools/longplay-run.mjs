// longplay.mjs をまとめて回す（並列。終わった分は飛ばし、途中の分は続きから）。
// 使い方: node tools/longplay-run.mjs [--out longplay-out] [--jobs CPU数-1] [--seeds 1,2,3] [--years 10]
//   順番は種ごと（種1の6条件が先にそろう）。進み具合は1年ごとに1行。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const out = arg('out', 'longplay-out'), jobs = Number(arg('jobs', Math.max(1, os.cpus().length - 1)));
const seeds = arg('seeds', '1,2,3').split(',').map(Number), years = arg('years', '10');
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'longplay.mjs');
fs.mkdirSync(out, { recursive: true });
const queue = [];
for (const seed of seeds) for (const policy of ['omakase', 'kodawari']) for (const level of ['weak', 'standard', 'strong'])
  if (!fs.existsSync(`${out}/${level}_${policy}_${seed}.json`)) queue.push({ level, policy, seed });
console.log(`残り ${queue.length} 本を ${jobs} 並列で回します`);
const next = () => {
  const job = queue.shift();
  if (!job) return;
  const child = spawn(process.execPath, ['--max-semi-space-size=64', script, '--level', job.level, '--policy', job.policy, '--seed', String(job.seed), '--years', years, '--out', out], { stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [child.stdout, child.stderr]) s.on('data', d => { process.stdout.write(d); fs.appendFileSync(`${out}/run.log`, d); });
  child.on('exit', code => { if (code) console.log(`失敗 ${JSON.stringify(job)} code ${code}`); next(); });
};
for (let i = 0; i < jobs; i++) next();

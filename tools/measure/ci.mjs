// GitHub Actions の測定（.github/workflows/measure.yml から呼ぶ。指示は .measure/request.json。docs/測定_GitHub_Actions.md）。
//   node tools/measure/ci.mjs plan | shard | collect
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const E = process.env;
const git = (args, opt = {}) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'], ...opt }).trim();
const tryGit = (args, opt) => { try { return git(args, opt); } catch { return null; } };
const output = (k, v) => appendFileSync(E.GITHUB_OUTPUT, `${k}=${v}\n`);
const fail = (msg) => { console.log('::error::' + msg); process.exit(1); };
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const resultsBranch = (name) => 'measure-results/' + name;

function readRequest() {
  const req = JSON.parse(readFileSync('.measure/request.json', 'utf8'));
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(req.name || '')) fail('name は英数字と . _ - だけ（61文字まで）');
  const list = req.runs || [req];
  const runs = list.map((r, i) => {
    const x = { ref: req.ref, env: req.env, shards: req.shards, attemptMinutes: req.attemptMinutes, ...r };
    const run = { id: String(x.id || 'run' + (i + 1)), ref: x.ref || '', tool: x.tool, args: (x.args || []).map(String), env: x.env || {}, shards: x.shards ?? 1, attemptMinutes: x.attemptMinutes ?? 30 };
    if (!/^[A-Za-z0-9_-]+$/.test(run.id)) fail('id は英数字と _ - だけ: ' + run.id);
    if (!/^tools\/[A-Za-z0-9_-]+\.m?js$/.test(run.tool || '')) fail('tool は tools/○○.js: ' + run.tool);
    if (!isInt(run.shards, 1, 100)) fail('shards は 1〜100');
    if (!isInt(run.attemptMinutes, 1, 150)) fail('attemptMinutes は 1〜150');
    for (const k of Object.keys(run.env)) if (!/^[A-Z][A-Z0-9_]*$/.test(k) || /^(PATH|HOME|SHARD|SHARD_OUT|MERGE|WORKERS|NODE_.*|GIT.*|GH_.*|GITHUB_.*|RUNNER_.*)$/.test(k)) fail('使えない環境変数: ' + k);
    return run;
  });
  if (new Set(runs.map((r) => r.id)).size !== runs.length) fail('id が重複');
  return { name: req.name, force: !!req.force, runs };
}

// 結果ブランチの取得。無ければ null（通信の失敗は例外）
function fetchResults(name) {
  const ref = 'refs/heads/' + resultsBranch(name);
  if (!git(['ls-remote', 'origin', ref])) return null;
  git(['fetch', '-q', '--no-tags', 'origin', ref]);
  return git(['rev-parse', 'FETCH_HEAD']);
}
const rawDir = (run) => `raw/${run.id}-${run.fp}`;

function plan() {
  const req = readRequest();
  for (const run of req.runs) {
    if (run.ref) {
      if (run.ref.startsWith('-')) fail('ref が不正: ' + run.ref);
      if (tryGit(['fetch', '-q', '--no-tags', 'origin', run.ref]) === null) fail('ref を取得できない（短縮SHAは不可。ブランチ名か40桁）: ' + run.ref);
      run.sha = git(['rev-parse', 'FETCH_HEAD^{commit}']);
    } else run.sha = E.GITHUB_SHA;
    const src = tryGit(['show', `${run.sha}:${run.tool}`]);
    if (src === null) fail(`${run.tool} が対象の ref に無い`);
    if (run.shards > 1 && !src.includes('measure/shard.js')) fail(`${run.tool} は対象の ref では分割できない。shards:1 にするか、分割対応の入った ref を使う`);
    const trees = ['engine', 'data', 'sim', 'tools', 'package.json'].map((p) => tryGit(['rev-parse', `${run.sha}:${p}`]));
    run.fp = createHash('sha1').update(JSON.stringify([trees, run.tool, run.args, run.env, run.shards])).digest('hex').slice(0, 10);
  }
  const prev = req.force ? null : fetchResults(req.name);
  const include = [];
  for (const run of req.runs) {
    const done = new Set(prev ? (tryGit(['ls-tree', '--name-only', prev, rawDir(run) + '/']) || '').split('\n') : []);
    for (let s = 0; s < run.shards; s++) {
      if (done.has(`${rawDir(run)}/${s}.json`)) continue;
      include.push({ id: run.id, shard: s, sha: run.sha, timeout: run.attemptMinutes * 2 + 8 });
    }
  }
  if (include.length > 256) fail('ジョブが 256 を超える: ' + include.length);
  writeFileSync('plan.json', JSON.stringify(req, null, 1));
  output('matrix', JSON.stringify({ include }));
  output('count', include.length);
  console.log(`${include.length} ジョブ（済みの分割は飛ばす）`);
}

function shard() {
  const req = JSON.parse(readFileSync('plan.json', 'utf8'));
  const run = req.runs.find((r) => r.id === E.RUN_ID), s = +E.SHARD_NO;
  const tmp = mkdtempSync(join(tmpdir(), 'm-')), raw = join(tmp, 'raw.json');
  const rec = { id: run.id, fp: run.fp, shard: s, ok: false, attempts: 0, seconds: 0, workers: cpus().length };
  while (!rec.ok && rec.attempts < 2) {
    rec.attempts++;
    rmSync(raw, { force: true });
    const t0 = Date.now();
    const p = spawnSync('node', [run.tool, ...run.args], { cwd: 'target', env: { ...E, ...run.env, SHARD: `${s}/${run.shards}`, SHARD_OUT: raw, WORKERS: String(rec.workers) }, encoding: 'utf8', maxBuffer: 1 << 26, timeout: run.attemptMinutes * 60000, killSignal: 'SIGKILL' });
    rec.seconds = Math.round((Date.now() - t0) / 1000);
    process.stdout.write((p.stdout || '') + (p.stderr || ''));
    const dumped = existsSync(raw);
    rec.ok = p.status === 0 && (dumped || run.shards === 1);
    if (rec.ok) { if (dumped) rec.data = JSON.parse(readFileSync(raw, 'utf8')); else rec.stdout = p.stdout; }
    else {
      rec.error = `${p.error ? p.error.code : 'exit ' + p.status}: ${((p.stderr || '') + (p.stdout || '')).slice(-2000)}`;
      console.log(`::warning::${run.id} 分割 ${s} の ${rec.attempts} 回目が失敗`);
    }
  }
  if (rec.ok) delete rec.error;
  mkdirSync('out', { recursive: true });
  writeFileSync(`out/${run.id}-${s}.json`, JSON.stringify(rec));
  if (!rec.ok) process.exit(1);
}

const quote = (a) => (/^[A-Za-z0-9_.,=:+\/-]+$/.test(a) ? a : `'${a}'`);
function report(req, prev) {
  const files = [], out = { name: req.name, run: +E.GITHUB_RUN_NUMBER, url: `${E.GITHUB_SERVER_URL}/${E.GITHUB_REPOSITORY}/actions/runs/${E.GITHUB_RUN_ID}`, complete: true, runs: [] };
  const fresh = new Map();
  if (existsSync('in')) for (const f of readdirSync('in', { recursive: true })) if (String(f).endsWith('.json')) { const r = JSON.parse(readFileSync(join('in', String(f)), 'utf8')); fresh.set(`${r.id}/${r.fp}/${r.shard}`, r); }
  const md = [`# 測定 ${req.name}（実行 #${out.run}）`, '', out.url, ''];
  for (const run of req.runs) {
    const got = [], missing = [], errors = {};
    for (let s = 0; s < run.shards; s++) {
      const path = `${rawDir(run)}/${s}.json`;
      let r = fresh.get(`${run.id}/${run.fp}/${s}`);
      if (r && r.ok) files.push([path, JSON.stringify(r)]);
      else { const old = prev && !req.force ? tryGit(['show', `${prev}:${path}`]) : null; if (old) r = JSON.parse(old); }
      if (r && r.ok) got.push(r); else { missing.push(s); errors[s] = r ? r.error : '結果なし（時間切れ・取り消し・runner の停止など）'; }
    }
    let text = '';
    if (got.length) {
      if (got[0].data === undefined) text = got[0].stdout;
      else {
        const dir = resolve(mkdtempSync(join(tmpdir(), 'w-')), 't');
        git(['worktree', 'add', '-q', '--detach', dir, run.sha]);
        const inputs = got.map((r) => { const f = join(dir, '..', `s${r.shard}.json`); writeFileSync(f, JSON.stringify(r.data)); return f; });
        const { GITHUB_TOKEN, ...env } = E;
        const p = spawnSync('node', [run.tool, ...run.args], { cwd: dir, env: { ...env, ...run.env, MERGE: inputs.join(',') }, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 300000 });
        text = p.stdout || '';
        if (!text) { text = '合算に失敗: ' + (p.stderr || '').slice(-2000); out.complete = false; }
      }
    }
    if (missing.length) out.complete = false;
    const secs = got.map((r) => r.seconds);
    const cmd = [...Object.entries(run.env).map(([k, v]) => `${k}=${quote(String(v))}`), 'node', run.tool, ...run.args.map(quote)].join(' ');
    out.runs.push({ id: run.id, sha: run.sha, ref: run.ref, command: cmd, shards: run.shards, done: got.length, missing, errors, seconds: secs, retried: got.filter((r) => r.attempts > 1).map((r) => r.shard), output: text });
    md.push(`## ${run.id}`, '', `- 対象: ${run.sha}${run.ref ? '（' + run.ref + '）' : ''}`, `- コマンド: \`${cmd}\``, `- 分割: ${got.length}/${run.shards}` + (missing.length ? `　**欠け: ${missing.join(', ')}（下の数字は揃った分だけ）**` : ''), `- 1分割の所要: ${secs.length ? Math.min(...secs) + '〜' + Math.max(...secs) + ' 秒' : '-'}`, '', '```', text.trimEnd() || '（結果なし）', '```', '');
    for (const s of missing) md.push(`分割 ${s} の失敗:`, '```', String(errors[s]).trim().slice(-600), '```', '');
  }
  return { files, out, md: md.join('\n') };
}

function collect() {
  const req = JSON.parse(readFileSync('plan.json', 'utf8')), branch = resultsBranch(req.name);
  let result, pushed = false;
  for (let attempt = 1; attempt <= 5 && !pushed; attempt++) {
    const prev = fetchResults(req.name);
    result = report(req, prev);
    const dir = join(mkdtempSync(join(tmpdir(), 'r-')), 't');
    git(['worktree', 'add', '-q', '--detach', dir, prev || E.GITHUB_SHA]);
    if (!prev) { git(['checkout', '-q', '--orphan', 'tmp-results-' + attempt], { cwd: dir }); git(['rm', '-rfq', '.'], { cwd: dir }); }
    const put = (path, text) => { mkdirSync(join(dir, path, '..'), { recursive: true }); writeFileSync(join(dir, path), text); };
    for (const [path, text] of result.files) put(path, text);
    const json = JSON.stringify(result.out, null, 1) + '\n';
    put(`runs/${result.out.run}/summary.md`, result.md);
    put(`runs/${result.out.run}/summary.json`, json);
    const last = existsSync(join(dir, 'summary.json')) ? JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8')).run : 0;
    if (result.out.run >= last) { put('summary.md', result.md); put('summary.json', json); } // 古い実行が後から終わっても最新を上書きしない
    put('vercel.json', JSON.stringify({ git: { deploymentEnabled: false } }) + '\n'); // 結果ブランチはデプロイしない
    git(['add', '-A'], { cwd: dir });
    git(['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-q', '--allow-empty', '-m', `measure ${req.name} #${result.out.run}`], { cwd: dir });
    try { git(['push', '-q', 'origin', `HEAD:refs/heads/${branch}`], { cwd: dir }); pushed = true; }
    catch (e) { console.log(`push 失敗 ${attempt} 回目: ${e.stderr}`); spawnSync('sleep', [String(attempt * 5)]); }
  }
  if (E.GITHUB_STEP_SUMMARY) appendFileSync(E.GITHUB_STEP_SUMMARY, result.md);
  console.log(result.md);
  if (!pushed) fail('結果ブランチへ push できない: ' + branch);
  if (!result.out.complete) fail('欠けた分割がある（' + branch + ' の summary.md）');
}

({ plan, shard, collect })[process.argv[2]]();

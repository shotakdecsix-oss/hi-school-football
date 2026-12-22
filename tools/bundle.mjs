// まとめ便を作る。手順は AGENTS.md §5。
//   node tools/bundle.mjs [--name 2026-12-22-1] [--force] <PR番号…>
// 作業中のファイルには触らない（一時の worktree で作る）。push はしない。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2), prs = [];
let name = null, force = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--force') force = true;
  else if (args[i] === '--name') name = args[++i];
  else if (/^#?\d+$/.test(args[i])) prs.push(Number(args[i].replace('#', '')));
  else throw new Error(`分からない引数: ${args[i]}`);
}
if (!prs.length) throw new Error('使い方: node tools/bundle.mjs [--name 名前] [--force] <PR番号…>');

let cwd = process.cwd();
const git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
const ok = (...a) => { try { git(...a); return true; } catch { return false; } };

if (git('rev-parse', '--is-shallow-repository').trim() === 'true') git('fetch', '--unshallow', 'origin');
git('fetch', 'origin', 'main');
const exists = (b) => ok('rev-parse', '-q', '--verify', `refs/heads/${b}`) || !!git('ls-remote', '--heads', 'origin', b).trim();
if (!name) {
  const day = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' });
  let n = 1;
  while (exists(`ai/bundle-${day}-${n}`)) n++;
  name = `${day}-${n}`;
}
const branch = `ai/bundle-${name}`;
if (!force && exists(branch)) throw new Error(`${branch} はもうある（作り直すなら --force）`);

const root = cwd, dir = mkdtempSync(join(tmpdir(), 'bundle-'));
git('worktree', 'add', '-f', '--detach', dir, 'origin/main');
const TABLE = 'docs/進行表.md', SW = 'game-sw.js', done = [], dropped = [], notes = [];

// 3版（base・ours・theirs）を取り出して git merge-file にかける。
function merge3(path, edit = (t) => t) {
  const files = [2, 1, 3].map((stage) => {
    const file = join(dir, `.stage${stage}`);
    writeFileSync(file, edit(git('show', `:${stage}:${path}`), stage));
    return file;
  });
  let text, clean = true;
  try { text = git('merge-file', '-p', '--diff3', ...files); }
  catch (e) { if (typeof e.stdout !== 'string' || !e.stdout) throw e; text = e.stdout; clean = false; }
  files.forEach((f) => rmSync(f));
  return { text, clean };
}

// 進行表: 表の行は1列目を鍵に3版で突き合わせる。両方が同じ行を直したら後の PR を採る。
function mergeRows(ours, base, theirs, pr) {
  const key = (l) => (l.startsWith('|') ? l.split('|')[1].trim() : l);
  const map = (ls) => new Map(ls.map((l) => [key(l), l]));
  const o = map(ours), b = map(base), t = map(theirs), out = [];
  for (const k of new Set([...o.keys(), ...t.keys()])) {
    const x = o.get(k), y = t.get(k), z = b.get(k);
    let line;
    if (x === y) line = x;
    else if (x === z) line = y;
    else if (y === z) line = x;
    else { line = y ?? x; notes.push(`#${pr}: 進行表の「${k.slice(0, 40)}」は両方が直していた → 後の方を採用`); }
    if (line !== undefined) out.push(line);
  }
  return out;
}

function resolve(path, pr) {
  if (![1, 2, 3].every((s) => ok('cat-file', '-e', `:${s}:${path}`))) return false;
  if (path === SW) {
    // ASSETS の区間はあとで作り直すので、3版とも同じにしてから突き合わせる。
    const block = /\/\/ BEGIN ASSETS[\s\S]*?\/\/ END ASSETS/;
    const keep = git('show', `:2:${path}`).match(block)?.[0];
    if (!keep) return false;
    const r = merge3(path, (text) => text.replace(block, () => keep));
    if (!r.clean) return false;
    writeFileSync(join(dir, path), r.text);
  } else {
    const r = merge3(path);
    const text = r.text.replace(/^<<<<<<< .*\n([\s\S]*?)^\|\|\|\|\|\|\| .*\n([\s\S]*?)^=======\n([\s\S]*?)^>>>>>>> .*\n/gm, (_, ...s) => {
      const [o, b, t] = s.slice(0, 3).map((v) => v.split('\n').slice(0, -1));
      return mergeRows(o, b, t, pr).map((l) => `${l}\n`).join('');
    });
    writeFileSync(join(dir, path), text);
  }
  git('add', '--', path);
  return true;
}

try {
  cwd = dir;
  for (const pr of prs) {
    if (!ok('fetch', 'origin', `pull/${pr}/head`)) { dropped.push(`#${pr}: 取得できない`); continue; }
    const sha = git('rev-parse', 'FETCH_HEAD').trim();
    if (ok('merge-base', '--is-ancestor', sha, 'HEAD')) { dropped.push(`#${pr}: 中身はもう入っている`); continue; }
    const before = git('rev-parse', 'HEAD').trim(), message = `bundle: #${pr} を結合`, seen = notes.length;
    try {
      if (!ok('merge', '--no-ff', '-m', message, sha)) {
        const conflicts = git('diff', '--name-only', '--diff-filter=U').split('\n').filter(Boolean);
        const others = conflicts.filter((p) => p !== SW && p !== TABLE);
        if (!conflicts.length) throw new Error('merge に失敗');
        if (others.length || !conflicts.every((p) => resolve(p, pr))) throw new Error(`競合: ${(others.length ? others : conflicts).join(' ')}`);
        git('commit', '--no-edit');
      }
      // 各結合の時点で PWA 資産を作り直す（途中のコミットでも試験できるように）。
      execFileSync(process.execPath, [join(dir, 'sim/test/refreshPwa.js')], { cwd: dir, stdio: 'pipe' });
      if (!ok('diff', '--quiet', '--', SW)) { git('add', '--', SW); git('commit', '--amend', '--no-edit'); }
      done.push(`#${pr} ${sha.slice(0, 7)}`);
    } catch (e) {
      ok('merge', '--abort');
      git('reset', '--hard', before);
      notes.length = seen;
      dropped.push(`#${pr}: ${String(e.message).split('\n')[0]}`);
    }
  }
  if (done.length) git('branch', '-f', branch, 'HEAD');
} finally {
  cwd = root;
  git('worktree', 'remove', '--force', dir);
}

console.log(`入れた: ${done.join(', ') || 'なし'}`);
console.log(`外した: ${dropped.join(' / ') || 'なし'}`);
for (const n of notes) console.log(`確認: ${n}`);
if (done.length) console.log(`次: git push ${force ? '--force-with-lease ' : ''}-u origin ${branch}`);
else process.exitCode = 1;

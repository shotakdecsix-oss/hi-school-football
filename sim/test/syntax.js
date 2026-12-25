// ui/・sim/・data/・render/ の全 JS の構文検査（2026-12-22。試験が import しないファイルの構文エラーで代表モードが開けなくなった）。
//   node sim/test/syntax.js [リポジトリの場所]
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] || fileURLToPath(new URL('../../', import.meta.url)));
const files = [];
for (const dir of ['ui', 'sim', 'data', 'render'])
  for (const e of await readdir(join(root, dir), { withFileTypes: true, recursive: true }))
    if (e.isFile() && /\.m?js$/.test(e.name)) files.push(join(e.parentPath, e.name));

// 実行せずに ES モジュールとして読めるかだけを見る。
const check = (file, source) => new Promise((done) => {
  const child = execFile(process.execPath, ['--input-type=module', '--check'], (error, _out, err) => done(error ? `${file}\n${err.split('\n').slice(0, 5).join('\n')}` : null));
  child.stdin.end(source);
});
const bad = [];
let next = 0;
await Promise.all(Array.from({ length: Math.max(2, availableParallelism()) }, async () => {
  while (next < files.length) {
    const file = files[next++];
    const result = await check(file, await readFile(file, 'utf8'));
    if (result) bad.push(result);
  }
}));
if (bad.length) { console.error(bad.join('\n\n')); throw new Error(`構文エラー ${bad.length} 件`); }
console.log(`OK 構文検査 ${files.length} ファイル`);

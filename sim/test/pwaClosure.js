// PWA のオフライン資産の閉包。資産の一覧にある render/・ui/ の js から相対パスの import を追い、
// 行き先（sim/・data/ なども含む）が game-sw.js の一覧に無ければ落ちる。
// 静的 import・再 export に加え、文字列を直接書いた動的 import('./x.js') も追う。new URL('./x', import.meta.url)（Worker など）も追う。変数で組み立てる指定は追えない。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';

const root = new URL('../../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');
const assets = new Set(JSON.parse((await read('game-sw.js')).match(/const ASSETS=(\[[\s\S]*?\]);/)[1]));
const queue = [...assets].filter((a) => /^(render|ui)\/(?!vendor\/).*\.js$/.test(a));
const seen = new Set(queue), missing = [];
for (const file of queue) { // 追いながら queue に足す
  const code = (await read(file)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const specs = [
    ...code.matchAll(/\b(?:from|import)\s*(?:\(\s*)?['"](\.{1,2}\/[^'"]+)['"]/g),
    ...code.matchAll(/\bnew URL\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*,\s*import\.meta\.url/g), // Worker・データの読み込み
  ];
  for (const [, spec] of specs) {
    const dep = posix.join(posix.dirname(file), spec.split('?')[0]);
    if (!assets.has(dep)) missing.push(`${dep} ← ${file}`);
    if (/\.js$/.test(dep) && !seen.has(dep)) { seen.add(dep); queue.push(dep); }
  }
}
assert.deepEqual(missing, [], `オフライン資産に足りないファイル（sim/test/refreshPwa.js の一覧に足す）:\n${missing.join('\n')}`);
console.log(`OK PWA import closure ${seen.size} files`);

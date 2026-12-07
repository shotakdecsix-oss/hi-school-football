// B65 N-5: sim/national/ への切り出しで結果が1ビットも変わらないこと。
// 固定入力（招集の判定・親善試合・大会の組み合わせ・簡易の得点）の出力の sha256 を、切り出す前の値と比べる。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { goldenText } from './nationalGolden.mjs';
import { P } from '../success/rng.js';
import { NP } from '../national/rng.js';

const GOLDEN = 'bd8f35898529a3953a3f900a8483df6d464c9fb7f8502d0e004435a4758b5ef5'; // 切り出す前（N-4 の main）の出力
const text = goldenText();
assert.equal(createHash('sha256').update(text).digest('hex'), GOLDEN, '切り出しで結果が変わった');

// 乱数の用途の番号は success 側の P と同じ
for (const k of Object.keys(NP)) assert.equal(NP[k], P[k], `用途 ${k} の番号がずれた`);

// national は success を import しない（B23 と共有するため）
const dir = new URL('../national/', import.meta.url);
for (const f of readdirSync(dir)) {
  const src = readFileSync(new URL(f, dir), 'utf8');
  assert.ok(!/from\s+['"]\.\.\/success\//.test(src), `${f} が success を import している`);
}
console.log('successNational: ok');

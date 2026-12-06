// 国の強さ表（data/nations.js）の形の検査
import assert from 'node:assert/strict';
import { NATIONS } from '../../data/nations.js';
assert.ok(NATIONS.length >= 60, `国数 ${NATIONS.length}`);
const MIN = { AFC: 24, UEFA: 16, CAF: 10, CONMEBOL: 8, CONCACAF: 8, OFC: 2 };
const cnt = Object.fromEntries(Object.keys(MIN).map((k) => [k, 0]));
const ids = new Set(), names = new Set();
for (const n of NATIONS) {
  assert.match(n.id, /^[a-z]{3}$/, `id ${n.id}`);
  assert.ok(!ids.has(n.id), `id 重複 ${n.id}`); ids.add(n.id);
  assert.ok(typeof n.name === 'string' && n.name && !names.has(n.name), `name ${n.name}`); names.add(n.name);
  assert.ok(n.conf in MIN, `${n.id}.conf=${n.conf}`); cnt[n.conf]++;
  for (const k of ['a', 'u23', 'u20']) assert.ok(Number.isInteger(n[k]) && n[k] >= 0 && n[k] <= 100, `${n.id}.${k}=${n[k]}`);
  assert.ok(n.a >= n.u23 && n.u23 >= n.u20, `${n.id}: a ≥ u23 ≥ u20`);
  assert.ok(Array.isArray(n.color) && n.color.length === 2 && n.color.every((c) => /^#[0-9a-f]{6}$/i.test(c)), `${n.id}.color`);
}
for (const [k, m] of Object.entries(MIN)) assert.ok(cnt[k] >= m, `${k} は ${m} 以上（${cnt[k]}）`);
const jpn = NATIONS.find((n) => n.id === 'jpn');
assert.ok(jpn && jpn.conf === 'AFC' && jpn.a === 50, '日本の行（a=50）');
console.log(`OK 国の強さ表 (${NATIONS.length}か国 ${Object.entries(cnt).map(([k, v]) => `${k}${v}`).join(' ')})`);

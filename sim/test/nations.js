// 国の強さ表（data/nations.js）の形の検査
import assert from 'node:assert/strict';
import { NATIONS } from '../../data/nations.js';
assert.ok(NATIONS.length >= 15 && NATIONS.length <= 24, `国数 ${NATIONS.length}`);
const ids = new Set(), names = new Set();
for (const n of NATIONS) {
  assert.match(n.id, /^[a-z]{3}$/, `id ${n.id}`);
  assert.ok(!ids.has(n.id), `id 重複 ${n.id}`); ids.add(n.id);
  assert.ok(typeof n.name === 'string' && n.name && !names.has(n.name), `name ${n.name}`); names.add(n.name);
  for (const k of ['a', 'u23', 'u20']) assert.ok(Number.isInteger(n[k]) && n[k] >= 0 && n[k] <= 100, `${n.id}.${k}=${n[k]}`);
  assert.ok(Array.isArray(n.color) && n.color.length === 2 && n.color.every((c) => /^#[0-9a-f]{6}$/i.test(c)), `${n.id}.color`);
}
console.log(`OK 国の強さ表 (${NATIONS.length}か国)`);

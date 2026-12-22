// ダーク設定の色の置き換え（ui/themeDarkColor.js）。画面全体の確認は tools/themeCheck.mjs。
//   node sim/test/themeDark.js
import assert from 'node:assert/strict';
import {darkValue, parseColor, luminance, roleOf} from '../../ui/themeDarkColor.js';

const lum = v => luminance(parseColor(v));
// 明るい面は暗くなる（紙・白・薄緑）
for (const c of ['#fdf6e3', '#fff', 'rgb(216, 240, 223)', 'white']) assert.ok(lum(darkValue('background-color', c)) < 0.05, c);
// 暗い文字は読める明るさになる
for (const c of ['#2b241d', 'rgb(23, 104, 61)', 'black']) assert.ok(lum(darkValue('color', c)) > 0.3, c);
// 鮮やかな色・薄い透明・暗い面・明るい文字は変えない
for (const c of ['#ffcf33', '#2563eb', '#ffffff32', '#0a1712']) assert.equal(darkValue('background-color', c), c, c);
assert.equal(darkValue('color', '#fff7e5'), '#fff7e5');
// 鮮やかな面の上の文字は暗いまま
assert.equal(darkValue('color', '#24190e', [['background-color', 'rgb(249, 115, 22)']]), '#24190e');
// グラデーションと var() の混じった指定は、直書きの色だけ置き換える
const g = darkValue('background', 'linear-gradient(var(--x), #fdf6e3)');
assert.ok(g.startsWith('linear-gradient(var(--x), rgb('), g);
assert.equal(roleOf('border-radius'), null);
assert.equal(darkValue('color', 'var(--text)'), 'var(--text)');
assert.match(darkValue('color', 'var(--accent)'), /^color-mix/);
console.log('themeDark: ok');

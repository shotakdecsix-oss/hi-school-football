// 共通デザイン変数（第1段）の試験: ui/tokens.css が規則 HTML 冒頭の :root と一致し、既存の変数を上書きしない。
//   node sim/test/tokensCss.js
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { onAccent, contrastRatio } from '../../ui/onAccent.js';
const rd = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const decls = block => [...strip(block).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim().replace(/\s+/g, ' ')]);
const html = rd('docs/design/gemini/00_共通デザイン規則_v1.html');
const i = html.indexOf(':root {'), spec = decls(html.slice(i, html.indexOf('\n    }', i)));
const tok = decls(rd('ui/tokens.css').match(/:root\s*\{([\s\S]*)\}/)[1]);
const RENAME = { '--border': '--ds-border', '--divider': '--ds-divider', '--text-muted': '--ds-text-muted', '--focus-ring': '--ds-focus-ring' };
const SKIP = ['--good', '--neutral', '--caution', '--bad', '--font-caption', '--font-small', '--font-body', '--font-heading', '--font-title'];
const expect = spec.filter(([n]) => !SKIP.includes(n)).map(([n, v]) => [RENAME[n] || n, v]);
const mine = tok.filter(([n]) => n !== '--on-accent');
assert.deepEqual(mine, expect, 'tokens.css が規則 HTML の :root と一致しない');
console.log(`OK tokens.css 一致 ${mine.length} 宣言（HTML ${spec.length}・省略 ${SKIP.length}・改名 4）`);
// 既存の変数を定義し直していない
const old = new Set();
for (const f of readdirSync(new URL('../../ui/', import.meta.url)).filter(f => f.endsWith('.css') && f !== 'tokens.css'))
  for (const [n] of decls(rd('ui/' + f).replace(/[^{}]*\{/g, m => m))) old.add(n);
const clash = [...new Set(tok.map(t => t[0]))].filter(n => old.has(n));
assert.deepEqual(clash, [], '既存と同名: ' + clash);
console.log('OK 既存の変数と同名なし');
// 読み込み
for (const h of ['game.html', 'success.html', 'pro.html', 'national.html']) assert.ok(rd(h).includes('ui/tokens.css'), h + ' に tokens.css が無い');
console.log('OK 4 HTML が tokens.css を読む');
// on-accent: 全色（17刻みの格子＋代表色）で 4.5 以上
let worst = 99;
for (let r = 0; r < 256; r += 5) for (let g = 0; g < 256; g += 5) for (let b = 0; b < 256; b += 5) {
  const h = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  worst = Math.min(worst, contrastRatio(h, onAccent(h)));
}
assert.ok(worst >= 4.5, 'on-accent の最悪比 ' + worst);
for (const [c, want] of [['#ffcf33', '#000000'], ['#ffffff', '#000000'], ['#7E22CE', '#FFFFFF'], ['#003366', '#FFFFFF'], ['#c0392b', '#FFFFFF']]) assert.equal(onAccent(c), want, c);
assert.equal(onAccent(undefined), '#FFFFFF');
console.log('OK onAccent 最悪コントラスト比 ' + worst.toFixed(2));
// 第2段: darkHs.css は game.html が gameSkin.css のあとに読み、すべて .shell.ds-dark の中だけ（他の画面を変えない）
{
  const h = rd('game.html');
  assert.ok(h.indexOf('ui/darkHs.css') > h.indexOf('ui/gameSkin.css') && h.indexOf('ui/gameSkin.css') > 0, 'darkHs.css は gameSkin.css のあと');
  const css = rd('ui/darkHs.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sels = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map(m => m[1]);
  const bad = sels.flatMap(s => { const o = []; let d = 0, c = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { o.push(c); c = ''; } else c += ch; } return [...o, c]; }).map(s => s.trim()).filter(s => s && !s.startsWith('.shell.ds-dark') && !/^(from|to|\d+%)$/.test(s));
  assert.deepEqual(bad, [], 'ds-dark 外に効く選択子: ' + bad.slice(0, 5));
  console.log('OK darkHs.css は .shell.ds-dark 内だけ');
}
// 段階1: 初期値はポップ。ダーク用の CSS（darkHome.css）は ds-dark のときだけ効く。ds-dark は設定 hsf:ui:theme が 'dark' のときだけ付く
{
  const css = rd('ui/darkHome.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sels = [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map(m => m[1]).flatMap(s => s.split(',')).map(s => s.trim()).filter(Boolean);
  const bad = sels.filter(s => !/(^:where\(\.shell\.ds-dark\))|(:where\(\.ds-dark\))/.test(s));
  assert.deepEqual(bad, [], 'darkHome.css に ds-dark 条件のない選択子: ' + bad.slice(0, 5));
  const a = rd('ui/app.js');
  assert.ok(a.includes("usePreference('theme','pop'") && a.includes("themeMode!=='pop'"), 'app.js: ds-dark は theme==="dark" のときだけ');
  assert.ok(!/homeVisible\?'shell mint-pitch ds-dark'/.test(a), 'app.js: ds-dark を無条件に付けない');
  console.log('OK ポップが初期値・ds-dark は theme が pop 以外のときだけ');
}
// 段階2: 見た目の設定の画面部品と early apply
{
  const a = rd('ui/app.js');
  assert.ok(a.includes('AppearanceSettings') && a.includes('applyAppearance'), 'app.js に見た目の設定が無い');
  assert.ok(a.indexOf('readAppearance()') < a.indexOf("render(html`<${App} />`"), '描画の前に適用する');
  assert.ok(rd('game.html').includes('ui/appearance.css'), 'game.html に appearance.css が無い');
  console.log('OK 設定画面に見た目・描画前に適用');
}

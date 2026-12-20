// 見た目の設定（ui/themeCore.js）の試験: 自動生成・コントラスト補正・不正値・保存と復元。 node sim/test/themeCore.js
import assert from 'node:assert/strict';
import {DEFAULT_CUSTOM, normalizeCustom, deriveVars, applyAppearance, readAppearance, mix, MIN_TEXT, MIN_BORDER} from '../../ui/themeCore.js';
import {contrastRatio} from '../../ui/onAccent.js';

const store = o => ({getItem: k => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = v; }});
const fakeRoot = () => { const m = new Map(); return {m, style: {setProperty: (k, v) => m.set(k, v), removeProperty: k => m.delete(k), getPropertyValue: k => m.get(k) ?? ''}}; };
const opaque = v => /^#[0-9A-F]{6}$/.test(v);

// 既定は読める・全部の面が不透明
{
  const r = normalizeCustom(DEFAULT_CUSTOM); assert.equal(r.value.text, DEFAULT_CUSTOM.text);
  const v = deriveVars(r.value);
  for (const k of ['--bg-app', '--bg-nav', '--bg-panel', '--bg-tile', '--bg-raised', '--bg-disabled', '--text-main', '--text-sub', '--ds-text-muted', '--ds-border', '--ds-divider', '--home-accent', '--home-accent-surface', '--home-accent-deep', '--on-accent']) assert.ok(opaque(v[k]), k + ' ' + v[k]);
  console.log('OK 既定: 自動生成の色はすべて不透明');
}
// 読めなくなる組み合わせは補正される（白背景に白文字・同色・極端）
{
  const cases = [{bg: '#FFFFFF', text: '#FFFFFF'}, {bg: '#000000', text: '#000000'}, {bg: '#808080', text: '#8A8A8A'}, {bg: '#FF0000', text: '#00FF00'}, {bg: '#123456', text: '#123457', border: '#123456', accent: '#123456'}];
  for (const c of cases) {
    const {value, notes} = normalizeCustom({...DEFAULT_CUSTOM, ...c}), v = deriveVars(value);
    assert.ok(contrastRatio(v['--text-main'], v['--bg-app']) >= MIN_TEXT, JSON.stringify(c) + ' text/bg');
    assert.ok(contrastRatio(v['--text-main'], v['--bg-raised']) >= MIN_TEXT, JSON.stringify(c) + ' text/raised');
    assert.ok(contrastRatio(v['--text-sub'], v['--bg-raised']) >= MIN_TEXT && contrastRatio(v['--ds-text-muted'], v['--bg-raised']) >= MIN_TEXT, JSON.stringify(c) + ' sub/muted');
    assert.ok(contrastRatio(v['--ds-border'], v['--bg-panel']) >= MIN_BORDER, JSON.stringify(c) + ' border');
    assert.ok(contrastRatio(v['--on-accent'], v['--home-accent']) >= 4.5, 'on-accent');
    if (c.bg === '#FFFFFF') assert.ok(notes.includes('text'));
  }
  console.log('OK 極端な組み合わせは文字・枠・アクセントが補正される');
}
// 補正は冪等（補正済みを通しても変わらない・通知なし）
{
  const a = normalizeCustom({...DEFAULT_CUSTOM, bg: '#FFFFFF', text: '#FFFFFF'}).value, b = normalizeCustom(a);
  assert.deepEqual(b.value, a); assert.deepEqual(b.notes, []);
  console.log('OK 補正は冪等');
}
// 不正値は標準に戻る
{
  for (const bad of [null, undefined, 5, 'x', [], {bg: 'red'}, {bg: '#12', text: 3, border: null, accent: '#GGGGGG', accentMode: 'x'}]) {
    const {value, notes} = normalizeCustom(bad); for (const k of ['bg', 'text', 'border', 'accent']) assert.match(value[k], /^#[0-9A-F]{6}$/);
    assert.ok(['school', 'fixed'].includes(value.accentMode)); if (bad !== undefined && bad !== null && typeof bad !== 'object') assert.ok(notes.includes('invalid'));
  }
  const bad = readAppearance(store({'hsf:ui:theme': '"neon"', 'hsf:ui:themeCustom': '"abc"'})); assert.equal(bad.mode, 'pop'); assert.deepEqual(bad.custom, normalizeCustom(DEFAULT_CUSTOM).value);
  assert.equal(readAppearance(store({'hsf:ui:theme': '{oops'})).mode, 'pop');
  assert.equal(readAppearance({getItem() { throw new Error('no'); }}).mode, 'pop');
  assert.equal(readAppearance(store({})).mode, 'pop');
  console.log('OK 不正・読めない保存値は標準（ポップ）');
}
// 保存と復元
{
  const o = {}, s = store(o); const {value} = normalizeCustom({...DEFAULT_CUSTOM, bg: '#223344', accent: '#FFAA00', accentMode: 'fixed'});
  s.setItem('hsf:ui:theme', JSON.stringify('custom')); s.setItem('hsf:ui:themeCustom', JSON.stringify(value));
  const r = readAppearance(s); assert.equal(r.mode, 'custom'); assert.deepEqual(r.custom, value);
  console.log('OK 保存と復元');
}
// 適用: custom だけ変数を置く・戻すと外す・学校色に追従/固定・学校色を壊さない
{
  const root = fakeRoot(); root.style.setProperty('--t0', '#FFCC33'); root.style.setProperty('--home-accent', '#FFCC33');
  applyAppearance(root, 'custom', {...DEFAULT_CUSTOM, accentMode: 'school'});
  assert.equal(root.style.getPropertyValue('--home-accent'), '#FFCC33'); assert.ok(root.m.has('--bg-panel'));
  applyAppearance(root, 'custom', {...DEFAULT_CUSTOM, accentMode: 'fixed', accent: '#00AA66'});
  assert.notEqual(root.style.getPropertyValue('--home-accent'), '#FFCC33');
  applyAppearance(root, 'dark'); assert.ok(!root.m.has('--bg-panel') && !root.m.has('--on-accent'));
  assert.equal(root.style.getPropertyValue('--t0'), '#FFCC33');
  applyAppearance(root, 'custom', DEFAULT_CUSTOM); applyAppearance(root, 'pop'); assert.ok(!root.m.has('--bg-app'));
  console.log('OK 適用・解除（学校色の --t0 は触らない）');
}
// 混色
assert.equal(mix('#000000', '#FFFFFF', 0.5), '#808080'); console.log('OK mix');

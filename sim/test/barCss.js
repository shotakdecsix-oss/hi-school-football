// バーの形の指定は ui/bars.css だけに書く（docs/design/バーの棚卸しと規格案.md §3）。
//   node sim/test/barCss.js          除外一覧（barCssAllow.json）に無い指定があれば失敗
//   node sim/test/barCss.js --write  一覧を作り直す（移行の PR で古い指定を消したときだけ。増やすためには使わない）
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const UI = new URL('../../ui/', import.meta.url), ALLOW = new URL('./barCssAllow.json', import.meta.url);
const BAR = /\.(bar|nav|nat-home-nav|nat-home-bar|nat-tactics-bar|sx-bar|sx-tabs|pro-nav|screen-tabs|match-tabs|soft-tabs|nat-tabs|pro-tabs|lineup-toolbar|pitch-max-bar|prematch-presets|bar-nav|bar-head|bar-tabs|bar-scroll|bar-ops|bar-foot)(?![\w-])/;
const SHAPE = /^(min-|max-)?(height|width)$|^(padding|margin|grid)(-|$)|^(gap|row-gap|column-gap|font|font-size|flex-wrap|flex-flow)$|^border(-\w+)*-radius$/;

// 括弧の外だけで区切る
function split(s, isSep) {
  const out = []; let d = 0, c = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--;
    if (!d && isSep(ch)) { out.push(c); c = ''; } else c += ch;
  }
  out.push(c);
  return out.map((x) => x.trim()).filter(Boolean);
}
// :not(...) :has(...) の中は「当てる相手」ではないので除く
function dropRefs(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const m = /^:(not|has)\(/.exec(s.slice(i));
    if (!m) { out += s[i]; continue; }
    let d = 1; i += m[0].length;
    for (; i < s.length && d; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; }
    i--;
  }
  return out;
}
// バーそのもの、またはバーの中のボタンを指す選択子か
function isBar(selector) {
  const parts = split(dropRefs(selector), (c) => /[\s>+~]/.test(c));
  const last = parts.at(-1) || '';
  return BAR.test(last) || (/(^|[(,\s])(button|summary|a)(?![\w-])/.test(last) && parts.slice(0, -1).some((p) => BAR.test(p)));
}
function rules(css, ctx = '') {
  const out = []; let i = 0, start = 0;
  while (i < css.length) {
    if (css[i] === ';') start = i + 1;
    if (css[i] !== '{') { i++; continue; }
    const head = css.slice(start, i).trim(); let d = 1, j = i + 1;
    for (; j < css.length && d; j++) { if (css[j] === '{') d++; else if (css[j] === '}') d--; }
    const body = css.slice(i + 1, j - 1);
    if (/^@(media|supports|container|layer)/.test(head)) out.push(...rules(body, `${ctx}${head} `));
    else if (!head.startsWith('@')) out.push([ctx, head, body]);
    i = start = j;
  }
  return out;
}
export function scan(file, text) {
  const out = [];
  for (const [ctx, head, body] of rules(text.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    for (const sel of split(head, (c) => c === ',')) {
      if (!isBar(sel)) continue;
      for (const decl of split(body, (c) => c === ';')) {
        const prop = decl.split(':')[0].trim().toLowerCase();
        if (SHAPE.test(prop)) out.push(`${file} | ${ctx}${sel} | ${prop}`.replace(/\s+/g, ' '));
      }
    }
  }
  return out;
}

const found = readdirSync(UI).filter((f) => f.endsWith('.css') && f !== 'bars.css').sort()
  .flatMap((f) => scan(f, readFileSync(new URL(f, UI), 'utf8')));
if (process.argv.includes('--write') && process.argv[1]?.endsWith('barCss.js')) {
  writeFileSync(ALLOW, JSON.stringify([...found].sort(), null, 1) + '\n');
}
// 同じ指定が複数回あるので件数で比べる
const left = new Map();
for (const k of JSON.parse(readFileSync(ALLOW, 'utf8'))) left.set(k, (left.get(k) || 0) + 1);
const added = found.filter((k) => { const n = left.get(k) || 0; if (n) left.set(k, n - 1); return !n; });
if (added.length) throw new Error(`バーの形は ui/bars.css に書く。除外一覧に無い指定 ${added.length} 件:\n${added.slice(0, 20).join('\n')}`);
const gone = [...left.values()].reduce((a, b) => a + b, 0);
console.log(`OK バーの指定 除外 ${found.length} 件${gone ? `（一覧より ${gone} 件減。--write で一覧を縮める）` : ''}`);

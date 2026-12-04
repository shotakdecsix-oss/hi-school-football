// B46 の確認（描画だけ。試合の結果に影響しない）: ゴール（通常・PK戦）のあと、球がゴールライン上で止まらず、ネットの中へ入って止まることを
// ヘッドレス Chrome（tools/motionlab.html?gbchk=1）で測る。使い方: node tools/pkgoalchk.mjs [--port 8124]（Playwright と Chrome が要る。PLAYWRIGHT・CHROME は motionshots.mjs と同じ）
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV, HL } from '../engine/consts.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url))), args = process.argv.slice(2), pi = args.indexOf('--port'), port = pi >= 0 ? +args[pi + 1] : 8124;
const PKRULES = { half: 2, et: 0, pk: true, ko: true, subs: 5, subTimes: 3 };
function firstGoal(seed, pk) { // [tick, ゴールの側] 通常: EV.GOAL・PK戦: EV.PKK の結果 1
  const m = createMatch(sampleInput(seed, pk ? { rules: PKRULES } : {})); let n = 0;
  while (stepMatch(m) && n++ < 400000) { const e = m.log.find((x) => pk ? x[1] === EV.PKK && x[4] === 1 : x[1] === EV.GOAL); if (e) return e[0]; }
  return -1;
}
const cases = [['PK戦のゴール', 1, true], ['通常のゴール', 1, false], ['通常のゴール(種2)', 2, false]].map(([n, s, pk]) => ({ n, s, pk, t: firstGoal(s, pk) })).filter((c) => c.t > 0);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p));
}).listen(port);
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
let bad = 0;
for (const c of cases) {
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://localhost:${port}/tools/motionlab.html?seed=${c.s}&t=${c.t - 8}&gbchk=1&dur=4&q=0${c.pk ? '&pk=1' : ''}&who=0`);
  await page.waitForFunction(() => window.__done, null, { timeout: 600000 });
  const { rec } = (await page.evaluate(() => window.__done)).info; await browser.close();
  const g = rec.filter(Boolean), xs = g.map((r) => Math.abs(r[1])), last = g[g.length - 1];
  const inNet = Math.max(...xs) > HL + 0.5, moved = g.length > 10 && new Set(g.map((r) => r[1] + ',' + r[2] + ',' + r[3])).size > 5;
  // ゴール後 1.5 秒の間に、ライン（HL）より 0.3m 以上奥へ入る。ライン上（|x|≈HL）で静止し続けない
  const ok = g.length > 0 && inNet && moved;
  console.log(`${ok ? 'OK ' : 'NG '}${c.n} 種${c.s} t=${c.t}: 球の記録${g.length}コマ・最奥 |x|=${g.length ? Math.max(...xs).toFixed(2) : '-'}（ライン ${HL}）・最後 x=${last ? last[1] : '-'} h=${last ? last[3] : '-'}`);
  if (!ok) bad++;
}
server.close();
assert.equal(bad, 0, 'ゴールの球がネットへ入らない');
console.log(`pkgoalchk: ${cases.length}件 OK`);

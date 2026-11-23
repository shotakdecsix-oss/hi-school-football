// シュートごとの xG の較正（engine/decide.js の XG_CAL を作り直す道具）。
// 使い方: node tools/xgcal.js 試合数 最初の種 出力.json   → 各シュート [記録のxG, 得点(0/1), 種類, x] を書く。
//        node tools/xgcal.js --fit 出力1.json 出力2.json…  → 等張回帰（PAV）で、見込み(raw)→実際の得点率の節点を出す。
// 注: 記録の xG は較正後なので、作り直すときは decide.js の xgCal を一度「恒等」に（XG_CAL を [[0,0],[1,1]]）してから測ること。
import { readFileSync, writeFileSync } from 'node:fs';
import { createMatch, run } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV } from '../engine/consts.js';
if (process.argv[2] === '--fit') {
  const rows = process.argv.slice(3).flatMap((f) => JSON.parse(readFileSync(f))).filter((r) => r[2] !== 2).sort((a, b) => a[0] - b[0]);
  const n = rows.length, K = 30, st = [];
  for (let b = 0; b < K; b++) {
    const a = rows.slice(Math.floor(b * n / K), Math.floor((b + 1) * n / K));
    st.push({ w: a.length, x: a.reduce((s, r) => s + r[0], 0) / a.length, y: a.reduce((s, r) => s + r[1], 0) / a.length });
    while (st.length > 1 && st[st.length - 2].y > st[st.length - 1].y) { const q = st.pop(), p = st.pop(), w = p.w + q.w; st.push({ w, x: (p.x * p.w + q.x * q.w) / w, y: (p.y * p.w + q.y * q.w) / w }); }
  }
  console.log(JSON.stringify(st.map((s) => [+s.x.toFixed(3), +s.y.toFixed(3)])));
} else {
  const n = +process.argv[2], s0 = +process.argv[3], out = process.argv[4];
  const OPT = { home: '4-4-2', away: '4-3-3' }, rows = [];
  for (let q = 0; q < n; q++) {
    const ab = [[11, 9], [10, 10], [9, 11]][q % 3];
    const m = createMatch(sampleInput(s0 + q, { ...OPT, abilHome: ab[0], abilAway: ab[1], rules: { half: 45, et: 0, pk: false, ko: false, subs: 5, subTimes: 3 } })); run(m);
    const shots = [];
    for (const e of m.log) {
      if (e[1] === EV.SHOT) shots.push({ t: e[0], k: e[2], xg: e[4], x: e[5], kind: e[7], g: 0 });
      if (e[1] === EV.GOAL && !e[5]) for (let i = shots.length - 1; i >= 0; i--) if (shots[i].k === e[2] && e[0] - shots[i].t < 200) { shots[i].g = 1; break; }
    }
    for (const s of shots) rows.push([s.xg, s.g, s.kind, s.x]);
  }
  writeFileSync(out, JSON.stringify(rows));
}

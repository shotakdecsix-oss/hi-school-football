// 測定用（measure/** のブランチだけ。PR には入れない）。xgcal.js と同じ試合・同じ等張回帰。raw はシュート記録の e[8] を使う。
//   node tools/xgfitci.js 試合数 最初の種
import { createMatch, run } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { EV } from '../engine/consts.js';
import { MERGE, inShard, parts, emit } from './measure/shard.js';
const n = +process.argv[2], s0 = +process.argv[3], OPT = { home: '4-4-2', away: '4-3-3' };
let rows = [];
if (MERGE) rows = parts().flat();
else for (let q = 0; q < n; q++) {
  if (!inShard(q)) continue;
  const ab = [[11, 9], [10, 10], [9, 11]][q % 3];
  const m = createMatch(sampleInput(s0 + q, { ...OPT, abilHome: ab[0], abilAway: ab[1], rules: { half: 45, et: 0, pk: false, ko: false, subs: 5, subTimes: 3 } })); run(m);
  const shots = [];
  for (const e of m.log) {
    if (e[1] === EV.SHOT) shots.push({ t: e[0], k: e[2], cal: e[4], raw: e[8], kind: e[7], g: 0 });
    if (e[1] === EV.GOAL && !e[5]) for (let i = shots.length - 1; i >= 0; i--) if (shots[i].k === e[2] && e[0] - shots[i].t < 200) { shots[i].g = 1; break; }
  }
  for (const s of shots) rows.push([s.raw, s.g, s.kind, s.cal, q]);
}
if (!MERGE && emit(rows)) process.exit(0);
const r = rows.filter((x) => x[2] !== 2).sort((a, b) => a[0] - b[0]), N = r.length, K = 30, st = [];
for (let b = 0; b < K; b++) {
  const a = r.slice(Math.floor(b * N / K), Math.floor((b + 1) * N / K));
  st.push({ w: a.length, x: a.reduce((s, v) => s + v[0], 0) / a.length, y: a.reduce((s, v) => s + v[1], 0) / a.length });
  while (st.length > 1 && st[st.length - 2].y > st[st.length - 1].y) { const q = st.pop(), p = st.pop(), w = p.w + q.w; st.push({ w, x: (p.x * p.w + q.x * q.w) / w, y: (p.y * p.w + q.y * q.w) / w }); }
}
const sum = (a, i) => a.reduce((s, v) => s + v[i], 0);
console.log(`シュート ${N}本 得点 ${sum(r, 1)} 現行XG_CALの合計 ${sum(r, 3).toFixed(1)}（比 ${(sum(r, 3) / sum(r, 1)).toFixed(3)}）`);
const byCal = [...r].sort((a, b) => a[3] - b[3]);
for (let b = 0; b < 8; b++) { const a = byCal.slice(Math.floor(b * N / 8), Math.floor((b + 1) * N / 8)); console.log(`帯${b}: n=${a.length} 現行xG ${(sum(a, 3) / a.length).toFixed(3)} 実得点率 ${(sum(a, 1) / a.length).toFixed(3)}`); }
console.log('fit ' + JSON.stringify(st.map((s) => [+s.x.toFixed(3), +s.y.toFixed(3)])));

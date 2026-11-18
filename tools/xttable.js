// xtfit.js の出力（持ち方が続く間の得点率。20×6 の升）から、xtM の表を作る（v27）。
//   node tools/xttable.js 出力1.json 出力2.json ... > 表.txt   （升ごとの回数・得点を足し、回数で重みを付けて x・y 方向に [1 2 1] でならす）
import fs from 'fs';
const files = process.argv.slice(2), NX = 20, NY = 6;
const cnt = new Float64Array(NX * NY), own = new Float64Array(NX * NY);
for (const f of files) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); d.cnt.forEach((v, i) => { cnt[i] += v; own[i] += d.own[i]; }); }
const sm = (a, w) => { const o = new Float64Array(NX * NY); for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) { let s = 0, ws = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const ii = i + di, jj = j + dj; if (ii < 0 || ii >= NX || jj < 0 || jj >= NY) continue; const k = (2 - Math.abs(di)) * (2 - Math.abs(dj)); s += k * a[ii * NY + jj]; ws += k * w[ii * NY + jj]; } o[i * NY + j] = ws > 0 ? s / ws : 0; } return o; };
const v = sm(own, cnt);
// 升の値を 1e-4 単位の整数で出す
let out = 'const XTM = [\n';
for (let i = 0; i < NX; i++) out += '  ' + Array.from({ length: NY }, (_, j) => Math.round(v[i * NY + j] * 1e4)).join(', ') + ',\n';
console.log(out + '];');

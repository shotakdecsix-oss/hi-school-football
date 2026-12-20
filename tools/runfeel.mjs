// 【runfeel】走りの不自然さ（滑る・止まれない）を速度の分布で見る（読み取り・測定のみ）。
//   node tools/runfeel.mjs N [seed0]    環境変数 LEVELS="標準:8,世界:15"（全能力が同じ値の同水準どうし）
// 外野手20人の毎 tick について: 速さの分布（時間の割合）・加速度（|Δv|/DT）の最大・99.9%点・上限に張り付く割合（加速度が acc 上限の 98% 以上）・
//   行き過ぎ率（目標から遠ざかる向きに 3 m/s 超で動いている時間の割合。止まれずに通り過ぎる目安）・全力走（≥ 本来の最高速度の 95%）の時間割合。
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { RULES } from '../data/rules.js';
import { DT } from '../engine/consts.js';
const N = +process.argv[2] || 4, s0 = +process.argv[3] || 8000;
const LEVELS = (process.env.LEVELS || '標準:8,J:11.5,世界:15').split(',').map((s) => { const [n, v] = s.split(':'); return { name: n, v: +v }; });
const BINS = [2, 4, 6, 7, 8, 9, 10], fx = (x, n = 1) => x.toFixed(n);
const rows = [];
for (const L of LEVELS) {
  const h = new Float64Array(BINS.length + 1); let tot = 0, aMax = 0, aLim = 0, aAll = 0, over = 0, moving = 0, full = 0, vTop = 0; const accs = [];
  for (let n = 0; n < N; n++) {
    const inp = sampleInput(s0 + n, { abilHome: L.v, abilAway: L.v, rules: { ...RULES.league } });
    for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) p.ab = Array.from({ length: 32 }, () => L.v);
    const m = createMatch(inp); const pvx = new Float64Array(22), pvy = new Float64Array(22);
    while (stepMatch(m)) {
      for (let i = 0; i < 22; i++) {
        const vx = m.vx[i], vy = m.vy[i], sp = Math.sqrt(vx * vx + vy * vy), isGK = m.slot[i] === 0;
        const ax = (vx - pvx[i]) / DT, ay = (vy - pvy[i]) / DT, a = Math.sqrt(ax * ax + ay * ay); pvx[i] = vx; pvy[i] = vy;
        if (isGK) continue;
        tot++; let b = 0; while (b < BINS.length && sp >= BINS[b]) b++; h[b]++;
        if (sp > vTop) vTop = sp;
        if (sp >= 0.95 * m.vmax0[i]) full++;
        if (a > aMax) aMax = a; accs.push(a); aAll++; if (a >= 0.98 * m.acc[i]) aLim++;
        if (sp > 3) { moving++; const dx = m.tx[i] - m.px[i], dy = m.ty[i] - m.py[i]; if (vx * dx + vy * dy < 0) over++; }
      }
    }
  }
  accs.sort((x, y) => x - y);
  rows.push([L.name, L.v, ...[...h].map((x) => fx(100 * x / tot)), fx(vTop, 2), fx(100 * full / tot, 2), fx(accs[Math.floor(accs.length * 0.999)]), fx(aMax), fx(100 * aLim / aAll, 2), fx(100 * over / tot, 2)]);
}
const head = ['水準', '値', '<2', '2-4', '4-6', '6-7', '7-8', '8-9', '9-10', '≥10', '最高 m/s', '全力走 %', '加速度 99.9% m/s²', '加速度 最大', '加速度が上限 %', '行き過ぎ %'];
console.log(`runfeel N=${N}/水準 種${s0}〜（速さの列は外野手の時間の % ）\n| ${head.join(' | ')} |\n| ${head.map(() => '---').join(' | ')} |\n` + rows.map((r) => '| ' + r.join(' | ') + ' |').join('\n'));

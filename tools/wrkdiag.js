// WRK（運動量）の効きの診断: チーム0の全員（控え含む）の WRK に +差（同じ種の基準と対で比べる）。
//   node tools/wrkdiag.js N 差 [seed0] [能力名=WRK]   例: node tools/wrkdiag.js 80 8
//   出すもの（チーム0。「上げた − 基準」の対の差 ±SE）: 時間帯ごとの得点・失点、40分と終了時の体力、触った数・パス・保持率・シュート、
//   0.5秒ごとの抽出で: 持たない外野手の「持ち場（hx,hy）との距離」・行動の割合（HOME/SUPPORT/MARK/COVER/PRESS）・支える選手と保持者の距離・
//   チームの縦の幅（最後尾〜最前線）・最終ラインの位置（攻める向き）。測るだけで、エンジンの結果は変えない。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
if (isMainThread) {
  const N = +process.argv[2], diff = +process.argv[3], s0 = +(process.argv[4] || 1), ab = process.argv[5] || 'WRK';
  const res = []; let next = 0, alive = 2;
  const ws = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { diff, ab } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    const n = res.length, K = Object.keys(res[0].d);
    const mean = (f) => res.reduce((a, r) => a + f(r), 0) / n, se = (f) => { const mu = mean(f); return Math.sqrt(res.reduce((a, r) => a + (f(r) - mu) ** 2, 0) / (n - 1) / n); };
    console.log(ab + ' +' + diff + '（チーム0の全員）  n=' + n + '対  種 ' + s0 + '〜');
    console.log('  項目          基準の平均  差（上げた−基準）±SE');
    for (const k of K) console.log('  ' + k.padEnd(12), mean((r) => r.b[k]).toFixed(3).padStart(8), '  ' + mean((r) => r.d[k]).toFixed(3) + ' ±' + se((r) => r.d[k]).toFixed(3));
  }
} else {
  const { createMatch, run } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { AB } = await import(new URL('../engine/abil.js', import.meta.url).href);
  const { EV, I, F_STA, ACT, PHASE, dirOf } = await import(new URL('../engine/consts.js', import.meta.url).href);
  const { enableStats, getStats } = await import(new URL('../engine/stats.js', import.meta.url).href);
  const { diff, ab } = workerData;
  const one = (seed, up) => {
    const inp = sampleInput(seed, { rules: { ...RULES.league } });
    if (up) for (const p of [...inp.teams[0].players, ...inp.teams[0].bench]) p.ab[AB[ab]] = Math.min(20, Math.max(1, p.ab[AB[ab]] + up));
    const m = createMatch(inp); enableStats(m);
    const o = { hd: 0, hn: 0, sd: 0, sn: 0, len: 0, line: 0, ln: 0, aHOME: 0, aSUP: 0, aMARK: 0, aCOV: 0, aPRS: 0, an: 0, sta40: 0 };
    let got40 = false;
    while (m.N[I.PHASE] !== PHASE.END) {
      run(m, m.t + 10);
      if (!got40 && m.t >= 48000) { let a = 0; for (let s = 1; s < 11; s++) a += m.F[F_STA + s]; o.sta40 = a / 10; got40 = true; }
      const own = m.N[I.OWN], dir = dirOf(m.N, 0);
      let mn = 1e9, mx = -1e9;
      for (let s = 1; s < 11; s++) {
        const i = s; if (m.N[I.CARD + i] === 2) continue;
        const fx = m.px[i] * dir; if (fx < mn) mn = fx; if (fx > mx) mx = fx;
        if (i === own) continue;
        const a = m.act[i];
        if (a !== ACT.CHASE && a !== ACT.RECV) { const dx = m.px[i] - m.hx[i], dy = m.py[i] - m.hy[i]; o.hd += Math.sqrt(dx * dx + dy * dy); o.hn++; }
        o.an++; if (a === ACT.HOME) o.aHOME++; else if (a === ACT.SUPPORT) o.aSUP++; else if (a === ACT.MARK) o.aMARK++; else if (a === ACT.COVER) o.aCOV++; else if (a === ACT.PRESS) o.aPRS++;
        if (a === ACT.SUPPORT && own >= 0 && own < 11) { const dx = m.px[i] - m.px[own], dy = m.py[i] - m.py[own]; o.sd += Math.sqrt(dx * dx + dy * dy); o.sn++; }
      }
      o.len += mx - mn; o.line += mn; o.ln++;
    }
    const S = getStats(m), T0 = S.teams[0].stats, T1 = S.teams[1].stats;
    const q = [0, 0, 0, 0], qa = [0, 0, 0, 0];
    for (const e of m.log) if (e[1] === EV.GOAL) { const b = Math.min(3, Math.floor(e[0] / 24000)); if (e[2] === 0) q[b]++; else qa[b]++; }
    let sta = 0; for (let s = 1; s < 11; s++) sta += m.F[F_STA + s];
    let tch = 0; for (const P of S.teams[0].players) tch += P.tch;
    const r = { gd: T0.goals - T1.goals, gf: T0.goals, ga: T1.goals, 'gf0-40': q[0] + q[1], 'gf40-': q[2] + q[3], 'ga0-40': qa[0] + qa[1], 'ga40-': qa[2] + qa[3],
      sta40: o.sta40, staEnd: sta / 10, tch, pass: T0.passes, 'pass%': 100 * T0.passPct, poss: 100 * T0.poss, shots: T0.shots, shotsA: T1.shots, dist: T0.dist / 1000,
      homeDist: o.hd / Math.max(1, o.hn), supDist: o.sd / Math.max(1, o.sn), teamLen: o.len / o.ln, line: o.line / o.ln,
      'act%HOME': 100 * o.aHOME / o.an, 'act%SUP': 100 * o.aSUP / o.an, 'act%MARK': 100 * o.aMARK / o.an, 'act%COV': 100 * o.aCOV / o.an, 'act%PRS': 100 * o.aPRS / o.an };
    return r;
  };
  parentPort.on('message', (seed) => {
    const b = one(seed, 0), u = one(seed, diff), d = {};
    for (const k in b) d[k] = u[k] - b[k];
    parentPort.postMessage({ b, d });
  });
}

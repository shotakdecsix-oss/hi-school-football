// 位置の価値 xt の実測（v27）。  node tools/xtfit.js [試合数=60] [最初の種=1] > 出力.json
//   毎秒、ボールを持っているチームの位置（攻める向きを+にした x・|y|）ごとに、得点率を数える（方式は下の MODE。既定 P=1）。
//   出力: 升ごとの 回数・持っているチームの得点（P=0 は相手の得点も）。升は x が NX 個（既定 20＝5.25m ずつ）・|y| が NY 個（既定 6＝YW 6m ずつ）
//   環境変数 NX NY YW P TP T。表にするのは tools/xttable.js（20×6 専用）。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { I, F_B, HL, dirOf } = await import(R + 'engine/consts.js');
const n = +process.argv[2] || 60, seed0 = +process.argv[3] || 1, T = +(process.env.T || 10) * 20;
const NX = +(process.env.NX || 20), NY = +(process.env.NY || 6), YW = +(process.env.YW || 6);
const bx = (fx) => Math.min(NX - 1, Math.max(0, Math.floor((fx + HL) / (2 * HL / NX)))), by = (fy) => Math.min(NY - 1, Math.floor(Math.abs(fy) / YW));
const cnt = new Float64Array(NX * NY), own = new Float64Array(NX * NY), opp = new Float64Array(NX * NY);
// 方式 P=1（既定）: 持っているチームが、その持ち方が相手に替わるまで（最長 TP 秒）に得点する割合（xT の定義に近い）。
// 方式 P=0: T 秒以内の（持っているチームの得点 − 相手の得点）。
const MODE = process.env.P === '0' ? 0 : 1, TP = +(process.env.TP || 30) * 20;
for (let s = 0; s < n; s++) {
  const m = createMatch(sampleInput(seed0 + s, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 }));
  const { N, F } = m; let act = []; const prevSc = [0, 0]; const samp = [], goals = [];
  while (stepMatch(m)) {
    const own0 = N[I.OWN] >= 0 ? m.team[N[I.OWN]] : -1;
    let g = -1; for (let k = 0; k < 2; k++) if (N[I.SCORE + k] > prevSc[k]) { prevSc[k] = N[I.SCORE + k]; g = k; goals.push([m.t, k]); }
    if (MODE === 1) {
      const rest = [];
      for (const a of act) {
        if (g >= 0) { if (g === a[1]) { own[a[2]]++; } continue; }
        if ((own0 >= 0 && own0 !== a[1]) || m.t - a[0] > TP) continue;
        rest.push(a);
      }
      act = rest;
    }
    if (m.t % 20 === 0 && N[I.OWN] >= 0 && N[I.SETP] === 0) { const k = own0, b = bx(F[F_B] * dirOf(N, k)) * NY + by(F[F_B + 1]); cnt[b]++; if (MODE === 1) act.push([m.t, k, b]); else samp.push([m.t, k, b]); }
  }
  if (MODE === 0) for (const [t, k, b] of samp) for (const [tg, kg] of goals) if (tg > t && tg <= t + T) { if (kg === k) own[b]++; else opp[b]++; }
}
console.log(JSON.stringify({ n, T: T / 20, NX, NY, cnt: Array.from(cnt), own: Array.from(own), opp: Array.from(opp) }));

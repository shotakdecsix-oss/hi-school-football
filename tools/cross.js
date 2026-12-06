// クロスの測定（v26）。  node tools/cross.js [試合数=30] [最初の種=1]   環境変数: TACH/TACA（指示）／ R（エンジンの場所）
// 出力（1チーム1試合）: クロス数・次に触った側（味方/相手/GK）・クロスから5秒以内のシュート・8秒以内の得点・コーナー・全体のシュートと得点
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const withCurve = (inp) => { if (process.env.CURVE) for (const t of inp.teams) for (const p of t.players) { p.foot = (p.slot ?? 0) % 3 === 0 ? -1 : 1; p.weak = 0.5; if (process.env.CURVE === '1') p.traits = (p.traits || []).slice(0, 3).concat(['curve']); } return inp; }; // 試験用: CURVE=1 全員に特性「カーブ」＋利き足（3人に1人が左）／CURVE=f 利き足だけ（E3-b）
const C = await import(R + 'engine/consts.js');
const { I, ST, ST_N, F_B, EV } = C;
const n = +process.argv[2] || 30, seed0 = +process.argv[3] || 1;
const parse = (s) => (s ? Object.fromEntries(s.split(',').map((x) => x.split('=')).map(([k, v]) => [k, +v])) : {});
const o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, homeTac: parse(process.env.TACH), awayTac: parse(process.env.TACA) };
const T = { n: 0, mate: 0, opp: 0, gk: 0, none: 0, sh5: 0, g8: 0, ck: 0, shots: 0, goals: 0, hd: 0, ot: 0, matches: n, dist: 0 };
for (let s = 0; s < n; s++) {
  const m = createMatch(withCurve(sampleInput(seed0 + s, o))); const { N, team, slot, F } = m;
  const prev = [0, 0], pend = []; let prevSh = [0, 0], prevG = [0, 0];
  while (stepMatch(m)) {
    for (let k = 0; k < 2; k++) {
      const c = N[I.ST + k * ST_N + ST.CRS];
      if (c > prev[k]) { prev[k] = c; pend.push({ t: m.t, k, done: false, sh: false, gl: false, kk: N[I.LAST] }); T.n++; }
      if (N[I.SHOTS + k] > prevSh[k]) { prevSh[k] = N[I.SHOTS + k]; for (const p of pend) if (p.k === k && m.t - p.t <= 100 && !p.sh) { p.sh = true; T.sh5++; } }
      if (N[I.SCORE + k] > prevG[k]) { prevG[k] = N[I.SCORE + k]; for (const p of pend) if (p.k === k && m.t - p.t <= 160 && !p.gl) { p.gl = true; T.g8++; } }
    }
    const q = N[I.LAST];
    for (const p of pend) {
      if (p.done || m.t <= p.t + 2) continue;
      if (q >= 0 && q !== p.kk && N[I.LAST] >= 0) { p.done = true; if (slot[q] === 0 && team[q] !== p.k) T.gk++; else if (team[q] === p.k) T.mate++; else T.opp++; }
      else if (m.t - p.t > 120) { p.done = true; T.none++; }
    }
  }
  for (let k = 0; k < 2; k++) { T.ck += N[I.ST + k * ST_N + ST.CORNER]; T.shots += N[I.SHOTS + k]; T.goals += N[I.SCORE + k]; T.ot += N[I.ST + k * ST_N + ST.OT]; }
}
const f = (x) => (x / n / 2).toFixed(2);
console.log(`試合${n} 1チーム1試合: クロス ${f(T.n)}  次に触った 味方 ${f(T.mate)} / 相手 ${f(T.opp)} / 相手GK ${f(T.gk)} / 誰も ${f(T.none)}   5秒以内のシュート ${f(T.sh5)}  8秒以内の得点 ${f(T.g8)}`);
console.log(`  コーナー ${f(T.ck)}（両チーム合計 ${(T.ck / n).toFixed(2)}）  シュート ${f(T.shots)}  得点 ${f(T.goals)}（両チーム合計 ${(T.goals / n).toFixed(2)}）  ワンタッチ ${f(T.ot)}`);

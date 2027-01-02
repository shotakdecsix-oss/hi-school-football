// コーナーキックの測定。  node tools/ck.js [試合数=100] [最初の種=1]
// 環境変数: CRS=値（両チーム全員の CRS・SET を置き換える）／ LNG=値 ／ CKS=short|cross（setp.ckStyle）／ APP=1 ／ R（エンジンの場所）
// 位置は、ゴール中央から「蹴る側を+」にした横ずれ u で分ける: ニア u>2 ／ 中央 -2〜2 ／ ファー u<-2。ショート = 地面のパス、または 16m 未満
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { stepBall } = await import(R + 'engine/ball.js');
const { I, F_B, EV, SP, HL, DT, BALL_R } = await import(R + 'engine/consts.js');
const { AB } = await import(R + 'engine/abil.js');
// APP=1: アプリの経路（sim/ の新規ゲーム → 練習試合の入力。序盤の高校の能力）
const app = !!process.env.APP;
let appInput = null;
if (app) {
  const { newGame } = await import(R + 'sim/state.js');
  const { baseSetup, prepareFriendly } = await import(R + 'sim/friendly.js');
  appInput = (seed) => { const s = newGame(seed); return prepareFriendly(s, baseSetup(s)).input; };
}
const n = +process.argv[2] || 100, seed0 = +process.argv[3] || 1;
const zone = (u) => (u > 2 ? 0 : u >= -2 ? 1 : 2), ZN = ['ニア', '中央', 'ファー', 'ショート', '他'];
const T = { xg: 0, nx: 0, on: 0, gx: 0, z: [0, 1, 2, 3, 4].map(() => [0, 0, 0]), ck: 0, aim: [0, 0, 0, 0, 0], ft: [0, 0, 0, 0, 0], ftw: [0, 0, 0, 0], sh: 0, g: 0, dist: 0, nd: 0, land: 0, side: [0, 0], zs: [0, 1, 2, 3, 4].map(() => [0, 0]), goals: 0, shots: 0, ftu: 0, nf: 0, lu: 0 };
for (let s = 0; s < n; s++) {
  const inp = app ? appInput(seed0 + s) : sampleInput(seed0 + s);
  for (const t of inp.teams) {
    for (const p of [...t.players, ...(t.bench || [])]) {
      if (process.env.CRS) p.ab[AB.CRS] = p.ab[AB.SET] = +process.env.CRS;
      if (process.env.LNG) p.ab[AB.LNG] = +process.env.LNG;
      if (process.env.VIS) p.ab[AB.VIS] = +process.env.VIS;
    }
    if (process.env.CKS) t.setp = { ckStyle: process.env.CKS };
  }
  const m = createMatch(inp); const { N, F, team, slot } = m;
  let li = 0, wait = null, fly = null; const live = [];
  const score = [0, 0], shots = [0, 0];
  while (stepMatch(m)) {
    for (; li < m.log.length; li++) { const e = m.log[li]; if (e[1] === EV.SHOT) for (const c of live) if (c.k === e[2] && e[0] - c.t <= 120 && !c.x) { c.x = true; T.xg += e[4]; T.nx++; } if (e[1] === EV.RESTART && e[2] === SP.CORNER) wait = { tk: e[3], t: m.t, sy: F[F_B + 1] > 0 ? 1 : -1, sx: F[F_B] > 0 ? 1 : -1 }; }
    for (let k = 0; k < 2; k++) {
      if (N[I.SHOTS + k] > shots[k]) for (const c of live) if (c.k === k && m.t - c.t <= 120 && !c.sh) { c.sh = true; T.sh++; T.zs[c.z][0]++; }
      if (N[I.SCORE + k] > score[k]) for (const c of live) if (c.k === k && m.t - c.t <= 160 && !c.g) { c.g = true; T.g++; T.zs[c.z][1]++; }
      shots[k] = N[I.SHOTS + k]; score[k] = N[I.SCORE + k];
    }
    if (wait && N[I.OWN] < 0 && N[I.LAST] === wait.tk && N[I.KICKT] >= wait.t) {
      const w = wait; wait = null;
      const B = Float64Array.from({ length: 10 }, (_, q) => F[F_B + q]), x0 = B[0], y0 = B[1], ground = B[5] < 1;
      let far = 0, high = false;
      for (let q = 0; q < 160; q++) { stepBall(B, 0, DT, false, false, null, m.kr, m.wd); if (B[2] > 2) high = true; if (high && B[2] <= 1.8) break; if (!high && q > 30) break; }
      far = Math.hypot(B[0] - x0, B[1] - y0);
      const u = B[1] * w.sy, short = ground || far < 14;
      const z = short ? 3 : HL - B[0] * w.sx > 16 || Math.abs(u) > 12 ? 4 : zone(u);
      T.ck++; T.aim[z]++; if (!short) { T.gx += HL - B[0] * w.sx; T.dist += far; T.nd++; T.lu += u; }
      T.side[w.sy > 0 ? 0 : 1]++;
      const c = { k: team[w.tk], t: m.t, z, sh: false, g: false }; live.push(c);
      fly = { ...w, z, short };
    } else if (fly && (N[I.LAST] !== fly.tk || N[I.PHASE] !== 0) && m.t > fly.t) {
      const q = N[I.LAST], u = F[F_B + 1] * fly.sy;
      if (N[I.LAST] !== fly.tk) {
        if (!fly.short) { T.ft[HL - F[F_B] * fly.sx > 18 || Math.abs(u) > 12 ? 4 : zone(u)]++; T.ftu += u; T.nf++; T.z[fly.z][slot[q] === 0 && team[q] !== team[fly.tk] ? 2 : team[q] === team[fly.tk] ? 0 : 1]++; T.ftw[slot[q] === 0 && team[q] !== team[fly.tk] ? 2 : team[q] === team[fly.tk] ? 0 : 1]++; }
      } else if (!fly.short) { T.ft[4]++; T.ftw[3]++; }
      fly = null;
    }
  }
  T.goals += N[I.SCORE] + N[I.SCORE + 1]; T.shots += N[I.SHOTS] + N[I.SHOTS + 1];
}
const pc = (a, d) => (100 * a / (d || 1)).toFixed(1) + '%';
const air = T.ck - T.aim[3];
console.log(`試合${n} CK ${T.ck}（1試合 ${(T.ck / n).toFixed(2)}・右/左 ${T.side[0]}/${T.side[1]}） 得点 ${(T.goals / n).toFixed(2)}/試合 シュート ${(T.shots / n).toFixed(1)}`);
console.log('  落下点: ' + ZN.map((z, i) => z + ' ' + pc(T.aim[i], T.ck)).join(' ') + `  浮き球の平均距離 ${(T.dist / (T.nd || 1)).toFixed(1)}m 平均u ${(T.lu / (T.nd || 1)).toFixed(2)}`);
console.log('  最初の接触(浮き球): ' + [0, 1, 2, 4].map((i) => ZN[i] + ' ' + pc(T.ft[i], air)).join(' ') + `  平均u ${(T.ftu / (T.nf || 1)).toFixed(2)}  味方/相手/GK/なし ${T.ftw.map((v) => pc(v, air)).join('/')}`);
console.log(`  落下点のゴールラインからの距離 ${(T.gx / (T.nd || 1)).toFixed(1)}m ／ 落下点別の最初の接触 味方/相手/GK: ` + ZN.slice(0, 3).map((z, i) => `${z} ${T.z[i].join('/')}`).join(' '));
console.log(`  CK 1本あたりの xG ${(T.xg / (T.ck || 1)).toFixed(4)}（シュート1本あたり ${(T.xg / (T.nx || 1)).toFixed(3)}）`);
console.log(`  CKから6秒以内のシュート ${pc(T.sh, T.ck)}  8秒以内の得点 ${pc(T.g, T.ck)}（${T.g}）  落下点別 シュート/得点 ` + ZN.map((z, i) => `${z} ${T.zs[i][0]}/${T.zs[i][1]}`).join(' '));

// GKと転がるボール（v42）。  node tools/gkloose.js [試合数=20] [最初の種=1]
// シュートでない自由なボール（持っている選手がいない・パスの受け手が決まっていない・シュートの飛行中でない・地面近く）が、自分のゴールから 32m 以内にあるとき、
//   GK が「取れる」（icT＝触れる時刻が予測の範囲にある）・「いちばん先に取れる」（ほかの全員より 0.15 秒以上早い）・「取りに出ていない」（役割が CHASE・RECV でない）ticks の数と、
//   取りに出ない場面（連続した場面）の数・そのあと最初にボールを持った側・持つまでの時間・場面の最初のボールの位置と GK の距離を出す。
//   ※ いちばん先に取れるのに取りに出ない場面が、SHO の指摘「転がってきたボールをじっと見ているだけ」にあたる。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const C = await import(R + 'engine/consts.js');
const { I, F_B, ACT, PHASE, HL, EV, dirOf } = C;
const n = +process.argv[2] || 20, seed0 = +process.argv[3] || 1, MARGIN = +(process.env.MARGIN || 0.15), ZONE = +(process.env.ZONE || 32);
const T = { loose: 0, reach: 0, first: 0, idle: 0, chase: 0 }, ep = [], gl = { own: 0, opp: 0 };
for (let s = 0; s < n; s++) {
  const m = createMatch(sampleInput(seed0 + s, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, percept: 1 })); const { N, F, px, py, icT, act, team } = m;
  const cur = [null, null];
  while (stepMatch(m)) {
    for (let k = 0; k < 2; k++) {
      const g = k * 11, dir = dirOf(N, k), gx = -dir * HL;
      const bx = F[F_B], by = F[F_B + 1], bz = F[F_B + 2], sp = Math.sqrt(F[F_B + 3] ** 2 + F[F_B + 4] ** 2);
      const loose = N[I.PHASE] === PHASE.LIVE && N[I.OWN] < 0 && N[I.RECV] < 0 && N[I.SHOTK] < 0 && bz < 1.5 && sp < 15 && Math.sqrt((bx - gx) ** 2 + by * by) < ZONE;
      let idle = false;
      if (loose) {
        T.loose++;
        if (icT[g] < 99) {
          T.reach++;
          let first = true; for (let i = 0; i < 22; i++) if (i !== g && icT[i] < icT[g] + MARGIN) { first = false; break; }
          if (first) { T.first++; if (act[g] === ACT.CHASE || act[g] === ACT.RECV) T.chase++; else { T.idle++; idle = true; } }
        }
      }
      if (idle && !cur[k]) cur[k] = { t0: m.t, d: Math.sqrt((bx - gx) ** 2 + by * by), gd: Math.sqrt((px[g] - bx) ** 2 + (py[g] - by) ** 2), sp, tt: icT[g], who: -1, tw: 0, k };
      if (cur[k]) {
        if (N[I.OWN] >= 0 && cur[k].who < 0) { cur[k].who = team[N[I.OWN]] === k ? (N[I.OWN] === g ? 2 : 1) : 0; cur[k].tw = (m.t - cur[k].t0) / 20; } // 2=GK 1=自チーム 0=相手
        if (cur[k].who >= 0 || m.t - cur[k].t0 > 160) { ep.push(cur[k]); cur[k] = null; }
      }
    }
  }
  for (const e of m.log) if (e[1] === EV.GOAL) gl.own++;
}
const mean = (a, f) => a.length ? a.reduce((x, e) => x + f(e), 0) / a.length : 0, pc = (x, y) => (y ? (100 * x / y).toFixed(0) : '-') + '%';
console.log(`試合 ${n}（シード ${seed0}〜）／ 1試合あたり（両GK合計）: 自由な球の ticks ${(T.loose / n).toFixed(0)}・GKが取れる ${(T.reach / n).toFixed(0)}・いちばん先に取れる ${(T.first / n).toFixed(0)}（うち取りに出た ${(T.chase / n).toFixed(0)}・出ない ${(T.idle / n).toFixed(0)}）`);
console.log(`取りに出ない場面 ${(ep.length / n).toFixed(2)} 回/試合・最初の球とGKの距離（ゴールから）平均 ${mean(ep, (e) => e.d).toFixed(1)}m・球とGKの距離 ${mean(ep, (e) => e.gd).toFixed(1)}m・球の速さ ${mean(ep, (e) => e.sp).toFixed(1)}m/s・GKが触れるまで予測 ${mean(ep, (e) => e.tt).toFixed(2)}s`);
console.log(`その後（8秒以内）最初に持った: GK ${pc(ep.filter((e) => e.who === 2).length, ep.length)}・自チーム ${pc(ep.filter((e) => e.who === 1).length, ep.length)}・相手 ${pc(ep.filter((e) => e.who === 0).length, ep.length)}・誰も持たない ${pc(ep.filter((e) => e.who < 0).length, ep.length)}（持つまで 平均 ${mean(ep.filter((e) => e.who >= 0), (e) => e.tw).toFixed(1)}s）`);

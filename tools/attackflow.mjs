// 攻めの流れの内訳（2026-12-20。レベル感 段A。エンジンは変えない）。
//   node tools/attackflow.mjs [試合数=40] [最初の種=1]   環境変数: J（並列数。既定 2）・R（エンジンの場所。/tmp の複製で K_LV_V 等を変えて測るとき）・AH/AA（能力。既定 10）・TACH/TACA・JSON=1
// 「攻撃試行」＝あるチームが最後に触った区間（相手が最後に触ってから、次に相手が触るまで。1秒未満は除く）。1チーム1試合あたりで出す。
//   前進 = 中盤を越えた／敵陣3分の1へ入った／ペナルティエリアへ入った → シュート → 決定機（参照xG≥0.25）→ 得点。PK は除く。
//   区間の終わり方（シュート・場外／反則／オフサイド・相手が触った＝ロスト）と、ロストした場所（自陣3分の1・中盤・敵陣3分の1）も出す。
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const R = process.env.R || new URL('../', import.meta.url).href;
const ME = fileURLToPath(import.meta.url);
const REF = [[2, 0.62], [4, 0.48], [6, 0.36], [8, 0.27], [11, 0.17], [14, 0.11], [16.5, 0.08], [20, 0.055], [25, 0.035], [30, 0.022], [40, 0.01]]; // tools/shots.js と同じ
function refXG(d, ang) {
  let p = REF[REF.length - 1][1];
  for (let i = 1; i < REF.length; i++) if (d <= REF[i][0]) { const [a, pa] = REF[i - 1], [b, pb] = REF[i]; p = d <= a ? pa : pa + (pb - pa) * (d - a) / (b - a); break; }
  const deg = ang * 180 / Math.PI; return p * Math.max(0.2, 1 - 0.011 * Math.max(0, deg - 5));
}
const KEYS = ['games', 'att', 'attDur', 'mid', 'third', 'box', 'shot', 'shotSp', 'big', 'goal', 'endShot', 'endOut', 'endLost', 'lostOwn', 'lostMid', 'lostFin', 'lostBox',
  'shots', 'bigShots', 'goals', 'xg', 'pas', 'pasOk', 'fwd', 'fwdOk', 'tkl', 'tklW', 'int', 'tch', 'boxTch', 'poss', 'gks', 'goalsAll'];
const zero = () => Object.fromEntries(KEYS.map((k) => [k, 0]));
async function part(n, s0) {
  const { createMatch, stepMatch } = await import(R + 'engine/match.js');
  const { sampleInput } = await import(R + 'engine/sample.js');
  const { enableStats, getStats } = await import(R + 'engine/stats.js');
  const { I, EV, HL, PA_D, PA_HW, F_B, dirOf } = await import(R + 'engine/consts.js');
  const parse = (s) => (s ? Object.fromEntries(s.split(',').map((x) => x.split('=')).map(([k, v]) => [k, +v])) : {});
  const o = { home: '4-4-2', away: '4-4-2', abilHome: +(process.env.AH || 10), abilAway: +(process.env.AA || 10), homeTac: parse(process.env.TACH), awayTac: parse(process.env.TACA) };
  globalThis.LVV = { t: +(process.env.LVT || 0), e: +(process.env.LVE || 1) }; // 試作の差し替え用（変種のエンジンだけが読む）
  const T = [zero(), zero()];
  for (let s = 0; s < n; s++) {
    const m = createMatch(sampleInput(s0 + s, o)); enableStats(m);
    const { N, F, team } = m;
    let li = 0, cur = null, last = -1;
    const close = (cause, nextT) => {
      if (!cur) return;
      const c = cur, tk = T[c.k]; cur = null;
      if (c.dur < 20) return; // 1秒未満（こぼれ球の触りなど）
      tk.att++; tk.attDur += c.dur / 20;
      if (c.mid) tk.mid++; if (c.third) tk.third++; if (c.box) tk.box++;
      if (c.shots > 0) { tk.shot++; tk.shots += c.shots; } if (c.big > 0) { tk.big++; tk.bigShots += c.big; } if (c.goals > 0) { tk.goal++; tk.goals += c.goals; }
      if (c.shots > 0) tk.endShot++; else if (c.out) tk.endOut++;
      else {
        tk.endLost++;
        const z = c.lastX < -HL / 3 ? 'lostOwn' : c.lastX < HL / 3 ? 'lostMid' : 'lostFin';
        tk[z]++;
      }
    };
    while (stepMatch(m)) {
      const t = m.t, q = N[I.LAST];
      if (q >= 0 && q !== last) {
        const k = team[q];
        if (!cur || cur.k !== k) {
          close('lost');
          cur = { k, t0: t, dur: 0, mid: false, third: false, box: false, box2: false, shots: 0, big: 0, goals: 0, lastX: -HL, out: false };
        }
      }
      last = q >= 0 ? q : last;
      if (cur) {
        const x = F[F_B] * dirOf(N, cur.k), y = F[F_B + 1]; cur.dur++; cur.lastX = x;
        if (x > 0) cur.mid = true; if (x > HL / 3) cur.third = true; if (x > HL - PA_D && Math.abs(y) < PA_HW) { cur.box = true; cur.box2 = true; }
      }
      for (; li < m.log.length; li++) {
        const e = m.log[li];
        if (e[1] === EV.SHOT && e[7] !== 2) {
          const k = e[2], x = e[5], y = e[6], gx = Math.sign(x || 1) * HL, d = Math.hypot(gx - x, y), ang = Math.atan2(Math.abs(y), Math.abs(gx - x));
          if (cur && cur.k === k) { cur.shots++; if (refXG(d, ang) >= 0.25) cur.big++; }
        } else if (e[1] === EV.GOAL && !e[5] && cur && cur.k === e[2]) cur.goals++;
        else if ((e[1] === EV.OUT || e[1] === EV.OFFSIDE || e[1] === EV.FOUL) && cur) cur.out = true;
      }
    }
    close('end');
    const st = getStats(m);
    for (let k = 0; k < 2; k++) {
      const a = st.teams[k].stats, tk = T[k];
      tk.pas += a.passes; tk.pasOk += a.passOk; tk.fwd += a.fwd; tk.fwdOk += a.fwdOk; tk.tkl += a.tkl; tk.tklW += a.tklW; tk.int += a.int; tk.tch += a.tch; tk.xg += a.xg; tk.poss += a.poss; tk.goalsAll += a.goals;
      tk.games++;
    }
  }
  return T;
}
if (process.argv[2] === '--worker') {
  process.on('message', async (msg) => { const T = await part(msg.n, msg.s0); process.send(T); process.exit(0); });
} else if (import.meta.url === new URL('file://' + process.argv[1]).href) {
  const n = +(process.argv[2] || 40), s0 = +(process.argv[3] || 1), J = +(process.env.J || 2);
  const per = Math.ceil(n / J), jobs = [];
  for (let j = 0; j < J; j++) {
    const a = j * per, b = Math.min(n, a + per); if (a >= b) break;
    jobs.push(new Promise((res) => { const c = fork(ME, ['--worker']); c.on('message', res); c.send({ n: b - a, s0: s0 + a }); }));
  }
  const parts = await Promise.all(jobs), A = zero();
  for (const P of parts) for (const k of [0, 1]) for (const key of KEYS) A[key] += P[k][key];
  const G = A.games, f = (x, d = 2) => +(x / G).toFixed(d), r = (x, y) => (y ? +(x / y).toFixed(3) : 0);
  const out = {
    teamGames: G, 攻撃試行: f(A.att, 1), 平均秒: r(A.attDur, A.att), 中盤越え: f(A.mid, 1), 敵陣3分の1: f(A.third, 1), エリア進入: f(A.box, 1), シュートに至った: f(A.shot, 1),
    シュート本数: f(A.shots), 決定機: f(A.bigShots), 得点: f(A.goals), 合計得点_両チーム: +(2 * A.goalsAll / G).toFixed(2),
    率: { 中盤越え: r(A.mid, A.att), 敵陣3分の1: r(A.third, A.att), エリア進入: r(A.box, A.att), シュート: r(A.shot, A.att), 三分の一から進入: r(A.box, A.third), 三分の一からシュート: r(A.shot, A.third), シュートあたり決定機: r(A.bigShots, A.shots), シュートあたり得点: r(A.goals, A.shots) },
    終わり方: { シュート: f(A.endShot, 1), 場外反則: f(A.endOut, 1), ロスト: f(A.endLost, 1), ロスト_自陣: f(A.lostOwn, 1), ロスト_中盤: f(A.lostMid, 1), ロスト_敵陣: f(A.lostFin, 1) },
    付随: { パス: f(A.pas, 0), 成功率: r(A.pasOk, A.pas), 前進パス: f(A.fwd, 0), 前進成功率: r(A.fwdOk, A.fwd), タックル: f(A.tkl, 1), タックル成功率: r(A.tklW, A.tkl), インターセプト: f(A.int, 1), xG: f(A.xg), 保持率: r(A.poss, G) },
  };
  console.log(JSON.stringify(out, null, 1));
}

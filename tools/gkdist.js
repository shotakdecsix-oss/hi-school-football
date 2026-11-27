// GKの配球の測定（v47）。  node tools/gkdist.js [試合数=60] [最初の種=1]
// GKがボールを持って蹴った（味方のパスを受けたあと＝プレー中・ゴールキック別）ごとに: ①行き先の横（直前に自分へ出した味方と同じ側／逆側／中央）②GKへ折り返して往復（直前の出し手へ返す）
// ③ロング（目標が 26m 超か目標なし）の割合 ④蹴ってから 6 秒以内に相手が最初に触れた（ロスト）・そのあと 10 秒以内の相手のシュート。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const C = await import(R + 'engine/consts.js');
const { I, PHASE, SP, EV } = C;
const n = +process.argv[2] || 60, s0 = +process.argv[3] || 1;
const T = { gk: 0, gkick: 0, longP: 0, longG: 0, same: 0, opp: 0, cen: 0, back: 0, lost: 0, lostShot: 0, shortN: 0, unk: 0, sh: 0, g: 0 };
for (let s = s0; s < s0 + n; s++) {
  const m = createMatch(sampleInput(s, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, percept: 1 })); const { N, px, py } = m;
  const prev = [-1, -1], prevY = [0, 0]; let lastT1T = [N[I.T1T], N[I.T1T + 1]], pend = null, prevRecv = -9, prevKick = -9, shots = 0;
  let spPrev = 0;
  while (stepMatch(m)) {
    const spNow = spPrev; spPrev = N[I.SETP];
    const t1 = [N[I.T1T], N[I.T1T + 1]], touched = [t1[0] !== lastT1T[0], t1[1] !== lastT1T[1]]; lastT1T = t1;
    if (N[I.PHASE] !== PHASE.LIVE) { pend = null; continue; }
    for (let k = 0; k < 2; k++) {
      if (!touched[k]) continue;
      const p = N[I.T1 + k];
      if (pend && pend.k !== k && m.t - pend.t <= 120) { T.lost++; pend.lostT = m.t; pend.lost = true; T.lostPend = pend; }
      if (p === k * 11 && N[I.RECV] !== -9 && N[I.PASSK] === k && N[I.RECV] >= 0 && false) { /* 未使用 */ }
      if (p === k * 11) { // GKが触れた（受けた or 蹴った）
        // 蹴った＝球が速く出ている
        const sp = Math.sqrt(m.F[C.F_B + 3] ** 2 + m.F[C.F_B + 4] ** 2);
        if (sp > 6 && N[I.OWN] < 0) {
          const j = N[I.RECV], sgk = spNow === SP.GKICK;
          T.gk++; if (sgk) T.gkick++;
          const long = j < 0 || m.F[C.F_B + 5] > 2.5 || Math.hypot(px[j] - px[p], py[j] - py[p]) > 26; if (long) { T.longP++; if (sgk) T.longG++; }
          else {
            T.shortN++; const y = py[j], ref = prev[k];
            if (ref >= 0 && prev[k] !== p) { const side = Math.abs(prevY[k]) < 6 ? 0 : Math.sign(prevY[k]); const ts = Math.abs(y) < 6 ? 0 : Math.sign(y); if (j === ref) T.back++; if (ts === 0) T.cen++; else if (side !== 0 && ts === side) T.same++; else if (side !== 0 && ts !== side) T.opp++; else T.unk++; } else T.unk++;
          }
          pend = { k, t: m.t, lost: false };
        }
      } else if (N[I.PASSK] === k) { prev[k] = p; prevY[k] = py[p]; }
      if (!(p === k * 11)) { prev[k] = p; prevY[k] = py[p]; }
    }
    if (pend && pend.lost && m.t - pend.lostT <= 200) { /* 被シュートは下で数える */ }
  }
  for (const e of m.log) { if (e[1] === EV.SHOT) T.sh++; if (e[1] === EV.GOAL) T.g++; }
}
const pc = (a, b) => (b ? (100 * a / b).toFixed(0) : '-') + '%';
console.log(`試合 ${n}（シード ${s0}〜）／ 1試合あたり: GKのキック ${(T.gk / n).toFixed(1)}（ゴールキック ${(T.gkick / n).toFixed(1)}）・ロング ${pc(T.longP, T.gk)}（ゴールキックから ${pc(T.longG, T.gkick)}・プレー中 ${pc(T.longP - T.longG, T.gk - T.gkick)}）`);
console.log(`短いキックの行き先（直前に自分へ出した味方との比較）: 同じ側 ${T.same} 逆側 ${T.opp} 中央 ${T.cen} 不明 ${T.unk}／同じ側の割合（同＋逆の中） ${pc(T.same, T.same + T.opp)}・出し手へ折り返し ${pc(T.back, T.shortN)}`);
console.log(`ロスト（蹴ってから6秒以内に相手が最初に触れた）1試合 ${(T.lost / n).toFixed(1)}／シュート 全体 ${(T.sh / n).toFixed(1)}・得点 ${(T.g / n).toFixed(2)}`);

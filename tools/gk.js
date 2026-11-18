// GKの配球・バックパス・寄せられ方の測定（v24）。  node tools/gk.js [試合数=20] [最初の種=1]
//   環境変数: TACH=line=1,pressZone=1,pressPower=1,onLose=1（チーム0=家に指示。高プレス側）／ GKT=1（チーム1のGKだけ数える。高プレスに寄せられる側）／ GKD=12（チーム0のGKの配球能力の実効値を差し替える）
// 出力: GKの蹴り（短いパス・浮き球・距離）・GKがボールを取る回数（味方のパスから＝足で受けた分）・GKが持つ秒と相手が5m以内の秒・蹴ったあと8秒以内の被シュート
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const C = await import(R + 'engine/consts.js');
const { I, F_B, F_PASS, dirOf, SP } = C;
const n = +process.argv[2] || 20, seed0 = +process.argv[3] || 1, TF = process.env.GKT === undefined ? -1 : +process.env.GKT, DIV = TF < 0 ? 2 : 1;
const HP = process.env.TACH ? Object.fromEntries(process.env.TACH.split(',').map((x) => x.split('=')).map(([k, v]) => [k, +v])) : {};
const o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: undefined, homeTac: HP, awayTac: {}, percept: 1 };
const O = { lob: { n: 0, keep: 0, shots: 0 }, sh: { n: 0, keep: 0, shots: 0 }, glob: { n: 0, keep: 0, shots: 0 }, gsh: { n: 0, keep: 0, shots: 0 } };
const S = { kicks: 0, goalk: 0, play: 0, short: 0, mid: 0, lob: 0, nonpass: 0, d: [], catchMate: 0, catchOpp: 0, catchShot: 0, ownTicks: 0, closeTicks: 0, close4: 0, lostAfter: 0, shotAfter: 0, goalAfter: 0, gkOwn: 0 };
for (let s = 0; s < n; s++) {
  const m = createMatch(sampleInput(seed0 + s, o)); const { N, F, px, py, team, slot } = m; if (process.env.GKD) { const AB = (await import(R + 'engine/abil.js')).AB, NAB = (await import(R + 'engine/abil.js')).NAB; m.ab[0 * NAB + AB.GKD] = +process.env.GKD; }
  let prevOwn = -1, prevPK = -1, prevSetp = 0, prevKT = -1; const pend = [];
  while (stepMatch(m)) {
    const own = N[I.OWN];
    if (own >= 0 && slot[own] === 0 && (TF < 0 || team[own] === TF)) { // GK が持っている
      S.ownTicks++;
      let c = 0; for (let q = (1 - team[own]) * 11 + 1; q < (1 - team[own]) * 11 + 11; q++) { const d = Math.hypot(px[q] - px[own], py[q] - py[own]); if (d < 5) c = 1; }
      S.closeTicks += c;
    }
    if (own >= 0 && own !== prevOwn && slot[own] === 0) { // GK がボールを取った
      if (prevPK === team[own]) S.catchMate++; else if (N[I.SHOTK] === 1 - team[own] || (m.t - N[I.SHOTT] < 100)) S.catchShot++; else S.catchOpp++;
    }
    const kt = N[I.KICKT], last = N[I.LAST];
    if (kt !== prevKT && last >= 0 && slot[last] === 0 && own < 0 && prevOwn === last) { // GK が蹴った
      if (TF >= 0 && team[last] !== TF) { prevKT = kt; continue; } S.kicks++; const gsp = prevSetp === SP.GKICK; if (gsp) S.goalk++; else S.play++;
      const vz = F[F_B + 5];
      if (N[I.PASSK] >= 0) { const d = Math.hypot(F[F_PASS] - px[last], F[F_PASS + 1] - py[last]); S.d.push(d); if (vz > 2) S.lob++; else if (d <= 26) S.short++; else S.mid++; }
      else S.nonpass++;
      pend.push({ t: m.t, k: team[last], lob: vz > 2 ? 1 : 0, gsp: gsp ? 1 : 0, sh0: N[I.SHOTS + 1 - team[last]], next: -1, done: 0 });
    }
    for (const p of pend) { if (p.done) continue; if (p.next < 0 && own >= 0 && m.t > p.t + 1) p.next = team[own]; if (m.t - p.t >= 160) { p.done = 1; const c = p.lob ? O.lob : O.sh; c.n++; if (p.next === p.k) c.keep++; c.shots += N[I.SHOTS + 1 - p.k] - p.sh0; if (p.gsp) { const g = p.lob ? O.glob : O.gsh; g.n++; if (p.next === p.k) g.keep++; g.shots += N[I.SHOTS + 1 - p.k] - p.sh0; } } }
    prevOwn = own; prevPK = N[I.RECV] >= 0 ? N[I.PASSK] : -1; prevSetp = N[I.SETP]; prevKT = kt;
  }
}
S.d.sort((a, b) => a - b); const med = S.d.length ? S.d[S.d.length >> 1] : 0;
const pm = (x) => (x / n / DIV).toFixed(2);
console.log(`n=${n} 1チーム1試合: GKの蹴り ${pm(S.kicks)}（ゴールキック ${pm(S.goalk)}・プレー中 ${pm(S.play)}）  パス: 短(≤26m地面) ${pm(S.short)} 中長(地面>26m) ${pm(S.mid)} 浮き球 ${pm(S.lob)}  パス以外 ${pm(S.nonpass)}  距離の中央値 ${med.toFixed(1)}m`);
console.log(`  GKがボールを取る回数/チーム試合: 味方のパスから ${pm(S.catchMate)}  相手のパスなどから ${pm(S.catchOpp)}  シュートから ${pm(S.catchShot)}`);
console.log(`  GK保持の秒/チーム試合 ${(S.ownTicks * 0.05 / n / DIV).toFixed(1)}  うち相手が5m以内にいる ${(S.closeTicks * 0.05 / n / DIV).toFixed(1)}`);

const f = (c) => `${c.n}本 味方が次に持つ ${(100 * c.keep / Math.max(1, c.n)).toFixed(0)}%  8秒以内の被シュート/100本 ${(100 * c.shots / Math.max(1, c.n)).toFixed(0)}`;
console.log('  短い: ' + f(O.sh) + ' ／ 浮き球: ' + f(O.lob)); console.log('  ゴールキックだけ 短い: ' + f(O.gsh) + ' ／ 浮き球: ' + f(O.glob));

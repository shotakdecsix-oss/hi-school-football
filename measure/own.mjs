// 自陣（ゴールラインから35m以内）の DF・GK のパス失敗（両チーム合計・1試合あたり）。能力 6/10/14 × 48試合
const R = process.cwd() + '/';
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { I, HL } = await import(R + 'engine/consts.js');
for (const ab of [6, 10, 14]) {
  let fail = 0, all = 0; const N = 48;
  for (let seed = 1; seed <= N; seed++) {
    const m = createMatch(sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: ab, abilAway: ab }));
    let recv = -1, from = -1;
    while (stepMatch(m)) {
      const rv = m.N[I.RECV];
      if (from >= 0 && m.N[I.PASSK] < 0) { all++; if (m.team[m.N[I.LAST]] !== m.team[from]) fail++; from = -1; }
      if (rv >= 0 && rv !== recv && m.N[I.PASSK] >= 0) {
        const f = m.N[I.LAST], k = m.team[f], dir = m.px[k * 11] < 0 ? 1 : -1;
        from = f % 11 <= 4 && m.team[rv] === k && m.px[f] * dir < 35 - HL ? f : -1;
      }
      recv = rv;
    }
  }
  console.log(`能力${ab} 自陣DF・GKのパス ${(all / N).toFixed(1)} 本・失敗 ${(fail / N).toFixed(1)}`);
}

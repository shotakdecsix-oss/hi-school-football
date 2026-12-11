// 役割別の対比: 「その能力が高い選手を1人だけ、そのポジションに入れたとき」の変化を、同じ種の対（基準・上げた版）で測る。
//   node tools/rolecon.js N 能力名[,能力名] 差 役割 [seed0] [陣形]   例: node tools/rolecon.js 200 STR 6 CB
//   役割: CB・SB・DM・CM・WG・CF（4-3-3 の席。CB=2 SB=1 CM=5 DM=6 WG=8 CF=9）。両チームとも 4-3-3。チーム0の1人だけに +差。
//   出すもの: その選手の個人の数字（空中の競り合い・勝ち・タックル・奪った・奪われた・倒された・触った数・パス成功率）と、チームの得点差・勝ち点の差。
//   各値は「上げた版 − 基準」の対の差の平均 ±SE（同じ種なので、試合のばらつきの一部が打ち消し合う。途中から展開は分かれる）。
//   一律に全員を動かす回帰（sens.js）が薄める「特定のポジションでだけ効く能力」を見るための道具。結果には影響しない（測るだけ）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const SLOT = { CB: 2, SB: 1, CM: 5, DM: 6, WG: 8, CF: 9 };
if (isMainThread) {
  const N = +process.argv[2], names = process.argv[3].split(','), diff = +process.argv[4], role = process.argv[5], s0 = +(process.argv[6] || 1), form = process.argv[7] || '4-3-3';
  if (!(role in SLOT)) { console.log('役割は ' + Object.keys(SLOT).join(' / ')); process.exit(2); }
  const res = []; let next = 0, alive = 2;
  const ws = [0, 1].map(() => new Worker(new URL(import.meta.url), { workerData: { names, diff, slot: SLOT[role], form } }));
  for (const w of ws) { const give = () => { if (next < N) w.postMessage(s0 + next++); else { w.terminate(); if (--alive === 0) done(); } }; w.on('message', (r) => { res.push(r); give(); }); give(); }
  function done() {
    const n = res.length, K = Object.keys(res[0].d);
    const mean = (f) => res.reduce((a, r) => a + f(r), 0) / n, se = (f) => { const mu = mean(f); return Math.sqrt(res.reduce((a, r) => a + (f(r) - mu) ** 2, 0) / (n - 1) / n); };
    console.log(names.join('+') + ' +' + diff + ' を ' + role + '（席 ' + SLOT[role] + '）の1人だけ  n=' + n + '対  種 ' + s0 + '〜');
    console.log('  項目        基準の平均  差（上げた−基準）±SE');
    for (const k of K) console.log('  ' + k.padEnd(10), mean((r) => r.b[k]).toFixed(3).padStart(8), '  ' + mean((r) => r.d[k]).toFixed(3) + ' ±' + se((r) => r.d[k]).toFixed(3));
  }
} else {
  const { createMatch, run } = await import(new URL('../engine/match.js', import.meta.url).href);
  const { sampleInput } = await import(new URL('../engine/sample.js', import.meta.url).href);
  const { RULES } = await import(new URL('../data/rules.js', import.meta.url).href);
  const { AB } = await import(new URL('../engine/abil.js', import.meta.url).href);
  const { enableStats, getStats } = await import(new URL('../engine/stats.js', import.meta.url).href);
  const { names, diff, slot, form } = workerData;
  const pt = (a, b) => (a > b ? 3 : a === b ? 1 : 0);
  const one = (seed, up) => {
    const inp = sampleInput(seed, { rules: { ...RULES.league }, home: form, away: form });
    if (up) { const p = inp.teams[0].players[slot]; for (const nm of names) p.ab[AB[nm]] = Math.min(20, Math.max(1, p.ab[AB[nm]] + diff)); }
    const m = createMatch(inp); enableStats(m); run(m);
    const S = getStats(m), P = S.teams[0].players[slot], g0 = S.teams[0].stats.goals, g1 = S.teams[1].stats.goals;
    return { air: P.air, airW: P.airW, 'airW%': P.air > 0 ? 100 * P.airW / P.air : 0, tkl: P.tkl, tklW: P.tklW, disp: P.disp, int: P.int, fouled: P.fouled, fouls: P.fouls, tch: P.tch, 'pas%': P.pas > 0 ? 100 * P.pasOk / P.pas : 0, shots: P.shots, goals: P.goals, gd: g0 - g1, pts: pt(g0, g1) };
  };
  parentPort.on('message', (seed) => {
    const b = one(seed, false), u = one(seed, true), d = {};
    for (const k in b) d[k] = u[k] - b[k];
    parentPort.postMessage({ b, d });
  });
}

// 直接フリーキックの測定台（v41）。  node tools/fklab.js [集める試合数=30] [1つのFKの再生回数=30] [最初の種=1]   環境変数: R（エンジンの場所）
// 90分の試合を回して、直接FK（PK を除く。ゴールまで 40m 以内）が決まった瞬間の状態を保存し、そのFKを乱数の種だけ変えて何度も（約20秒ぶん）再生する。
// 1つのFKあたり 15 ms ほどなので、距離ごとの本数（シュートを選ぶ割合・枠内・得点率）を、試合を回すより桁違いに早く、十分な数で測れる。
// 出力: 距離の帯ごとに、FK の数・撃った割合・撃ったうちの 得点・止められた・外れ・他。tools/fk.js（試合全体の集計）と同じ判定。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch, restore } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const C = await import(R + 'engine/consts.js');
const { I, EV, HL, dirOf } = C;
const n = +process.argv[2] || 30, reps = +process.argv[3] || 30, seed0 = +process.argv[4] || 1;
const o = { home: '4-4-2', away: '4-4-2', abilHome: +(process.env.ABH || 10), abilAway: +(process.env.ABA || 10) };
const BINS = [[0, 16], [16, 20], [20, 25], [25, 30], [30, 35], [35, 40]];
const snaps = [];
for (let s = 0; s < n; s++) { // 集める
  const m = createMatch(sampleInput(seed0 + s, o)); let li = 0;
  while (stepMatch(m)) {
    for (; li < m.log.length; li++) {
      const e = m.log[li];
      if (e[1] !== EV.FOUL || e[7]) continue;
      const rteam = 1 - e[2], dr = dirOf(m.N, rteam), dist = Math.hypot(HL - e[5] * dr, e[6]);
      if (dist < 40 && m.N[I.SETP] === C.SP.DFK) snaps.push({ dist, k: rteam, s: { t: m.t, F: m.F.slice(), N: m.N.slice(), log: [] }, s0: seed0 + s });
    }
  }
}
const base = createMatch(sampleInput(seed0, o));
const rows = BINS.map(([a, b]) => ({ a, b, fk: 0, shot: 0, goal: 0, save: 0, miss: 0, other: 0 }));
for (const sn of snaps) {
  const row = rows.find((r) => sn.dist >= r.a && sn.dist < r.b);
  for (let r = 0; r < reps; r++) {
    const m = createMatch(sampleInput(sn.s0, o)); restore(m, sn.s); m.seed = (sn.s0 * 7919 + r * 104729 + 12345) | 0; m.log = [];
    const t0 = m.t; let li = 0, shot = -1, res = '';
    while (m.t - t0 < 420 && stepMatch(m)) {
      for (; li < m.log.length; li++) {
        const e = m.log[li];
        if (e[1] === EV.SHOT && e[7] === 1 && e[2] === sn.k && shot < 0) shot = e[0];
        else if (shot >= 0 && !res && e[0] - shot <= 160) {
          if (e[1] === EV.GOAL && e[2] === sn.k) res = 'goal';
          else if (e[1] === EV.SAVE && e[2] === 1 - sn.k) res = 'save';
          else if (e[1] === EV.MISS && e[2] === sn.k) res = 'miss';
        }
      }
      if (res) break;
    }
    row.fk++;
    if (shot >= 0) { row.shot++; row[res || 'other']++; }
  }
}
const f = (x, d = 1) => x.toFixed(d);
const tot = rows.reduce((a, r) => ({ fk: a.fk + r.fk, shot: a.shot + r.shot, goal: a.goal + r.goal, save: a.save + r.save, miss: a.miss + r.miss, other: a.other + r.other }), { fk: 0, shot: 0, goal: 0, save: 0, miss: 0, other: 0 });
console.log(`FK の場面 ${snaps.length}（${n}試合から。1試合 ${f(snaps.length / n, 2)}）× 再生 ${reps}回`);
console.log('距離(m)    場面  撃った割合  得点/撃った  枠内（得点+止められた）/撃った  外れ  他');
for (const r of rows) if (r.fk) console.log(`${String(r.a).padStart(3)}〜${String(r.b).padEnd(4)} ${String(r.fk / reps).padStart(5)}  ${f((100 * r.shot) / r.fk, 0).padStart(6)}%   ${r.shot ? f((100 * r.goal) / r.shot).padStart(6) + '%' : '     -'}   ${r.shot ? f((100 * (r.goal + r.save)) / r.shot, 0).padStart(5) + '%' : '    -'}   ${r.shot ? f((100 * r.miss) / r.shot, 0).padStart(4) + '%' : '   -'}  ${r.shot ? f((100 * r.other) / r.shot, 0).padStart(3) + '%' : '  -'}`);
console.log(`全体      ${String(tot.fk / reps).padStart(5)}  ${f((100 * tot.shot) / tot.fk, 0).padStart(6)}%   ${tot.shot ? f((100 * tot.goal) / tot.shot) + '%' : '-'}   1試合あたり 撃った ${f((tot.shot / reps) / n, 2)} 本・得点 ${f((tot.goal / reps) / n, 3)}（このFKの場面に限る。両チーム合計）`);

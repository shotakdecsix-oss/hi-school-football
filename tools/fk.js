// 直接フリーキックの測定（v41）。  node tools/fk.js [試合数=60] [最初の種=1]   環境変数: R（エンジンの場所）
// 直接FK（PK を除く）ごとに、ゴールまでの距離・角度、シュートを選んだか、結果（得点・GKが止めた・外れ・他）を集計する。
// ゴールまでの距離 = ボールからゴール中央までの直線（m）。角度 = ゴール中央から見て、ゴールライン上の直線からのずれ（0=正面・90=ゴールラインの真横）。
// 判定: FK の再開（EV.FOUL のあと）から 400 tick（20秒）以内に、蹴ったチームの EV.SHOT（種類 1=直接FK）が出たらシュート。
//       結果は、そのシュートから 160 tick（8秒）以内の EV.GOAL（得点）・EV.SAVE（GKが止めた）・EV.MISS（外れ）。どれも無ければ「他」（ポスト・ブロック・GKが保持 など）。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const withCurve = (inp) => { if (process.env.CURVE) for (const t of inp.teams) for (const p of t.players) { p.foot = (p.slot ?? 0) % 3 === 0 ? -1 : 1; p.weak = 0.5; if (process.env.CURVE === '1') p.traits = (p.traits || []).slice(0, 3).concat(['curve']); } return inp; }; // 試験用: CURVE=1 全員に特性「カーブ」＋利き足（3人に1人が左）／CURVE=f 利き足だけ（E3-b）
const C = await import(R + 'engine/consts.js');
const { I, EV, HL, dirOf } = C;
const n = +process.argv[2] || 60, seed0 = +process.argv[3] || 1;
const parse = (s) => (s ? Object.fromEntries(s.split(',').map((x) => x.split('=')).map(([k, v]) => [k, +v])) : {});
const o = { home: '4-4-2', away: '4-4-2', abilHome: +(process.env.ABH || 10), abilAway: +(process.env.ABA || 10), homeTac: parse(process.env.TACH), awayTac: parse(process.env.TACA) };
const BINS = [[0, 16], [16, 20], [20, 25], [25, 30], [30, 35], [35, 45], [45, 120]];
const rows = BINS.map(([a, b]) => ({ a, b, n: 0, shot: 0, goal: 0, save: 0, miss: 0, other: 0, ang: 0 }));
let total = 0, goals = 0, matches = 0, pk = 0, all = { n: 0, shot: 0, goal: 0, save: 0, miss: 0, other: 0 };
for (let s = 0; s < n; s++) {
  const m = createMatch(withCurve(sampleInput(seed0 + s, o))); matches++;
  let li = 0; const pend = []; // {t, row, shot:null|t}
  while (stepMatch(m)) {
    for (; li < m.log.length; li++) {
      const e = m.log[li];
      if (e[1] === EV.GOAL) goals++;
      if (e[1] === EV.FOUL) {
        if (e[7]) { pk++; continue; }
        const rteam = 1 - e[2], dr = dirOf(m.N, rteam), rx = e[5], ry = e[6], dgx = HL - rx * dr, dist = Math.hypot(dgx, ry);
        const row = rows.find((r) => dist >= r.a && dist < r.b);
        row.n++; row.ang += Math.atan2(Math.abs(ry), Math.max(dgx, 0.1)) * 180 / Math.PI; all.n++; total++;
        pend.push({ t: e[0], k: rteam, row, shot: -1, res: '' });
      } else if (e[1] === EV.SHOT && e[7] === 1) {
        for (const p of pend) if (p.shot < 0 && p.k === e[2] && e[0] - p.t <= 400) { p.shot = e[0]; p.row.shot++; all.shot++; break; }
      } else if (e[1] === EV.GOAL || e[1] === EV.SAVE || e[1] === EV.MISS) { // GOAL=得点した側・SAVE=止めたGKの側・MISS=撃った側
        const key = e[1] === EV.GOAL ? 'goal' : e[1] === EV.SAVE ? 'save' : 'miss', shooter = key === 'save' ? 1 - e[2] : e[2];
        for (const p of pend) if (p.shot >= 0 && !p.res && p.k === shooter && e[0] - p.shot <= 160) { p.res = key; p.row[key]++; all[key]++; break; }
      }
    }
  }
  for (const p of pend) if (p.shot >= 0 && !p.res) { p.row.other++; all.other++; }
}
const f = (x, d = 2) => x.toFixed(d);
console.log(`試合${matches}  直接FK ${total}本（1試合 ${f(total / matches)}・両チーム合計）  PK ${f(pk / matches)}  得点 ${f(goals / matches)}（両チーム合計）`);
console.log('距離(m)      本数  角度   シュートを選んだ割合  得点/シュート  止められた  外れ  他');
for (const r of rows) {
  if (!r.n) continue;
  console.log(`${String(r.a).padStart(3)}〜${String(r.b).padEnd(4)} ${String(r.n).padStart(6)}  ${f(r.ang / r.n, 0).padStart(3)}°  ${f((100 * r.shot) / r.n, 0).padStart(5)}%（${String(r.shot).padStart(3)}）     ${r.shot ? f((100 * r.goal) / r.shot, 1).padStart(5) + '%' : '    -'}  ${String(r.save).padStart(8)}  ${String(r.miss).padStart(5)}  ${String(r.other).padStart(3)}`);
}
console.log(`全体  ${String(all.n).padStart(6)}        ${f((100 * all.shot) / Math.max(1, all.n), 0).padStart(5)}%（${all.shot}）  得点 ${all.goal}（${all.shot ? f((100 * all.goal) / all.shot, 1) : '-'}%・FK全体の ${f((100 * all.goal) / Math.max(1, all.n), 1)}%）  止められた ${all.save}  外れ ${all.miss}  他 ${all.other}`);
console.log(`  直接FKからの得点 1試合 ${f(all.goal / matches, 3)}（得点全体の ${f((100 * all.goal) / Math.max(1, goals), 1)}%）`);

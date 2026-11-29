// 終盤の戦い方の測定台。  node tools/lategame.js [場面=lead|tie|trail] [場面数=40] [再生回数=6] [最初の種=1]
// 環境変数: MIN（状態を取る分=75）、PRESETS（例 stay,closing,power）、P_<id>（その戦い方の patch を JSON で上書き。例 P_closing='{"risk":-0.9}'）、R（エンジンの場所）
// 90分の試合を回して MIN 分に点差が場面（lead=自チームが1点リード・tie=同点・trail=1点ビハインド）の状態を保存し、同じ状態から、
// 戦い方（指示の重ね）だけ変えて、乱数の種を変えて何度も最後まで再生する。同じ（場面・種）は戦い方どうしで同じ種＝組にして比べる。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch, restore, setTactics } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { normTactics } = await import(R + 'data/tactics.js');
const { LATE_GAME } = await import(R + 'data/lateGame.js');
const { I, EV, F_STA } = await import(R + 'engine/consts.js');
const scen = process.argv[2] || 'lead', nS = +process.argv[3] || 40, reps = +process.argv[4] || 6, seed0 = +process.argv[5] || 1;
const MIN = +(process.env.MIN || 75), T0 = MIN * 60 * 20;
const ids = (process.env.PRESETS || 'stay,closing,power').split(',');
const patch = id => process.env['P_' + id] ? JSON.parse(process.env['P_' + id]) : LATE_GAME.find(x => x.id === id).tacticsPatch;
const o = { home: '4-4-2', away: '4-4-2' };
// 状態の集め（MIN 分の点差で lead/tie/trail に振り分ける）。集めた状態は /tmp にキャッシュし、同じ引数なら使い回す。
import fs from 'node:fs';
const cache = `/tmp/lategame_${MIN}_${seed0}_${nS}.json`;
let pool;
if (fs.existsSync(cache)) pool = JSON.parse(fs.readFileSync(cache, 'utf8'));
else {
  pool = { lead: [], tie: [], trail: [] };
  const full = () => Object.values(pool).every(a => a.length >= nS);
  for (let s = seed0; !full() && s < seed0 + 6000; s++) {
    const m = createMatch(sampleInput(s, o));
    while (m.t < T0 && stepMatch(m));
    if (m.t < T0) continue;
    const d = m.N[I.SCORE] - m.N[I.SCORE + 1], key = d === 0 ? 'tie' : Math.abs(d) === 1 ? (pool.lead.length <= pool.trail.length ? 'lead' : 'trail') : null;
    if (!key || pool[key].length >= nS) continue;
    const k = key === 'tie' ? pool.tie.length % 2 : key === 'lead' ? (d > 0 ? 0 : 1) : (d > 0 ? 1 : 0); // 戦い方を使うチーム
    pool[key].push({ s, k, snap: { t: m.t, F: Array.from(m.F), N: Array.from(m.N), log: m.log.map(e => e.slice()) } });
  }
  fs.writeFileSync(cache, JSON.stringify(pool));
}
if (scen === 'collect') process.exit(0);
const states = pool[scen].map(x => ({ ...x, snap: { ...x.snap, F: Float64Array.from(x.snap.F), N: Int32Array.from(x.snap.N) } }));
const rows = ids.map(id => ({ id, n: 0, pts: 0, win: 0, draw: 0, gf: 0, ga: 0, shF: 0, shA: 0, foul: 0, sta: 0, pa: [] }));
for (const st of states) for (let r = 0; r < reps; r++) rows.forEach((row, pi) => {
  const m = createMatch(sampleInput(st.s, o)); restore(m, st.snap); m.seed = (st.s * 7919 + r * 104729 + 12345) | 0;
  const k = st.k, g0 = m.N[I.SCORE + k], a0 = m.N[I.SCORE + 1 - k], sh0 = m.N[I.SHOTS + k], sa0 = m.N[I.SHOTS + 1 - k], l0 = m.log.length;
  const p = patch(row.id);
  if (Object.keys(p).length) setTactics(m, k, normTactics({ ...m.input.teams[k].tactics, ...p }));
  while (stepMatch(m));
  const gf = m.N[I.SCORE + k], ga = m.N[I.SCORE + 1 - k];
  const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
  row.n++; row.pts += pts; row.win += gf > ga; row.draw += gf === ga; row.gf += gf - g0; row.ga += ga - a0;
  row.shF += m.N[I.SHOTS + k] - sh0; row.shA += m.N[I.SHOTS + 1 - k] - sa0;
  for (let i = l0; i < m.log.length; i++) if (m.log[i][1] === EV.FOUL && m.log[i][2] === k) row.foul++;
  let sta = 0; for (let i = 1; i < 11; i++) sta += m.F[F_STA + k * 11 + i]; row.sta += sta / 10;
  row.pa.push(pts);
});
const f = (x, d = 2) => x.toFixed(d);
console.log(`場面 ${scen}（${MIN}分・${states.length}場面×再生${reps}）`);
console.log('戦い方     n   勝ち点  勝/分/負(%)        得点  失点  シュート  被シュート  ファウル  体力   差(組・対ステイ)');
const base = rows[0];
for (const r of rows) {
  const dd = r.pa.map((x, i) => x - base.pa[i]), mu = dd.reduce((a, b) => a + b, 0) / dd.length;
  const se = Math.sqrt(dd.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, dd.length - 1) / dd.length);
  console.log(`${r.id.padEnd(9)} ${String(r.n).padStart(4)}  ${f(r.pts / r.n)}  ${f(100 * r.win / r.n, 0)}/${f(100 * r.draw / r.n, 0)}/${f(100 * (r.n - r.win - r.draw) / r.n, 0)}   ${f(r.gf / r.n)}  ${f(r.ga / r.n)}  ${f(r.shF / r.n, 1)}   ${f(r.shA / r.n, 1)}   ${f(r.foul / r.n)}  ${f(r.sta / r.n, 3)}  ${r === base ? '-' : f(mu) + ' ±' + f(se) + ' (勝ち点率 ' + f(100 * mu / 3, 1) + 'pt)'}`);
}

// 【levelfeel】水準ごとの「試合のレベル感」を測る（読み取り・測定のみ。engine/ は変えない）。
//   node tools/levelfeel.mjs run N [seed0]     … 同じ水準どうし（全能力が同じ表示値 = tools/calib.js と同じ作り）を各 N 試合。表を出力
//   node tools/levelfeel.mjs phys              … 2. 能力（内部値 100〜200）→ 物理・誤差・判断の遅れの値の表（式は engine/ の実際の式。engine を import して計算）
//   環境変数 LEVELS="弱小:6,標準:8,強豪:9,J:11,日本代表:13,世界:15"（名前:水準〔表示値〕）。AB_C を試す MC=0.6（AB_GA への追加倍率。本番は変えない）。
//   種は調整用 1〜99999（既定 8000〜）。確認用 100000〜は使わない。両チームとも 4-4-2・league・標準指示。
// 指標: 走る最高速度・平均速度・スプリント／パス本数・成功率・平均初速・平均距離／ワンタッチ率（受けて 0.3 秒以内に蹴ったパス）／
//   タックル成功率・奪われた回数／シュート・枠内・xG／保持・テンポ（パス/保持分）／ボール平均速度／ロスト数（触った側が替わった回数）／得点／固まり。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
const R = (p) => import(new URL('../' + p, import.meta.url).href);
const fx = (x, n = 2) => (Number.isFinite(x) ? x.toFixed(n) : '-');
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const row = (c) => '| ' + c.join(' | ') + ' |';
const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const LEVELS = (process.env.LEVELS || '弱小:6,標準:8,強豪:9,J:11,日本代表:13,世界:15').split(',').map((s) => { const [n, v] = s.split(':'); return { name: n, v: +v }; });

async function worker() {
  const { createMatch, stepMatch } = await R('engine/match.js'), { sampleInput } = await R('engine/sample.js');
  const { EV, I, F_B, DT } = await R('engine/consts.js'), { enableStats, getStats } = await R('engine/stats.js');
  const { RULES } = await R('data/rules.js'), { AB_GA } = await R('engine/abil.js');
  if (workerData.C !== 1) for (let k = 0; k < AB_GA.length; k++) AB_GA[k] *= workerData.C;
  parentPort.on('message', ({ lv, seed }) => {
    const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: lv, abilAway: lv, rules: { ...RULES.league } });
    for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) p.ab = Array.from({ length: 32 }, () => lv);
    const m = createMatch(inp); enableStats(m);
    const F = m.F, N = m.N;
    const touchT = new Int32Array(22).fill(-1e9);
    let pl = null, recvSame = false, prevLast = N[I.LAST], prevKick = N[I.KICKT], prevTeam = -1;
    const P = { n: 0, ok: 0, v: 0, d: 0, ot: 0, spdSum: 0, spdN: 0, lost: 0 };
    let still = 0, mx = 0;
    while (stepMatch(m)) {
      const t = m.t, last = N[I.LAST], kickT = N[I.KICKT], bx = F[F_B], by = F[F_B + 1], bv = Math.sqrt(F[F_B + 3] * F[F_B + 3] + F[F_B + 4] * F[F_B + 4]);
      P.spdSum += bv; P.spdN++;
      const kickNew = kickT !== prevKick, lastNew = last !== prevLast;
      if (lastNew && last >= 0) { // 誰かがボールに触れた
        const tm = m.team[last];
        recvSame = !!pl && m.team[last] === pl.k; // 飛んでいたパスを同じチームの選手が触った
        if (pl) { pl.d = Math.sqrt((bx - pl.x) * (bx - pl.x) + (by - pl.y) * (by - pl.y)); if (tm === pl.k) P.ok++; P.d += pl.d; pl = null; } // 飛んでいたパスが終わった（受け手の距離。成功＝同じチーム）
        if (prevTeam >= 0 && tm !== prevTeam) P.lost++;
        prevTeam = tm;
        if (!kickNew) touchT[last] = t;
      }
      if (kickNew && N[I.PASSK] >= 0 && N[I.RECV] >= 0 && last >= 0 && m.team[last] === N[I.PASSK]) { // パスが蹴られた
        P.n++; P.v += bv;
        if ((lastNew && recvSame) || t - touchT[last] <= 6) P.ot++; // 受けた同じ tick（止めずに蹴る）か、受けて 0.3 秒以内
        pl = { x: bx, y: by, k: N[I.PASSK] };
      }
      prevLast = last; prevKick = kickT;
      const s = F[F_B + 3] ** 2 + F[F_B + 4] ** 2 < 0.01 && N[I.OWN] < 0 && N[I.SETP] === 0 && F[F_B + 2] < 0.4; still = s ? still + 1 : 0; if (still > mx) mx = still;
    }
    const g = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) g[e[2]]++;
    const st = getStats(m), mins = m.t * DT / 60;
    const tm = [0, 1].map((k) => { const T = st.teams[k], s = T.stats, f = T.players.filter((p, i) => i >= 1 && i < 11 && p.sec > 0); return { s, avgV: mean(f.map((p) => p.dist / p.sec)), disp: T.players.reduce((a, p) => a + p.disp, 0) }; });
    parentPort.postMessage({ lv, seed, g, mins, tm, P, ballV: P.spdSum / P.spdN, freeze: mx * DT });
  });
}

async function pool(jobs, C) {
  const res = []; let next = 0, alive = Math.min(2, cpus().length || 2);
  await new Promise((resolve) => {
    for (let w = 0; w < alive; w++) {
      const wk = new Worker(new URL(import.meta.url), { workerData: { C } });
      const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) resolve(); } };
      wk.on('message', (r) => { res.push(r); give(); }); wk.on('error', (e) => { console.error(e); process.exit(1); }); give();
    }
  });
  return res;
}

async function run(N, s0) {
  const C = +(process.env.MC || 1), jobs = [];
  for (const L of LEVELS) for (let n = 0; n < N; n++) jobs.push({ lv: L.v, seed: s0 + n });
  const res = await pool(jobs, C);
  const rows = [];
  for (const L of LEVELS) {
    const rs = res.filter((r) => r.lv === L.v), n = rs.length;
    const t = (f) => mean(rs.flatMap((r) => r.tm.map(f))); // 両チームの平均（1チームあたり）
    const sum = (f) => mean(rs.map(f));
    const live = (r) => r.mins * (r.tm[0].s.poss + r.tm[1].s.poss); // 保持している分（概算）
    rows.push([L.name, L.v, n, fx(sum((r) => r.g[0] + r.g[1]) / 1, 2), fx(t((x) => x.avgV)), fx(Math.max(...rs.flatMap((r) => r.tm.map((x) => x.s.top)))), fx(t((x) => x.s.nspr), 1), fx(t((x) => x.s.hsr / 1000), 2),
      fx(sum((r) => r.P.n / 2), 0), fx(100 * sum((r) => r.P.ok / r.P.n), 1) + '%', fx(sum((r) => r.P.v / r.P.n)), fx(sum((r) => r.P.d / r.P.n), 1), fx(100 * sum((r) => r.P.ot / r.P.n), 1) + '%',
      fx(100 * t((x) => x.s.tklW / (x.s.tkl + x.s.tklW || 1)), 1) + '%', fx(t((x) => x.disp), 1), fx(t((x) => x.s.shots), 1), fx(t((x) => x.s.sot), 1), fx(t((x) => x.s.xg), 2),
      fx(sum((r) => r.P.n / (r.mins * 1)), 2), fx(sum((r) => r.ballV)), fx(sum((r) => r.P.lost / 2), 0), rs.filter((r) => r.freeze > 20).length]);
  }
  console.log(`levelfeel run: 同水準どうし N=${N}/水準 種${s0}〜 MC=${C}（値は 1チームあたりの平均。得点だけ両チーム合計。得点は実時間の試合分）\n` + table(
    ['水準', '表示値', 'n', '合計得点', '平均速度 m/s', '最高 m/s', 'スプリント回数', '高速走 km', 'パス本数', 'パス成功率', '平均初速 m/s', '平均距離 m', 'ワンタッチ率', 'タックル成功率', '奪われ回数', 'シュート', '枠内', 'xG', 'パス/分(両)', 'ボール平均速 m/s', 'ロスト数', '固まり'], rows));
}

async function phys() {
  const A = await R('engine/abil.js'), G = await R('engine/geom.js'), S = await R('engine/stamina.js');
  const { AB } = A, ins = [100, 130, 150, 170, 200];
  const eff = (k, x) => A.effVec(x)[AB[k]];
  const o = [`AB_C=${A.AB_C}。能力ごとの効き倍率 AB_GA（AB_C 込み）: ` + Object.keys(AB).map((k) => `${k}=${fx(A.AB_GA[AB[k]], 3)}`).join(' '), ''];
  const rows = [];
  const add = (name, f, fmt = 2) => rows.push([name, ...ins.map((x) => fx(f(x / 10), fmt))]);
  add('SPD実効', (x) => eff('SPD', x)); add('最高速度 m/s = 5.8+0.22×SPD', (x) => 5.8 + 0.22 * eff('SPD', x));
  add('加速 m/s² = 4+0.2×ACC', (x) => 4 + 0.2 * eff('ACC', x));
  add('消耗倍率 drainK(STM)', (x) => S.drainK(eff('STM', x)), 3);
  add('反応の遅れ s = 0.3+0.02×(20−ANT実効)', (x) => G.REACT_BASE - 0.1 + 0.02 * (20 - eff('ANT', x)));
  add('判断の間隔 tick = 8+(18+0.8×(20−DEC))×q²（q=1）', (x) => 8 + 18 + 0.8 * (20 - eff('DEC', x)), 1);
  add('地面パスの誤差(角σ rad) = max(0.02,0.1−0.0045×PAS)（圧力1）', (x) => Math.max(0.02, 0.1 - 0.0045 * eff('PAS', x)), 4);
  add('浮き球の誤差(角σ rad) = max(0.03,0.12−0.005×LNG)', (x) => Math.max(0.03, 0.12 - 0.005 * eff('LNG', x)), 4);
  add('地面パスの初速 m/s（距離20m・能力に依らない）', () => G.passV0(20), 2);
  add('シュート初速 m/s = clamp(16+SHT,18,32)', (x) => Math.min(32, Math.max(18, 16 + eff('SHT', x))), 2);
  add('シュート角σ rad（圧力0・18m）= 0.5×max(0.045,0.45−0.018×SHT)', (x) => 0.5 * Math.max(0.045, 0.45 - 0.018 * eff('SHT', x)), 4);
  add('ファーストタッチ平均 = 3+0.8×TRP+0.2×CMP−…(圧力0)', (x) => 3 + 0.8 * eff('TRP', x) + 0.2 * eff('CMP', x), 2);
  add('ワンタッチ蹴りの誤差倍率 otErr（球速9・低い）', (x) => G.otErr(eff('TRP', x), eff('CMP', x), eff('HED', x), 9, 0.3), 3);
  add('守備の足が届く範囲 m = 0.75+0.012×TCK', (x) => 0.75 + 0.012 * eff('TCK', x), 3);
  add('寄せの読み rdK = 1+0.1×((POS+MRK)/2−10)', (x) => 1 + G.K_RD * ((eff('POS', x) + eff('MRK', x)) / 2 - 10), 3);
  add('見え方の誤差 sig = 0.04+0.008×(20−(DEC+VIS)/2)', (x) => 0.04 + 0.008 * (20 - (eff('DEC', x) + eff('VIS', x)) / 2), 4);
  add('見える範囲 m = 10+2.5×VIS', (x) => 10 + 2.5 * eff('VIS', x), 1);
  o.push(table(['量（内部値→）', ...ins.map(String)], rows));
  console.log(o.join('\n'));
}

if (!isMainThread) await worker();
else {
  const [mode, a, b] = process.argv.slice(2);
  if (mode === 'run') await run(+a || 60, +b || 8000);
  else if (mode === 'phys') await phys();
  else console.log(process.argv[1] + ' run N [seed0] | phys');
}

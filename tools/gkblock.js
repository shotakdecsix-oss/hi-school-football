// GK の蹴りが目の前の相手に当たる形の測定（B2）。  node tools/gkblock.js [試合数=100] [組=std,hold,direct,weak] [最初の種]
// 数え方: GK が蹴ったボールに最初に触ったのが相手で、蹴ってから3秒以内。蹴った位置からの距離（6m・15m以内）ごとの回数と、その触りから12秒以内の失点。
// 組: std=標準どうし／hold・direct=チーム0の型（相手は標準）／weak=能力7 対 10。数は1チーム1試合（GK_LIST=1 で場面を列挙）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { STYLES } from '../data/styles.js';
const SETS = { std: [{}, 1], hold: [{ style: 'hold' }, 1], direct: [{ style: 'direct' }, 1], weak: [{ abilHome: 7 }, 101] };
if (isMainThread) {
  const n = +process.argv[2] || 100, names = (process.argv[3] || 'std,hold,direct,weak').split(',');
  for (const name of names) {
    const s0 = +process.argv[4] || SETS[name][1], res = []; let next = 0;
    await Promise.all(Array.from({ length: Math.min(n, cpus().length) }, () => new Promise((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { name } });
      const give = () => { if (next < n) w.postMessage(s0 + next++); else { w.terminate(); done(); } };
      w.on('message', (r) => { res.push(r); give(); }); w.on('error', fail); give();
    })));
    res.sort((a, b) => a.seed - b.seed);
    const ev = res.flatMap((r) => r.ev), per = (v) => (v / n / 2).toFixed(3), goals = res.reduce((a, r) => a + r.goals, 0), kicks = res.reduce((a, r) => a + r.kicks, 0);
    const row = (d) => { const e = ev.filter((x) => x.d <= d), g = e.filter((x) => x.goal).length; return `${d}m以内 ${e.length}件（${per(e.length)}/チーム試合・蹴りの${(100 * e.length / kicks).toFixed(2)}%） 失点 ${g}（${per(g)}・失点全体の${(100 * g / Math.max(1, goals)).toFixed(1)}%）`; };
    console.log(`[${name}] ${n}試合 種${s0}〜  GKの蹴り ${per(kicks)}/チーム試合  得点合計 ${(goals / n).toFixed(2)}/試合`);
    console.log('  ' + row(6)); console.log('  ' + row(15));
    const by = {}; for (const e of ev) { if (e.d > 15) continue; const k = (e.d <= 6 ? '≤6m ' : '6〜15m ') + e.kind + '・' + e.cause; by[k] = by[k] || [0, 0]; by[k][0]++; by[k][1] += e.goal; }
    for (const [k, v] of Object.entries(by).sort()) console.log(`    ${k}: ${v[0]}件 失点${v[1]}`);
    if (process.env.GK_LIST) for (const e of ev.filter((x) => x.d <= 6 || x.goal && x.d <= 15)) console.log('   ', JSON.stringify(e));
  }
} else {
  const { createMatch, stepMatch } = await import('../engine/match.js');
  const { sampleInput } = await import('../engine/sample.js');
  const { I, F_B, F_PASS, EV, ST, ST_N } = await import('../engine/consts.js');
  const { seeAll } = await import('../engine/percept.js');
  const { name } = workerData, [o] = SETS[name];
  parentPort.on('message', (seed) => {
    const m = createMatch(sampleInput(seed, { abilHome: o.abilHome ?? 10, abilAway: 10, homeTac: o.style ? STYLES[o.style].tac : undefined }));
    const { N, F, px, py, team, slot } = m, ev = [];
    const heavyN = [0, 0]; let kicks = 0, goals = 0, prevSetp = 0, prevOwn = -1, prevKT = -1, cur = null, li = 0; const watch = [];
    const snapX = new Float64Array(22), snapY = new Float64Array(22);
    while (stepMatch(m)) {
      const own = N[I.OWN], kt = N[I.KICKT], last = N[I.LAST];
      for (; li < m.log.length; li++) { const e = m.log[li]; if (e[1] !== EV.GOAL) continue; goals++; for (const w of watch) if (e[2] !== w.k && m.t - w.t <= 240) { w.e.goal = 1; w.t = -1e9; } }
      if (cur) { // 蹴ったあと、最初に触った選手を待つ
        const touched = (last !== cur.gk && last >= 0) || (own >= 0);
        if (touched || m.t - cur.t > 60 || N[I.PHASE] !== cur.ph) {
          const q = own >= 0 ? own : last;
          if (touched && q >= 0 && team[q] !== cur.k && m.t - cur.t <= 60) {
            const bx = F[F_B], by = F[F_B + 1], d = Math.hypot(bx - cur.x, by - cur.y);
            // 原因: 蹴る瞬間の、狙った線からの横ずれと、相手の動き
            const ex = cur.tx - cur.x, ey = cur.ty - cur.y, D = Math.hypot(ex, ey) || 1, qx = cur.px[q] - cur.x, qy = cur.py[q] - cur.y;
            const al = (qx * ex + qy * ey) / D, lat = Math.abs(qx * ey - qy * ex) / D, moved = Math.hypot(px[q] - cur.px[q], py[q] - cur.py[q]);
            const near = Math.hypot(qx, qy) < 2;
            const cause = cur.heavy ? '運ぶタッチが流れた' : cur.aw && cur.aw[q] < 0.5 ? '見えていない相手' : near ? 'GKのすぐ前の相手' : lat < 1.3 && al > 0 ? '通り道に立っていた' : lat < 3 && al > 0 ? '通り道の脇から寄った' : '蹴りの誤差・遠くから走り込み';
            const e = { seed, t: cur.t, d: +d.toFixed(1), kind: cur.kind, cause, al: +al.toFixed(1), lat: +lat.toFixed(1), moved: +moved.toFixed(1), len: +D.toFixed(0), sp: cur.sp, goal: 0 };
            ev.push(e); watch.push({ k: cur.k, t: m.t, e });
          }
          cur = null;
        }
      }
      if (kt !== prevKT && last >= 0 && slot[last] === 0 && own < 0 && prevOwn === last && Math.hypot(F[F_B + 3], F[F_B + 4]) > 0.5) { // GK が蹴った（速度 0 は区切りの置き直し。運ぶタッチが流れた分も含めて数える）
        kicks++;
        const hv = N[I.ST + team[last] * ST_N + ST.HEAVY], heavy = hv !== heavyN[team[last]], pass = N[I.PASSK] >= 0, lob = F[F_B + 5] > 2, vx = F[F_B + 3], vy = F[F_B + 4], v = Math.hypot(vx, vy) || 1, bx = F[F_B], by = F[F_B + 1];
        cur = { heavy, gk: last, k: team[last], t: m.t, ph: N[I.PHASE], x: bx, y: by, tx: pass ? F[F_PASS] : bx + vx / v * 30, ty: pass ? F[F_PASS + 1] : by + vy / v * 30, kind: !pass ? '目標なし' : lob ? '浮き球' : '地面のパス', sp: prevSetp, px: Float64Array.from(snapX), py: Float64Array.from(snapY), aw: m.pOn ? Float64Array.from(seeAll(m, last, prevSetp !== 0)) : null };
      }
      heavyN[0] = N[I.ST + ST.HEAVY]; heavyN[1] = N[I.ST + ST_N + ST.HEAVY]; prevOwn = own; prevKT = kt; prevSetp = N[I.SETP]; snapX.set(px); snapY.set(py);
    }
    parentPort.postMessage({ seed, ev, kicks, goals });
  });
}

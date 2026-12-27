// 診断用（本番に入れない・engine/ は変えない）。FWが裏へ走ると何を得て何を失うかを数える。
//   node tools/rundiag.mjs 種の数 変種[,変種…] [種の開始=1] [保存先.json] （種ごとに両サイド＝試合数は2倍）
//   組み合わせは tools/stayback.mjs と同じ（5-3-2×縦に速い改 対 4-4-2 balance）。両チームとも走り出しトリガ trig（stayback の trig_all）。
//   変種は FW2人（持ち場 9・10）だけに効く。+ でつなぐ:
//     base=何もしない  stay=指示「残る」（= noRun+noSup+off6 と同じはず）
//     noRun=裏へ走らない  noSup=保持者へのサポートに入らない  offN=攻撃中の持ち場を N m 下げる  sta1=FWの体力をいつも満タン  staT1=チーム全員の体力をいつも満タン
//     paceN=走る強さ N/100（標準 90）  oneF=裏へ走るFWは同時に1人まで  holdN=肩に着いて N 秒パスが来なければ走りをやめ、restN 秒休む（既定 4）
//     sup1=サポートに入るFWは同時に1人まで  deepN=持ち場を「最終ラインの手前」で止めたあとに N m 下げる（offN は止める前に下げる＝本番の「残る」と同じ順）
//     burstN=助走つきの裏抜けの試作: 2.5m以上手前から最終ラインの N m 奥へ全速で走り、線に着いてパスが来なければ戻って restN 秒休む
//     trajX=FWの体力を、変種 X の平均の減り方（環境変数 TRAJ に json の場所を渡す）に固定する
//   engine/brain.js は、読み込むときにメモリの中だけで書き換える（ファイルは変えない。置き換える行が見つからなければ止まる）
import { registerHooks } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import fs from 'node:fs';

const REP = [
  ["if (act[i] !== ACT.HOME || i === c || held(i)) continue;\n      if (role[i] === ROLE.C && bfx > 5)", "if (act[i] !== ACT.HOME || i === c || held(i) || globalThis.__RD.noSup(i, m)) continue;\n      if (role[i] === ROLE.C && bfx > 5)"],
  ["if (act[i] !== ACT.HOME || i === c || (skip && skip[i])) continue;", "if (act[i] !== ACT.HOME || i === c || (skip && skip[i]) || globalThis.__RD.noRun(m, i, line, dir)) continue;"],
  ["    if (tgM[s]) fo += PW_UP;", "    if (att) fo -= globalThis.__RD.off(i);\n    if (tgM[s]) fo += PW_UP;"],
  ["f = Math.min(f, line - 0.7); // 攻撃の選手は最終ラインを越えない", "f = Math.min(f, line - 0.7) - globalThis.__RD.deep(i); // 攻撃の選手は最終ラインを越えない"],
  ["      act[a] = ACT.RUN;\n      if (m.cues && (m.trt[a] & TRAIT_BIT.run_behind))", "      act[a] = ACT.RUN; globalThis.__RD.go(m, a, line, dir);\n      if (m.cues && (m.trt[a] & TRAIT_BIT.run_behind))"],
  ["case ACT.RUN: pc[i] = 0.9; break;", "case ACT.RUN: pc[i] = globalThis.__RD.pace(i, m, dir); break;"],
];
registerHooks({
  load(url, ctx, next) {
    const r = next(url, ctx);
    if (!url.endsWith('/engine/brain.js')) return r;
    let s = r.source.toString();
    for (const [a, b] of REP) { if (s.split(a).length !== 2) throw new Error('rundiag: 置き換える行が見つからない: ' + a.slice(0, 60)); s = s.replace(a, () => b); }
    return { ...r, source: s };
  },
});
globalThis.__RD = { noSup: () => false, noRun: () => false, off: () => 0, deep: () => 0, go: () => {}, pace: () => 0.9 };

const { createMatch, stepMatch } = await import('../engine/match.js');
const { sampleInput } = await import('../engine/sample.js');
const { I, EV, ST, ST_N, F_STA, F_PASS, F_B, HL, ACT, PHASE, ROLE, dirOf } = await import('../engine/consts.js');
const { laneSafe, offsideLine } = await import('../engine/decide.js');
const { passV0 } = await import('../engine/geom.js');
const { TACTIC_STYLES } = await import('../data/tacticStyles.js');
const P = Object.fromEntries(TACTIC_STYLES.map((s) => [s.id, s.tac]));
const BEST = { ...P.direct, width: -0.5, attack: -1, line: 0.5, pressZone: 0.5, pressPower: 1 };
const TRAJ = process.env.TRAJ ? JSON.parse(fs.readFileSync(process.env.TRAJ)) : {};
const AN = ['home', 'carry', 'press', 'cover', 'mark', 'sup', 'run', 'recv', 'follow', 'chase'];

function run({ V, seed, side }) {
  const a = side, b = 1 - side, ks = V.split('+'), num = (p, d) => { const x = ks.find((k) => k.startsWith(p) && /^\d/.test(k.slice(p.length))); return x ? +x.slice(p.length) : d; };
  const has = (k) => ks.includes(k), fw = [a * 11 + 9, a * 11 + 10], isF = (i) => i === fw[0] || i === fw[1];
  const offM = num('off', 0), deep = num('deep', 0), burst = num('burst', 0), pace = num('pace', 90) / 100, hold = num('hold', 0) * 20, restT = num('rest', 4) * 20;
  const tk = ks.find((k) => k.startsWith('traj')), traj = tk ? TRAJ[tk.slice(4)] : null; if (tk && !traj) throw new Error('TRAJ がない: ' + tk);
  const st0 = new Int32Array(22).fill(-1), cool = new Int32Array(22).fill(-1);
  globalThis.__SB = 'trig'; globalThis.__SBK = a; globalThis.__SBALL = true;
  globalThis.__RD = {
    noSup: (i, m) => isF(i) && (has('noSup') || (has('sup1') && m.act[i === fw[0] ? fw[1] : fw[0]] === ACT.SUPPORT)),
    noRun: (m, i, line, dir) => {
      if (!isF(i)) return false;
      if (has('noRun')) return true;
      if (has('oneF')) { const o = i === fw[0] ? fw[1] : fw[0]; if (m.act[o] === ACT.RUN) return true; }
      if (burst > 0 && m.pa[i] !== ACT.RUN && m.px[i] * dir > line - 2.5) return true; // 助走の距離がなければ走り出さない
      return (hold > 0 || burst > 0) && m.t < cool[i];
    },
    off: (i) => (isF(i) ? offM : 0), deep: (i) => (isF(i) ? deep : 0),
    go: (m, i, line, dir) => { if (burst > 0 && isF(i)) m.tx[i] = Math.min(line + burst, HL - 3) * dir; },
    pace: (i, m, dir) => {
      if (!isF(i)) return 0.9;
      if (burst > 0 && m.px[i] * dir > offsideLine(m, a) - 0.4) { cool[i] = m.t + restT; m.act[i] = ACT.HOME; m.tx[i] = m.hx[i]; m.ty[i] = m.hy[i]; return 0.45; } // 線に着いてもパスが来なければ戻る
      return pace;
    },
  };
  const o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 };
  o[side ? 'away' : 'home'] = '5-3-2'; o[side ? 'awayTac' : 'homeTac'] = BEST; o[side ? 'homeTac' : 'awayTac'] = P.balance;
  const input = sampleInput(seed, o);
  if (has('stay')) for (const s of [9, 10]) input.teams[side].players[s].instr = { stay: -1 };
  const m = createMatch(input), { px, py, vx, vy, act, team, role } = m, N = m.N, R = {};
  const add = (k, v = 1) => { R[k] = (R[k] || 0) + v; };
  const stv = (k, x) => N[I.ST + k * ST_N + x];
  const near = (i, k) => { let d = 1e9; for (let q = k * 11; q < k * 11 + 11; q++) { const x = px[q] - px[i], y = py[q] - py[i], e = x * x + y * y; if (e < d) d = e; } return Math.sqrt(d); };
  const lastRun = new Int32Array(22).fill(-1e9); // 直近に「裏へ走る役」だった tick
  let pAct = Uint8Array.from(act), pSta = Float64Array.from(m.F.subarray(F_STA, F_STA + 22)), lg = 0, own0 = -1, poss0 = -1, ps0 = 0, ok0 = 0, ic0 = 0, lob0 = 0, half0 = 1;
  let pend = null, got = null, pos = null; // pend=飛んでいるパス got=選手ごとの最後の受け方 pos=今の攻撃
  let lossT = -1e9; const recv = new Array(22).fill(null), ep = [null, null];
  const endEp = (z) => { const e = ep[z]; if (!e) return; add('ep'); add('ep_t', (e.t1 - e.t0) * 0.05); add('ep_l0', e.l0); add('ep_fwd', e.x1 - e.x0); add('ep_lat', Math.abs(e.y1 - e.y0)); add('ep_dist', e.d); add('ep_f3', e.x1 - e.x0 > 3 ? 1 : 0); if (e.got) add('ep_pass'); if (e.arr >= 0) { add('ep_arr'); add('ep_wait', (e.t1 - e.arr) * 0.05); } ep[z] = null; };
  while (stepMatch(m)) {
    const t = m.t, dir = dirOf(N, a), own = N[I.OWN], live = N[I.PHASE] === PHASE.LIVE, bx = m.F[F_B] * dir;
    if (has('staT1')) for (let i = a * 11; i < a * 11 + 11; i++) m.F[F_STA + i] = 1; else if (has('sta1')) for (const i of fw) m.F[F_STA + i] = 1;
    if (traj) { const q = Math.min(traj.length - 1, Math.floor(t / 1200)); for (const i of fw) m.F[F_STA + i] = traj[q]; }
    if (t % 1200 === 0) add('sta_' + t / 1200, (m.F[F_STA + fw[0]] + m.F[F_STA + fw[1]]) / 2);
    if (N[I.HALF] !== half0) { half0 = N[I.HALF]; pSta = Float64Array.from(m.F.subarray(F_STA, F_STA + 22)); }
    const line = offsideLine(m, a), aAtt = live && (own >= 0 ? team[own] === a : N[I.POSS] === a);
    // ── FW の体力の使い道・走り ──
    for (let z = 0; z < 2; z++) {
      const i = fw[z], ds = pSta[i] - m.F[F_STA + i], sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), n = live ? AN[act[i]] : 'dead';
      if (ds > 0) add('use_' + (aAtt ? 'att_' : live ? 'def_' : '') + n, ds);
      if (live) { add(aAtt ? 'dist_att' : 'dist_def', sp * 0.05); if (sp > 5.5) add(aAtt ? 'hsr_att' : 'hsr_def', sp * 0.05); }
      pSta[i] = m.F[F_STA + i];
      const f = px[i] * dir;
      if (act[i] === ACT.RUN && live) {
        lastRun[i] = t; if (st0[i] < 0) st0[i] = t;
        let e = ep[z]; if (!e || t - e.t1 > 10) { endEp(z); e = ep[z] = { t0: t, t1: t, arr: -1, got: false, x0: f, y0: py[i], l0: line - f, xm: f, d: 0 }; }
        e.t1 = t; e.d += sp * 0.05; e.x1 = f; e.y1 = py[i]; if (e.arr < 0 && sp < 2) e.arr = t;
        if (hold > 0 && e.arr >= 0 && t - e.arr > hold) { cool[i] = t + restT; }
      } else { st0[i] = -1; if (ep[z] && t - ep[z].t1 > 10) endEp(z); }
    }
    // ── 保持中の形（0.2秒ごと）──
    if (live && own >= 0 && team[own] === a && N[I.SETP] === 0 && own % 11 !== 0 && t % 4 === 0) {
      const zn = bx < 0 ? 'A' : bx < 17.5 ? 'B' : 'C', cf = px[own] * dir, V0 = [];
      add('s'); add('s_' + zn); let n15 = 0, opt = 0, fopt = 0, fwopt = 0;
      for (let j = a * 11 + 1; j < a * 11 + 11; j++) {
        if (j === own || N[I.CARD + j] === 2) continue;
        const ex = px[j] - px[own], ey = py[j] - py[own], d = Math.sqrt(ex * ex + ey * ey), f = px[j] * dir;
        if (d < 15) n15++;
        if (d > 4 && d <= 30 && f <= line + 0.3 && near(j, b) >= 2.5 && laneSafe(m, a, px[own], py[own], px[j], py[j], passV0(d, m.kr)) >= 0.6) { opt++; if (f > cf + 3) { fopt++; if (isF(j)) fwopt++; } }
      }
      add('n15', n15); add('opt', opt); add('fopt', fopt); add('fwopt', fwopt); add('line', line); add('ballx', bx); add('press', near(own, b) < 3 ? 1 : 0);
      for (const i of fw) if (i !== own) {
        const f = px[i] * dir, sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), g = near(i, b);
        add('f'); add('f_' + AN[act[i]]); add('f_toline', line - f); add('f_off', f > line + 0.3 ? 1 : 0); add('f_gap', g); add('f_tight', g < 2.5 ? 1 : 0); add('f_hd', Math.hypot(px[i] - px[own], py[i] - py[own])); add('f_ahead', f - cf);
        if (act[i] === ACT.HOME) { add('h'); add('h_toline', line - f); add('h_off', f > line + 0.3 ? 1 : 0); }
        if (act[i] === ACT.SUPPORT) { add('u'); add('u_toline', line - f); }
        if (act[i] === ACT.RUN) { add('r'); add('r_stand', sp < 2 ? 1 : 0); add('r_toline', line - f); add('r_off', f > line + 0.3 ? 1 : 0); add('r_lat', Math.abs(vy[i]) > 3 && Math.abs(vy[i]) > Math.abs(vx[i]) ? 1 : 0); add('r_gap', g); add('r_fwd', vx[i] * dir > 3 ? 1 : 0); }
      }
      add('fsp', Math.hypot(px[fw[0]] - px[fw[1]], py[fw[0]] - py[fw[1]]));
    }
    // ── 攻撃（保持の連なり）──
    const newPass = stv(a, ST.PASS) > ps0, okA = stv(a, ST.PASSOK) > ok0, icB = stv(b, ST.ICPT) > ic0, isLob = stv(a, ST.LOB) > lob0;
    const settle = (ok, why) => { // パスの結末
      const p = pend; pend = null; const w = 'p_' + p.w + '_';
      add(w + 'n'); if (ok) { add(w + 'ok'); add(w + 'gain', px[p.j2] * dir - p.x0); if (px[p.j2] * dir > p.line) add(w + 'beh'); recv[p.j2] = { t, w: p.w, sp: p.space }; if (pos) pos.lastW = p.w; p.pp = pos; } else { add(w + 'x_' + why); }
    };
    if (pend) {
      if (okA) { pend.j2 = N[I.LAST]; settle(true); }
      else if (icB || (own >= 0 && team[own] === b)) settle(false, 'cut');
      else if (!live) settle(false, m.log.length > lg && m.log.some((e, u) => u >= lg && e[1] === EV.OFFSIDE) ? 'off' : 'out');
      else if (own >= 0 && team[own] === a) { pend.j2 = own; settle(true); }
      else if (newPass || t - pend.t > 120) settle(false, 'loose');
    }
    if (newPass) {
      const j = N[I.RECV] >= 0 ? N[I.RECV] : -1, i = N[I.LAST];
      if (j >= 0 && N[I.SETP] === 0) {
        const space = m.F[F_PASS] * dir - px[j] * dir > 5, sp = Math.sqrt(vx[j] * vx[j] + vy[j] * vy[j]);
        const rn = isF(j) && t - lastRun[j] <= 6;
        const pa = AN[pAct[j]], w = isF(j) ? (rn ? 'fwrun' : pa === 'sup' ? 'fwsup' : pa === 'home' ? 'fwhome' : 'fwoth') : 'oth';
        if (rn) for (const e of ep) if (e && e === ep[fw.indexOf(j)]) e.got = true;
        pend = { t, j, x0: px[i] * dir, line, w: w + (space ? 'S' : 'F'), space };
        const q = 'p_' + pend.w + '_'; add(q + 'len', Math.hypot(m.F[F_PASS] - px[i], m.F[F_PASS + 1] - py[i])); add(q + 'lob', isLob ? 1 : 0); add(q + 'rgap', near(j, b)); add(q + 'rsp', sp); add(q + 'rline', line - px[j] * dir);
      }
    }
    // シュート・失点・オフサイド
    for (; lg < m.log.length; lg++) {
      const e = m.log[lg];
      if (e[1] === EV.SHOT) {
        const bin = Math.min(5, Math.floor(t / 18000));
        if (e[2] === a) {
          add('sh'); add('xg', e[4]); add('shT' + bin); add('xgT' + bin, e[4]);
          const s = e[3], r = recv[s], w = e[7] !== 0 ? 'set' : r && t - r.t <= 200 ? r.w : 'own'; add('shw_' + w); add('xgw_' + w, e[4]);
          if (isF(s)) { add('fsh'); add('fxg', e[4]); add('fdist', HL - e[5] * dir); }
          if (pos) { add('sh_z' + pos.z); add('xg_z' + pos.z, e[4]); if (t - pos.t0 <= 200) { add('sh_fast'); add('xg_fast', e[4]); } }
        } else { add('osh'); add('oxg', e[4]); if (t - lossT <= 300) { add('osh15'); add('oxg15', e[4]); } }
      } else if (e[1] === EV.OFFSIDE && e[2] === a) add('offs');
    }
    // 攻撃の始まりと終わり
    const cur = N[I.POSS];
    if (cur !== poss0 || (pos && !live)) {
      if (pos && (cur === b || !live)) { // 自分の攻撃が終わった
        const oo = N[I.OFFP] > 0 || (m.log.length && m.log[m.log.length - 1][1] === EV.OFFSIDE && m.log[m.log.length - 1][0] === t);
        add('end'); if (cur === b && live) {
          lossT = t; add('loss'); add('loss_x', bx); add('loss_' + (bx < 0 ? 'A' : bx < 17.5 ? 'B' : 'C')); let bh = 0, fd = 0;
          for (let j = a * 11 + 1; j < a * 11 + 11; j++) if (px[j] * dir < bx) bh++;
          for (const i of fw) fd += Math.hypot(px[i] - m.F[F_B], py[i] - m.F[F_B + 1]) / 2;
          add('loss_bh', bh); add('loss_fd', fd);
        }
        pos = null;
      }
      if (cur === a && live && own >= 0 && (!pos)) { const z = bx < 0 ? 'A' : bx < 17.5 ? 'B' : 'C'; pos = { t0: t, z }; add('pos'); add('pos_' + z); if (poss0 === b) add('win_' + z); if (poss0 === b && isF(own)) add('win_fw'); }
      poss0 = cur;
    } else if (cur === a && live && own >= 0 && !pos) { const z = bx < 0 ? 'A' : bx < 17.5 ? 'B' : 'C'; pos = { t0: t, z }; add('pos'); add('pos_' + z); }
    if (live && own >= 0) add(team[own] === a ? 'ta' : 'tb', 0.05);
    if (own >= 0 && isF(own) && own !== own0) add('ftouch');
    own0 = own; ps0 = stv(a, ST.PASS); ok0 = stv(a, ST.PASSOK); ic0 = stv(b, ST.ICPT); lob0 = stv(a, ST.LOB); pAct.set(act);
  }
  const g = N[I.SCORE + a], h = N[I.SCORE + b];
  Object.assign(R, { pt: g > h ? 100 : g === h ? 50 : 0, g, ga: h, pass: stv(a, ST.PASS), passok: stv(a, ST.PASSOK), sta: (m.F[F_STA + fw[0]] + m.F[F_STA + fw[1]]) / 2 });
  return R;
}

if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage({ j, r: run(j) }));
else {
  const [n = '20', vs = 'base,stay', s0 = '1', out = ''] = process.argv.slice(2), jobs = [], res = {};
  if (+s0 + +n > 100000) throw new Error('調整の種は 1〜99999');
  for (let s = +s0; s < +s0 + +n; s++) for (const side of [0, 1]) for (const V of vs.split(',')) jobs.push({ V, seed: s, side });
  let i = 0, done = 0;
  const W = Math.min(jobs.length, +process.env.WORKERS || os.cpus().length);
  await new Promise((ok, ng) => {
    for (let k = 0; k < W; k++) {
      const w = new Worker(new URL(import.meta.url)), next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
      w.on('error', ng);
      w.on('message', ({ j, r }) => { (res[j.V] ||= {})[j.seed + '/' + j.side] = r; next(); if (++done === jobs.length) ok(); });
      next();
    }
  });
  if (out) fs.writeFileSync(out, JSON.stringify(res));
  for (const V of vs.split(',')) { const x = Object.values(res[V]), f = (q, d = 2) => (x.reduce((s, v) => s + (v[q] || 0), 0) / x.length).toFixed(d); console.log(`${V}  n=${x.length} 勝点率 ${f('pt', 1)} 得 ${f('g')} 失 ${f('ga')} S ${f('sh')} xG ${f('xg')} 被S ${f('osh')} FW体力 ${f('sta')}`); }
}

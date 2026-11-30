// 試作の調査（main にマージしない）: 攻撃側が手順を共有して数手先を読む「俯瞰＋先読み」。
//   node tools/xread.js 試合数 能力差 [seed0] [--axes C,T,TC] [--per 局面数/試合]
// 手順 = パス/運び/シュートの列。守備側のコードは一切変えない（m.plan は攻撃側の選手の選択と走り先だけ）。探索は本番と別の乱数で行う。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { RULES } from '../data/rules.js';
import { I, N_TMR, F_B, NP, HL, HW, SP, PHASE, EV, TICK_HZ, dirOf } from '../engine/consts.js';
import { laneSafe, offsideLine, shotQ, pressureAt } from '../engine/decide.js';
import { groundPass, rollRoom, xtA } from '../engine/geom.js';
import { AB, NAB } from '../engine/abil.js';

export const CFG = { C: { depth: 2, n: 2 }, T: { depth: 3, n: 11 }, TC: { depth: 4, n: 11 } };
const E = (n, d) => +(process.env[n] || d);
const R = E("XR", 4), V = 8, Q = 8, BEAM = E("XB", 8), TOPK = E("XK", 16), HORIZON = 12 * TICK_HZ, STEP_T = 5 * TICK_HZ, QMIN = E("XQ", 0.025);

// ---- 軽い保存・復元（log は base より後ろだけ持つ）----
const save = (m, base) => ({ t: m.t, F: m.F.slice(), N: m.N.slice(), tail: m.log.slice(base) });
const load = (m, s, base) => { m.t = s.t; m.F.set(s.F); m.N.set(s.N); m.log.length = base; for (const e of s.tail) m.log.push(e); };

function makePlan(k, steps, pos = 0, runsOn = true) {
  return {
    k, steps, pos, shot: false,
    pick(m, i, ot) {
      if (m.team[i] !== k) return undefined;
      const s = this.steps[this.pos];
      if (!s) return this.hold && ot ? null : undefined; // 探索中は、手順の先が未定なら止める
      if (s.actor !== i) return undefined;
      if (ot) return null; // この試作はワンタッチなし
      this.pos++;
      return s;
    },
    move(m) {
      const s = this.steps[this.pos];
      if (!s || !runsOn) return;
      for (const r of s.runs) { if (m.N[I.RECV] === r.j || m.N[I.OWN] === r.j) continue; m.tx[r.j] = r.x; m.ty[r.j] = r.y; m.pc[r.j] = 1; }
    },
  };
}
const lost = (m, k) => { const o = m.N[I.OWN]; return m.N[I.PHASE] !== PHASE.LIVE || m.N[I.SETP] !== SP.NONE || (o >= 0 && m.team[o] !== k) || m.N[I.POSS] !== k; };

// 手順の受け手以外の味方が収めたら、手順は崩れた
const deviated = (m, k, plan) => { const o = m.N[I.OWN], st = plan.steps[plan.pos]; return !!st && o >= 0 && m.team[o] === k && m.N[I.RECV] < 0 && o !== st.actor; };
// S0 から手順の全部を実行する。戻り値: 'ok'（最後の手の受け手が収めた）/ 'shot' / null（失敗）
function runPlan(m, k, steps) {
  const idx = steps.length - 1, s = steps[idx], plan = makePlan(k, steps);
  plan.hold = true; m.plan = plan;
  const shots = m.N[I.SHOTS + k];
  for (let n = 0; n < STEP_T * steps.length; n++) {
    stepMatch(m);
    if (m.N[I.SHOTS + k] > shots) return 'shot';
    if (lost(m, k) || deviated(m, k, plan)) return null;
    if (plan.pos > idx) {
      const o = m.N[I.OWN];
      if (s.bt === 4) { if (o === s.actor && m.N[N_TMR + o] <= 1) return 'ok'; if (o !== s.actor) return null; continue; }
      if (o >= 0 && m.N[I.RECV] < 0) return o === s.bj ? 'ok' : null;
    }
  }
  return null;
}

// いまの局面（actor が持っている）から、次の手の候補
function candidates(m, k, actor, allowed, canShoot) {
  const dir = dirOf(m.N, k), x = m.px[actor], y = m.py[actor], line = offsideLine(m, k), out = [], j0 = k * 11;
  const adv = [];
  for (let j = j0 + 1; j < j0 + 11; j++) if (j !== actor && allowed.has(j) && m.N[I.CARD + j] !== 2) adv.push(j);
  adv.sort((a, b) => m.px[b] * dir - m.px[a] * dir);
  const clampP = (px, py) => [Math.max(-HL + 1.5, Math.min(HL - 1.5, px)), Math.max(-HW + 1.5, Math.min(HW - 1.5, py))];
  for (const j of adv) {
    const jx = m.px[j], jy = m.py[j];
    if (jx * dir > line + 0.3) continue;
    const T = Math.hypot(jx - x, jy - y) / 16, gx = HL * dir - jx, gy = -jy, gl = Math.hypot(gx, gy) || 1;
    const tg = [[jx + m.vx[j] * T, jy + m.vy[j] * T, 0], [jx + dir * 7, jy * 0.9, 1], [jx + dir * 14, jy * 0.8, 1], [jx + gx / gl * 9, jy + gy / gl * 9, 1]];
    for (const [ax, ay, space] of tg) {
      const [tx, ty] = clampP(ax, ay), D = Math.hypot(tx - x, ty - y);
      if (D < 4 || D > 45) continue;
      const val = xtA(tx * dir, ty) + 0.005;
      const runs = space ? [{ j, x: tx, y: ty }] : [];
      if (D <= 30) { const g = groundPass(D, rollRoom(tx, ty, (tx - x) / D, (ty - y) / D)); const p = laneSafe(m, k, x, y, tx, ty, g.v0); if (p > 0.05) out.push({ actor, bt: 2, bj: j, x: tx, y: ty, runs, h: p * p * val }); }
      if (D >= 16 && space) out.push({ actor, bt: 3, bj: j, x: tx, y: ty, runs, h: 0.3 * val });
    }
  }
  out.sort((a, b) => b.h - a.h);
  const per = new Map(), top = [];
  for (const c of out) { const n = per.get(c.bj) || 0; if (n >= 2) continue; per.set(c.bj, n + 1); top.push(c); if (top.length >= TOPK) break; }
  // 3人目の走り: 上位の半分には、前の2人のうち受け手でない1人が裏へ走る版を足す
  const third = [];
  for (const c of top.slice(0, 4)) { const j3 = adv.find((j) => j !== c.bj); if (j3 === undefined) break; const [tx, ty] = clampP(Math.min(line * dir, HL * dir * dir) * dir + dir * 8, m.py[j3] * 0.7); third.push({ ...c, runs: [...c.runs, { j: j3, x: tx, y: ty }] }); }
  for (const [ex, ey] of [[8, 0], [6, 6], [6, -6]]) { const [tx, ty] = clampP(x + dir * ex, y + ey); top.push({ actor, bt: 4, bj: -1, x: tx, y: ty, runs: [] }); }
  if (canShoot) top.push({ actor, bt: 1, bj: -1, x: HL * dir, y: 0, runs: [] });
  return top.concat(third);
}
const quality = (m, k, i) => { const dir = dirOf(m.N, k), x = m.px[i], y = m.py[i]; return shotQ(m, k, dir, x * dir, y, pressureAt(m, x, y, k), 0.4 + 0.06 * m.ab[i * NAB + AB.SHT]); };

function search(m, k, S0, base, holder, allowed, depth, seeds) {
  let beam = [{ steps: [], at: S0, actor: holder }], best = null;
  for (let d = 0; d <= depth; d++) {
    const next = [];
    for (const P of beam) {
      load(m, P.at, base);
      const q = quality(m, k, P.actor);
      for (const c of candidates(m, k, P.actor, allowed, q >= QMIN)) {
        if (d === depth && c.bt !== 1) continue;
        const steps = [...P.steps, c]; let at = null, ok = 0, val = 0, fail = 0;
        for (let r = 0; r < seeds.length && fail <= seeds.length / 2; r++) {
          load(m, S0, base); m.seed = seeds[r];
          const res = runPlan(m, k, steps);
          if (res === 'shot') { let xg = 0; for (let e = m.log.length - 1; e >= base; e--) if (m.log[e][1] === EV.SHOT && m.log[e][2] === k) { xg = m.log[e][4]; break; } ok++; val += 0.05 + xg; }
          else if (res === 'ok' && c.bt !== 1) { ok++; val += 0.02 + quality(m, k, c.bt === 4 ? c.actor : c.bj); if (!at) at = save(m, base); }
          else fail++;
        }
        if (ok < seeds.length / 2) continue;
        if (c.bt === 1) { const sc = val / seeds.length; if (ok >= 3 && (!best || sc > best.sc)) best = { steps, sc, rate: ok / seeds.length }; }
        else if (at) next.push({ steps, at, actor: c.bt === 4 ? c.actor : c.bj, sc: val / seeds.length });
      }
    }
    next.sort((a, b) => b.sc - a.sc);
    beam = next.slice(0, BEAM);
    if (!beam.length) break;
  }
  return best;
}

// 局面から結果まで: 手順（なければ通常）で、シュートか喪失か時間切れまで
function outcome(m, k, S0, base, seed, steps) {
  load(m, S0, base); m.seed = seed; m.plan = steps ? makePlan(k, steps) : null;
  const shots = m.N[I.SHOTS + k]; let through = 0, passes = 0, kt = -1; const seen = new Set();
  for (let n = 0; n < HORIZON; n++) {
    const ax = m.F[F_B], ay = m.F[F_B + 1];
    stepMatch(m);
    if (m.plan && deviated(m, k, m.plan)) m.plan = null; // ミスすれば手順は終わり（以後は通常の判断）
    const N = m.N;
    if (N[I.RECV] >= 0 && N[I.PASSK] === k && N[I.OWN] < 0 && N[I.SHOTK] < 0) { // 体を抜けるパス（中心から0.35m未満・高さ1.8m未満を通った）
      if (N[I.KICKT] !== kt) { kt = N[I.KICKT]; passes++; }
      else if (m.F[F_B + 2] < 1.8) { const bx = m.F[F_B], by = m.F[F_B + 1], ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey; for (let j = (1 - k) * 11; j < (1 - k) * 11 + 11; j++) { let s = ee > 1e-9 ? ((m.px[j] - ax) * ex + (m.py[j] - ay) * ey) / ee : 1; s = s < 0 ? 0 : s > 1 ? 1 : s; if (Math.hypot(ax + ex * s - m.px[j], ay + ey * s - m.py[j]) < 0.35 && !seen.has(kt * 32 + j)) { seen.add(kt * 32 + j); through++; } } }
    }
    if (m.N[I.SHOTS + k] > shots) { let xg = 0; for (let e = m.log.length - 1; e >= base; e--) if (m.log[e][1] === EV.SHOT && m.log[e][2] === k) { xg = m.log[e][4]; break; } m.plan = null; return { shot: 1, xg, lost: 0, n, through, passes }; }
    if (lost(m, k)) { const o = m.N[I.OWN]; m.plan = null; return { shot: 0, xg: 0, lost: (o >= 0 && m.team[o] !== k) || m.N[I.POSS] !== k ? 1 : 0, n, through, passes }; }
  }
  m.plan = null; return { shot: 0, xg: 0, lost: 0, n: HORIZON, through, passes };
}

// 読み直し版: 1手ごとに、実際の状態から（別の乱数で）残りの手数を探し直す。手順が無くなれば通常の判断
function closedLoop(m, k, S0, base, seed, first, allowed, depth, alt) {
  const shots0 = S0.N[I.SHOTS + k]; let cur = first, S = S0;
  for (let done = 0; done <= depth && cur; done++) {
    load(m, S, base); m.seed = seed;
    const s = cur.steps[0], res = runPlan(m, k, [s]);
    m.plan = null;
    if (res === 'shot') return { shot: 1 };
    if (res === null) break;
    S = save(m, base);
    const holder = s.bt === 4 ? s.actor : s.bj;
    cur = search(m, k, S, base, holder, allowed, Math.max(0, depth - done - 1), alt(done));
    if (!cur) { load(m, S, base); m.seed = seed; break; }
  }
  while (m.t < S0.t + HORIZON) { if (m.N[I.SHOTS + k] > shots0) return { shot: 1 }; if (lost(m, k)) break; stepMatch(m); }
  return { shot: m.N[I.SHOTS + k] > shots0 ? 1 : 0 };
}

export function study(seed, diff, per, axes) {
  const k = seed & 1;
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
  for (const q of [0, 1]) for (const p of [...inp.teams[q].players, ...inp.teams[q].bench]) p.ab = Array.from({ length: 32 }, () => (q === k ? 10 - diff : 10));
  const m = createMatch(inp);
  // 対象の局面: 中盤より前で、味方が持ち替えた直後（10秒以上あける）
  const sit = []; let prevO = -1, last = -1e9;
  while (m.N[I.PHASE] !== PHASE.END) {
    stepMatch(m);
    const o = m.N[I.OWN];
    if (o >= 0 && o !== prevO && m.team[o] === k && m.slot[o] !== 0 && m.N[I.PHASE] === PHASE.LIVE && m.N[I.SETP] === SP.NONE && m.N[I.HALF] <= 2 && m.t - last >= 10 * TICK_HZ) {
      const fx = m.px[o] * dirOf(m.N, k);
      if (fx >= -10 && fx < HL - 14 && m.N[N_TMR + o] > 1) { sit.push({ s: { t: m.t, F: m.F.slice(), N: m.N.slice(), log: m.log.length }, o }); last = m.t; }
    }
    if (o >= 0) prevO = o;
  }
  const all = m.log.slice(), pick = [];
  for (let q = 0; q < Math.min(per, sit.length); q++) pick.push(sit[Math.floor((q + 0.5) * sit.length / Math.min(per, sit.length))]);
  const out = [];
  for (const { s, o } of pick) {
    m.log = all.slice(0, s.log); const base = s.log, S0 = { t: s.t, F: s.F, N: s.N, tail: [] };
    const sd = (set, r) => (seed * 7919 + set * 100003 + r * 101 + s.t) >>> 0;
    const qs = Array.from({ length: Q }, (_, r) => sd(3, r));
    const sum = (a) => ({ shot: a.reduce((x, r) => x + r.shot, 0), xg: a.reduce((x, r) => x + r.xg, 0), lost: a.reduce((x, r) => x + r.lost, 0), through: a.reduce((x, r) => x + r.through, 0), passes: a.reduce((x, r) => x + r.passes, 0), n: a.length });
    const normal = sum(qs.map((q) => outcome(m, k, S0, base, q)));
    const normalReal = outcome(m, k, S0, base, seed);
    const row = { seed, t: s.t, x: +(m.F[F_B] * dirOf(m.N, k)).toFixed(0), sits: sit.length, normal, normalReal, ax: {} };
    for (const a of axes) {
      const cfg = CFG[a];
      let allowed = new Set(Array.from({ length: 10 }, (_, q) => k * 11 + 1 + q));
      load(m, S0, base);
      if (cfg.n === 2) { const dir = dirOf(m.N, k); let b = -1, bv = -1e9; for (const j of allowed) { if (j === o) continue; const d = Math.hypot(m.px[j] - m.px[o], m.py[j] - m.py[o]); if (d > 30) continue; const v = m.px[j] * dir - 0.3 * d; if (v > bv) { bv = v; b = j; } } allowed = new Set(b < 0 ? [o] : [o, b]); }
      const t0 = performance.now(), best = search(m, k, S0, base, o, allowed, cfg.depth, Array.from({ length: R }, (_, r) => sd(1, r)));
      const ms = performance.now() - t0;
      const res = { ms: Math.round(ms), found: 0 };
      if (best) {
        const val = sum(Array.from({ length: V }, (_, r) => outcome(m, k, S0, base, sd(2, r), best.steps)));
        res.val = val.shot / V;
        if (val.shot >= V / 2) { res.found = 1; res.plan = sum(qs.map((q) => outcome(m, k, S0, base, q, best.steps))); res.real = outcome(m, k, S0, base, seed, best.steps); res.steps = best.steps.map((c) => c.bt);
          if (process.env.XL) { let n = 0; for (let r = 0; r < Q; r++) n += closedLoop(m, k, S0, base, qs[r], best, allowed, cfg.depth, (d) => Array.from({ length: R }, (_, j) => sd(10 + r * 8 + d, j))).shot; res.loop = n / Q; } }
      }
      row.ax[a] = res;
    }
    m.seed = seed; out.push(row);
  }
  return out;
}

if (isMainThread && process.argv[1] && process.argv[1].endsWith('xread.js')) {
  const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const N = +args[0], diff = +args[1], s0 = +(args[2] && !args[2].startsWith('--') ? args[2] : 8000), axes = opt('--axes', 'C,T,TC').split(','), per = +opt('--per', 8);
  let next = 0, alive = 2;
  for (let w = 0; w < 2; w++) {
    const wk = new Worker(new URL(import.meta.url), { workerData: { diff, axes, per } });
    const give = () => { if (next < N) wk.postMessage(s0 + next++); else { wk.terminate(); if (--alive === 0) process.exit(0); } };
    wk.on('message', (rows) => { for (const r of rows) console.log(JSON.stringify({ diff, ...r })); give(); });
    wk.on('error', (e) => { console.error(e); process.exit(1); });
    give();
  }
} else if (!isMainThread) {
  const { diff, axes, per } = workerData;
  parentPort.on('message', (seed) => parentPort.postMessage(study(seed, diff, per, axes)));
}

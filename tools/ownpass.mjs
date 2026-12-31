// 自陣／相手陣のパス成功率と、失敗の内訳。node tools/ownpass.mjs [種の数=24] [能力=6,10,14] [種の開始=1] [指示=std]
//   出し手の位置（自陣＝自分の側の半分／相手陣）で分ける。成功＝そのパスのあと、最初にボールを持つ（止める・蹴る）のが出し手のチーム。
//   出たボール・ファウルは、再開が出し手のチームなら成功。再開の最初のパス（スローイン等）は除く。
//   環境変数 DUMP=ファイル で、弱い球で奪われた場面のコマを JSON に書く。WORKERS で並列数。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { writeFileSync } from 'node:fs';
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, F_B, F_PASS, PHASE, HL, HW, ST, ST_N, SP, EV, dirOf } from '../engine/consts.js';
import { pressureAt } from '../engine/decide.js';
import { rollRoom } from '../engine/geom.js';
import { STYLES } from '../data/styles.js';

const hyp = (a, b) => Math.sqrt(a * a + b * b);
function run({ seed, ab, style, dump }) {
  const tac = STYLES[style].tac;
  const m = createMatch(sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: ab, abilAway: ab, homeTac: tac, awayTac: tac }));
  const N = m.N, F = m.F, out = [], losses = {}, frames = [];
  let cur = null, ring = [], rel = null;
  const stc = () => [ST.HEAVY, ST.CLR, ST.PASS, ST.MISC].map((q) => N[I.ST + q] + N[I.ST + ST_N + q]).concat(N[I.SHOTS] + N[I.SHOTS + 1]);
  const misc = () => N[I.ST + ST.MISC] + N[I.ST + ST_N + ST.MISC];
  for (;;) {
    const sp = N[I.SETP], own0 = N[I.OWN], c0 = stc(), mc = misc(), pk0 = N[I.PASSK], nlog = m.log.length;
    const bv = hyp(F[F_B + 3], F[F_B + 4]);
    if (!stepMatch(m)) break;
    const live = N[I.PHASE] === PHASE.LIVE, newKick = live && N[I.KICKT] === m.t - 1;
    if (dump) { ring.push([m.t, Array.from(m.px), Array.from(m.py), F[F_B], F[F_B + 1], N[I.LAST], Array.from(m.act)]); if (ring.length > 200) ring.shift(); }
    if (cur) {
      const p = cur, k = p.k, last = N[I.LAST];
      p.age++;
      const bx = F[F_B], by = F[F_B + 1], r = p.r;
      const dr = hyp(bx - m.px[r], by - m.py[r]);
      if (!p.first) {
        if (dr < p.minR) { p.minR = dr; p.rAtMin = hyp(m.px[r] - p.tx, m.py[r] - p.ty); }
        const dt_ = hyp(bx - p.tx, by - p.ty); if (dt_ < p.minT) p.minT = dt_;
        if (last !== p.i || (newKick && m.t - 1 !== p.t0)) {
          const along = ((bx - p.x) * p.ux + (by - p.y) * p.uy), lat = Math.abs(-(bx - p.x) * p.uy + (by - p.y) * p.ux);
          p.first = { who: last, own: m.team[last] === k, isR: last === r, along, lat, dT: hyp(bx - p.tx, by - p.ty), v: bv, sec: p.age / 20, fail: misc() > mc, dr: hyp(m.px[r] - p.tx, m.py[r] - p.ty), dR: dr, act: m.act[last] };
        }
      }
      let res = null;
      if (!live) {
        const ev = m.log.slice(nlog).find((e) => e[1] === EV.FOUL || e[1] === EV.OFFSIDE);
        if (ev) res = ev[1] === EV.OFFSIDE ? (ev[2] !== k) : (ev[2] !== k);
        else res = m.team[last] !== k;
        p.how = ev ? (ev[1] === EV.OFFSIDE ? 'offside' : 'foul') : 'out';
      } else if (N[I.OWN] >= 0 && N[I.LAST] !== p.i) res = m.team[N[I.OWN]] === k;
      else if (newKick && m.t - 1 !== p.t0 && misc() === mc && last !== p.i) res = m.team[last] === k; // ワンタッチ・クリア
      else if (p.age > 200) res = m.team[last] === k;
      if (res !== null) {
        p.ok = res;
        if (dump && !res && p.deep && !p.lob && p.vA < 6 && frames.length < 3) frames.push({ p, fr: ring.filter((f) => f[0] >= p.t0 - 4).filter((_, q) => q % 5 === 0).slice(0, 16) });
        out.push(p); cur = null;
      }
    }
    if (newKick && N[I.PASSK] >= 0 && N[I.RECV] >= 0 && m.team[N[I.LAST]] === N[I.PASSK] && !(cur && cur.t0 === m.t - 1)) {
      if (cur) { cur.ok = m.team[N[I.LAST]] === cur.k; out.push(cur); cur = null; }
      const i = N[I.LAST], k = m.team[i], dir = dirOf(N, k), x = F[F_B], y = F[F_B + 1], tx = F[F_PASS], ty = F[F_PASS + 1];
      const D = hyp(tx - x, ty - y) || 1, v0 = hyp(F[F_B + 3], F[F_B + 4]), lob = F[F_B + 5] > 0.1;
      const vAx = Math.min(D < 4 ? 8.5 : D > 32 ? 13 : 8.5 + 0.15 * D, Math.max(2.5, 0.5 * rollRoom(tx, ty, (tx - x) / D, (ty - y) / D)));
      const ux = (tx - x) / D, uy = (ty - y) / D, ang = v0 > 0.1 ? Math.abs(-F[F_B + 3] * uy + F[F_B + 4] * ux) / v0 : 0;
      if (sp === SP.NONE) cur = { seed, t0: m.t - 1, i, k, r: N[I.RECV], x, y, tx, ty, ux, uy, D, v0, lob, vA: lob ? 99 : vAx, ang, latE: ang * D, own: x * dir < 0, deep: x * dir < -17.5, fx: x * dir, back: (tx - x) * dir < -3, press: pressureAt(m, x, y, k), pressT: pressureAt(m, tx, ty, k), age: 0, minR: 99, minT: 99, rAtMin: 0, first: null };
    }
    // パス以外も含めた、ボールの失い方: 持っていたチームが最後に手放した行為と、手放した場所
    const c1 = stc(), inc = (q) => c1[q] > c0[q], last = N[I.LAST], o = live ? N[I.OWN] : -1;
    const set = (k, type, who) => { rel = { k, type, own: F[F_B] * dirOf(N, k) < 0, v: hyp(F[F_B + 3], F[F_B + 4]) }; };
    if (inc(4)) set(m.team[last], 'シュート');
    else if (inc(1)) set(m.team[last], 'クリア');
    else if (inc(2)) set(m.team[last], 'パス');
    else if (inc(0)) set(m.team[last], '運ぶタッチが大きい');
    else if (own0 >= 0 && N[I.OWN] !== own0 && last >= 0 && m.team[last] !== m.team[own0]) set(m.team[own0], N[I.OWN] >= 0 ? '奪われる(きれいなタックル)' : '奪われる(こぼれ・当たり)');
    else if (inc(3) && rel && m.team[last] === rel.k && rel.type !== 'パス') set(rel.k, 'こぼれ球の収め損ね');
    if (!live && rel) { const ev = m.log.slice(nlog).find((e) => e[1] === EV.FOUL || e[1] === EV.OFFSIDE); const lost = ev ? ev[2] === rel.k : m.team[last] === rel.k; if (lost) { const key = (rel.own ? '自陣:' : '相手陣:') + rel.type; losses[key] = (losses[key] || 0) + 1; } rel = null; }
    else if (o >= 0 && rel && m.team[o] !== rel.k) { const key = (rel.own ? '自陣:' : '相手陣:') + rel.type; losses[key] = (losses[key] || 0) + 1; rel = null; }
    else if (o >= 0) rel = null;
  }
  return { out, losses, frames, g: N[I.SCORE] + N[I.SCORE + 1], sh: N[I.SHOTS] + N[I.SHOTS + 1] };
}

export function classify(p) {
  const f = p.first;
  if (!f) return '誰も触らず外へ';
  if (f.own && f.isR) return f.fail ? '受け手のファーストタッチ失敗' : '受けた後すぐ奪われ等';
  if (f.own) return '別の味方が触って失う';
  if (f.along < 4) return '出した直後に引っかかる';
  // 相手が最初に触った
  if (f.lat > 1.5 || p.latE > 2) return '散らばり(蹴りのずれ)で相手へ';
  if (f.dT > 3.5) return 'コース途中でカット';
  return f.dr > 1.5 ? '受け手が着く前に相手が先着' : '受け手の所で競り負け(寄せ)';
}
if (!isMainThread) parentPort.on('message', (j) => parentPort.postMessage(run(j)));
else {
  const [N_ = '24', ABS = '6,10,14', S0 = '1', STYLE = 'std'] = process.argv.slice(2);
  const pool = +process.env.WORKERS || os.cpus().length;
  for (const ab of ABS.split(',').map(Number)) {
    const jobs = []; for (let s = +S0; s < +S0 + +N_; s++) jobs.push({ seed: s, ab, style: STYLE, dump: !!process.env.DUMP });
    const res = await new Promise((ok) => {
      const r = []; let i = 0;
      for (let w_ = 0; w_ < pool; w_++) {
        const w = new Worker(new URL(import.meta.url), { workerData: 1 });
        const next = () => { if (i < jobs.length) w.postMessage(jobs[i++]); else w.terminate(); };
        w.on('message', (x) => { r.push(x); next(); if (r.length === jobs.length) ok(r); }); next();
      }
    });
    const n = res.length, all = res.flatMap((r) => r.out);
    const pct = (a) => a.length ? (100 * a.filter((p) => p.ok).length / a.length).toFixed(1) + '%' : '-';
    const per = (a) => (a.length / n).toFixed(1);
    const own = all.filter((p) => p.own), opp = all.filter((p) => !p.own), deep = all.filter((p) => p.deep);
    console.log(`\n== 能力${ab} ${STYLE} n=${n} 得点計 ${(res.reduce((s, r) => s + r.g, 0) / n).toFixed(2)} S計 ${(res.reduce((s, r) => s + r.sh, 0) / n).toFixed(1)} パス/試合 ${per(all)}`);
    console.log(`成功率 自陣 ${pct(own)} (${per(own)}本) / 相手陣 ${pct(opp)} (${per(opp)}本) / 自陣深く ${pct(deep)} (${per(deep)}本)`);
    const L = {}; for (const r of res) for (const [k, v] of Object.entries(r.losses)) L[k] = (L[k] || 0) + v;
    for (const z of ['自陣:', '相手陣:']) { const e = Object.entries(L).filter(([k]) => k.startsWith(z)).sort((a, b) => b[1] - a[1]); console.log(` ${z}失ったあと相手が持つ ${(e.reduce((s, [, v]) => s + v, 0) / n).toFixed(1)}/試合: ` + e.map(([k, v]) => `${k.slice(z.length)} ${(v / n).toFixed(1)}`).join(' / ')); }
    for (const [name, set] of [['自陣', own], ['相手陣', opp]]) {
      const bad = set.filter((p) => !p.ok), c = {};
      for (const p of bad) { const k = classify(p); c[k] = (c[k] || 0) + 1; }
      console.log(` ${name}の失敗 ${per(bad)}本: ` + Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / n).toFixed(1)}`).join(' / '));
    }
    const grp = (title, keys) => console.log(` 自陣 ${title}: ` + keys.map(([l, f]) => { const a = own.filter(f); return `${l} ${pct(a)}(${per(a)})`; }).join(' '));
    grp('届く速さ', [['浮き球', (p) => p.lob], ['<4m/s', (p) => !p.lob && p.vA < 4], ['4-7', (p) => !p.lob && p.vA >= 4 && p.vA < 7], ['7-9.5', (p) => !p.lob && p.vA >= 7 && p.vA < 9.5], ['9.5+', (p) => !p.lob && p.vA >= 9.5]]);
    grp('距離', [['<10', (p) => p.D < 10], ['10-18', (p) => p.D >= 10 && p.D < 18], ['18-26', (p) => p.D >= 18 && p.D < 26], ['26+', (p) => p.D >= 26]]);
    grp('出し手の圧力', [['0', (p) => p.press < 0.05], ['<0.35', (p) => p.press >= 0.05 && p.press < 0.35], ['0.35+', (p) => p.press >= 0.35]]);
    grp('受け手側の圧力', [['0', (p) => p.pressT < 0.05], ['<0.35', (p) => p.pressT >= 0.05 && p.pressT < 0.35], ['0.35+', (p) => p.pressT >= 0.35]]);
    if (process.env.DUMP) writeFileSync(`${process.env.DUMP}_${ab}.json`, JSON.stringify(res.flatMap((r) => r.frames).slice(0, 8)));
  }
}

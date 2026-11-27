// オフサイドの診断（v45。調べるだけ）。  node tools/offdiag.js [試合数=60] [最初の種=1]
// 味方のキック（球が 6m/s 以上で出る・自チームの最後の接触）の瞬間に「ボールと相手の後ろから2人目より 0.15m 超前」にいた味方が、
// 同じ攻撃の続き（相手が触れない・中断なし・6秒以内）で、あとでボールに触れたのに笛が吹かれなかった場面を、理由別に数える。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { offsideLine, OFF_TOL } = await import(R + 'engine/decide.js');
const C = await import(R + 'engine/consts.js');
const { I, F_B, PHASE, EV, SP, dirOf } = C;
const n = +process.argv[2] || 60, seed0 = +process.argv[3] || 1;
const cnt = {}, ex = {}, tot = { recv: 0, recvOff: 0, recvNear: 0, tgtFlag: 0, kicks: 0, passes: 0, flagged: 0, whistles: 0, offPos: 0 };
const add = (key, clear, e) => { cnt[key] = (cnt[key] || 0) + 1; if (clear) { cnt[key + '|明らか'] = (cnt[key + '|明らか'] || 0) + 1; (ex[key] ||= []).push(e); } };
for (let s = 0; s < n; s++) {
  const seed = seed0 + s, m = createMatch(sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, percept: 1 })); const { N, F, px, team } = m;
  let prevT1T = [N[I.T1T], N[I.T1T + 1]], snap = null, prevSp = 0, prevLog = 0;
  while (stepMatch(m)) {
    const sp0 = prevSp; prevSp = N[I.SETP];
    const t1 = [N[I.T1T], N[I.T1T + 1]];
    const touched = [t1[0] !== prevT1T[0], t1[1] !== prevT1T[1]]; prevT1T = t1;
    let whistle = false; for (; prevLog < m.log.length; prevLog++) if (m.log[prevLog][1] === EV.OFFSIDE) { whistle = true; tot.whistles++; }
    if (N[I.PHASE] !== PHASE.LIVE) { snap = null; continue; }
    if (snap && touched[1 - snap.k]) snap = null; // 相手が触れたら、その攻撃の続きではない
    for (let k = 0; k < 2; k++) {
      if (!touched[k]) continue;
      const p = N[I.T1 + k], o = 1 - k;
      if (touched[o]) { snap = null; continue; }
      // 既にある snap への接触（同じ攻撃の続き）
      if (snap && snap.k === k && m.t - snap.t <= 120 && snap.set.has(p) && p !== snap.q) {
        if (!whistle) {
          const m0 = snap.set.get(p), key = (snap.kind === 'pass' ? (snap.sp ? '再開からのパス' : (snap.flag >> p) & 1 ? (snap.first === p ? '★先に触ったのに笛なし' : '別の選手が先に触った後で関与') : 'マスクに入らず(位置の取り方)') : snap.kind === 'shot' ? 'シュートのあと' : 'パス以外のキック');
          add(key, m0 > 1.0, { seed, t: m.t, min: (snap.t / 1200).toFixed(1), k, p, q: snap.q, margin: m0.toFixed(2), gap: ((m.t - snap.t) / 20).toFixed(1), first: snap.first });
        }
      }
      if (snap && snap.k === k && snap.first < 0 && m.t - snap.t <= 120) {
        snap.first = p; // 最初に触れた選手。オフサイドの位置の味方 q のうち、受けた選手の近く（3m 以内）にいて 1m 超前のものは「関与しうる」
        if (snap.kind === 'pass' && !snap.set.has(p)) {
          const near = [...snap.set].filter(([j, mg]) => mg > 1 && Math.hypot(px[j] - px[p], m.py[j] - m.py[p]) < 3);
          tot.recv++; if (snap.set.size) tot.recvOff++;
          if (near.length) { tot.recvNear++; add('受けた味方の3m以内にオフサイド位置の味方(関与しうる)', true, { seed, min: (m.t / 1200).toFixed(1), k, recv: p, near: near.map(([j, mg]) => j + ':' + mg.toFixed(1)).join(',') }); }
        }
        if (snap.kind === 'pass' && snap.recvT >= 0 && (snap.flag >> snap.recvT) & 1) { tot.tgtFlag++; if (p !== snap.recvT) add('狙った受け手がオフサイド位置→別の味方が先に触れた', true, { seed, min: (m.t / 1200).toFixed(1), k, tgt: snap.recvT, first: p }); }
      }
      // 新しいキック（球が 6m/s 以上）
      const sp = Math.sqrt(F[F_B + 3] ** 2 + F[F_B + 4] ** 2);
      if (sp >= 6 && N[I.OWN] < 0) {
        const dir = dirOf(N, k), line = offsideLine(m, k), kf = F[F_B] * dir, lim = Math.max(line, kf, 0) + OFF_TOL, set = new Map();
        for (let j = k * 11; j < k * 11 + 11; j++) if (j !== p && px[j] * dir > lim) set.set(j, px[j] * dir - lim + OFF_TOL);
        const kind = N[I.SHOTK] === k ? 'shot' : (N[I.RECV] >= 0 && N[I.PASSK] === k) ? 'pass' : 'other';
        tot.kicks++; if (kind === 'pass') tot.passes++; if (set.size) tot.offPos++;
        if (kind === 'pass' && N[I.OFFM]) tot.flagged++;
        snap = { k, t: m.t, q: p, set, kind, sp: sp0 !== SP.NONE && sp0 !== SP.FK && sp0 !== SP.DFK, flag: N[I.OFFM], first: -1, recvT: N[I.RECV] };
      }
    }
    if (snap && m.t - snap.t > 120) snap = null;
  }
}
console.log(`パスを味方が受けた ${(tot.recv/n).toFixed(0)}/試合・うち受け時にオフサイド位置の味方がいた ${(tot.recvOff/n).toFixed(1)}・うち3m以内で1m超 ${(tot.recvNear/n).toFixed(2)}・狙った受け手がオフサイド位置 ${(tot.tgtFlag/n).toFixed(2)}`);
console.log(`試合 ${n}（シード ${seed0}〜）／ 1試合あたり: キック ${(tot.kicks / n).toFixed(0)}・パス ${(tot.passes / n).toFixed(0)}・オフサイドの位置の味方がいたキック ${(tot.offPos / n).toFixed(1)}・うちマスクが立ったパス ${(tot.flagged / n).toFixed(1)}・笛 ${(tot.whistles / n).toFixed(2)}`);
for (const k of Object.keys(cnt).filter((x) => !x.includes('|')).sort()) console.log(`${k}: ${(cnt[k] / n).toFixed(2)}/試合（計 ${cnt[k]}）・うち 1m 超（明らか）${cnt[k + '|明らか'] || 0}`);
for (const k of Object.keys(ex)) { console.log('例 ' + k); for (const e of ex[k].slice(0, 6)) console.log('  ', JSON.stringify(e)); }

// ファーストタッチの失敗・ワンタッチの測定（v25）。  node tools/ot.js [試合数=30] [最初の種=1]
//   環境変数: TACH=line=1,pressZone=1,pressPower=1,onLose=1（チーム0=ホームに指示。高プレス側）／ TACA=…（チーム1に指示）／ R=別の版の engine の場所（file URL。比較用）
// 出力（1チーム1試合）: 受けたパス・ファーストタッチの失敗を、受け手の圧力（6m以内の相手の近さの合計。受け手の動き出し補正なし）ごとに。失敗した後に味方が持つ割合。
//   パスの宛先の圧力の分布（高プレスで、圧力の高い受け手へのパスが捨てられていないか）。ワンタッチ（ST.OT があれば）の数と、そのあとに味方が持つ割合。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const C = await import(R + 'engine/consts.js');
const { I, ST, ST_N, F_B, F_PASS } = C;
const n = +process.argv[2] || 30, seed0 = +process.argv[3] || 1;
const parse = (s) => (s ? Object.fromEntries(s.split(',').map((x) => x.split('=')).map(([k, v]) => [k, +v])) : {});
const o = { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: undefined, homeTac: parse(process.env.TACH), awayTac: parse(process.env.TACA), percept: 1 };
const BK = [0.3, 0.6, 0.9, 1.2, 9]; // 圧力の区切り
const bucket = (p) => { for (let b = 0; b < BK.length; b++) if (p < BK[b]) return b; return BK.length - 1; };
const mk = () => BK.map(() => ({ ok: 0, fail: 0, keep: 0, lose: 0, none: 0 }));
const rec = [mk(), mk()], tgt = [BK.map(() => 0), BK.map(() => 0)], otS = [{ n: 0, keep: 0, lose: 0, none: 0, shot: 0 }, { n: 0, keep: 0, lose: 0, none: 0, shot: 0 }];
const pressAt = (m, x, y, k) => { let p = 0; for (let j = (1 - k) * 11; j < (1 - k) * 11 + 11; j++) { const d2 = (m.px[j] - x) ** 2 + (m.py[j] - y) ** 2; if (d2 < 36) p += 1 - Math.sqrt(d2) / 6; } return Math.min(1.5, p); };
const HAS_OT = ST.OT !== undefined;
const otShots = []; let totShots = [0, 0], totGoals = [0, 0], otGoals = [0, 0], otSot = [0, 0], totSot = [0, 0];
let passes = [0, 0], passOk = [0, 0], misc = [0, 0], otShot = [0, 0], otAir = [0, 0], shots = [0, 0];
for (let s = 0; s < n; s++) {
  const m = createMatch(sampleInput(seed0 + s, o)); const { N, team, F } = m;
  let prev = { pass: [0, 0], ok: [0, 0], misc: [0, 0], ot: [0, 0], sh: [0, 0], z: 0 }; const pend = [];
  while (stepMatch(m)) {
    for (let k = 0; k < 2; k++) {
      const b = I.ST + k * ST_N;
      const pa = N[b + ST.PASS], ok = N[b + ST.PASSOK], mi = N[b + ST.MISC], ot = HAS_OT ? N[b + ST.OT] : 0;
      if (pa > prev.pass[k]) { // パスを出した（宛先の圧力）
        tgt[k][bucket(pressAt(m, F[F_PASS], F[F_PASS + 1], k))]++;
      }
      if (ok > prev.ok[k]) { const q = N[I.OWN]; if (q >= 0 && team[q] === k) rec[k][bucket(pressAt(m, m.px[q], m.py[q], k))].ok++; }
      if (mi > prev.misc[k]) { const q = N[I.LAST]; if (q >= 0) { const bk = bucket(pressAt(m, m.px[q], m.py[q], k)); rec[k][bk].fail++; pend.push({ t: m.t, k, bk, type: 0 }); } }
      if (ot > prev.ot[k]) { if (N[I.SHOTS + k] > prev.sh[k]) { otShot[k]++; otShots.push({ t: m.t, who: N[I.LAST], k, sot: N[I.ST + k * ST_N + ST.SOT], goal: 0 }); } if (prev.z > 0.9) otAir[k]++; otS[k].n++; pend.push({ t: m.t, k, type: 1, sh: N[I.SHOTS + k] }); }
      prev.pass[k] = pa; prev.ok[k] = ok; prev.misc[k] = mi; prev.ot[k] = ot; prev.sh[k] = N[I.SHOTS + k];
    }
    prev.z = F[F_B + 2];
    const own = N[I.OWN];
    for (let i = pend.length - 1; i >= 0; i--) {
      const p = pend[i];
      if (p.t === m.t) continue;
      let res = '';
      if (own >= 0 && m.t > p.t + 1 && m.t - p.t < 120) res = team[own] === p.k ? 'keep' : 'lose';
      else if (m.t - p.t >= 120) res = 'none';
      if (!res) continue;
      if (p.type === 0) rec[p.k][p.bk][res]++; else { otS[p.k][res]++; if (N[I.SHOTS + p.k] > p.sh) otS[p.k].shot++; }
      pend.splice(i, 1);
    }
  }
  for (const e of m.log) if (e[1] === C.EV.GOAL) { totGoals[e[2]]++; for (const o of otShots) if (o.k === e[2] && o.who === e[3] && e[0] - o.t >= 0 && e[0] - o.t < 100 && !o.goal) { o.goal = 1; otGoals[o.k]++; } }
  otShots.length = 0;
  for (let k = 0; k < 2; k++) { totShots[k] += N[I.SHOTS + k]; passes[k] += N[I.ST + k * ST_N + ST.PASS]; passOk[k] += N[I.ST + k * ST_N + ST.PASSOK]; misc[k] += N[I.ST + k * ST_N + ST.MISC]; }
}
const f1s = (x) => (x / n / 2).toFixed(1);
console.log(`ワンタッチのシュート ${f1s(otShot[0] + otShot[1])}本/チーム試合 → 得点 ${f1s(otGoals[0] + otGoals[1])}（1本あたり ${((otGoals[0] + otGoals[1]) / Math.max(1, otShot[0] + otShot[1])).toFixed(3)}） ／ 全シュート ${f1s(totShots[0] + totShots[1])}本 → 得点 ${f1s(totGoals[0] + totGoals[1])}（1本あたり ${((totGoals[0] + totGoals[1]) / Math.max(1, totShots[0] + totShots[1])).toFixed(3)}）`);
const f1 = (x) => (x / n).toFixed(1), pc = (a, b) => (b ? (100 * a / b).toFixed(0) : '-') + '%';
for (let k = 0; k < 2; k++) {
  console.log(`チーム${k}${k === 0 && process.env.TACH ? '（指示あり）' : ''}  n=${n} 1試合: パス ${f1(passes[k])}（成功 ${f1(passOk[k])}）  ファーストタッチ失敗 ${f1(misc[k])}${HAS_OT ? `  ワンタッチ ${f1(otS[k].n)}（うちシュート ${f1(otShot[k])}・空中 ${f1(otAir[k])}／そのあと味方が持つ ${pc(otS[k].keep, otS[k].n)}・相手 ${pc(otS[k].lose, otS[k].n)}・シュート ${pc(otS[k].shot, otS[k].n)}）` : ''}`);
  console.log('  受け手の圧力   ' + BK.map((b, i) => `<${b === 9 ? '∞' : b}`).join('       '));
  console.log('  受けた回数/試合 ' + rec[k].map((r) => f1(r.ok + r.fail).padStart(5)).join('    '));
  console.log('  失敗率          ' + rec[k].map((r) => pc(r.fail, r.ok + r.fail).padStart(5)).join('    '));
  console.log('  失敗後 味方が持つ ' + rec[k].map((r) => pc(r.keep, r.fail).padStart(4)).join('    ') + '   （相手 ' + rec[k].map((r) => pc(r.lose, r.fail)).join(' ') + '）');
  const tot = tgt[k].reduce((a, b) => a + b, 0);
  console.log('  パスの宛先の圧力 ' + tgt[k].map((v) => pc(v, tot).padStart(4)).join('    ') + `   （宛先の圧力 0.9 以上: ${pc(tgt[k][3] + tgt[k][4] + tgt[k][2] * 0, tot)}）`);
}

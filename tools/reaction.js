// スルーパスへの反応の測定（B37-C。読み取りだけ。engine/ の挙動・digest は変えない）
//   node tools/reaction.js [試合数=10] [最初の種=1]   調整は 1〜99999・確認は 100000 以上。DUMP=1 で事例を1行ずつ
//   R0=別の版の engine の根（例 R0=file:///tmp/base/）で「同じ場面での比較」: R0 の版で試合を進め、スルーパスを蹴った瞬間の状態を、こちらの版にも restore して同じ飛行を進め、両方を数える（B37b）
//   BREAK=1 で「向かわず」の切り分け（反応前に終わった／目標が P* でない〔そのときの役割〕／目標は P* 向きだが遅い）と、球速・P* までの時間・役割の切り替わり別の向かわず%
// スルーパス: 蹴ったあと、受け手の位置より 4m 以上前（攻撃方向）に狙いがあり、地面のパス（高さ 1.8m 以下）。
// 最短点 P*: 蹴った瞬間の位置・速度から、実際に飛んだボールの通り道（飛行の終わりまでの各 tick の位置。高さ 1.8m 超の点は除く〔B37b〕）のうち、
//   「timeToCoverV(距離−R_CTRL, 向かう速度成分, vmax, acc) ≤ 経過時間」を最初に満たす点（反応の遅れは含めない＝選手の本来の最短）。
// 向かい始め: 蹴ってから、P* まで 1m 以内（すでにいる）または 速さ ≥ 1.5m/s かつ速度の向きと P* への向きの角が 45°以内（cos ≥ 0.7）になった最初の tick（遅れ = tick 差 × DT）。
//   P* に最初から向かっている選手は 0 秒。飛行の終わりまでに向かい始めなかったものは「向かわず」。
// 待った: 向かい始めがボールの速さが 4m/s を下回ったあと、または向かわず（減速を待った・触れずに終わった）。
// 役割: 受け手／攻撃の周り（蹴った人・受け手以外の味方で P* に最も早く着けた人）／守備の最短（相手の外野手で P* に最も早く着けた人）／
//   守備のPRESS（蹴ってから 0.5秒後に ACT.PRESS だった相手の外野手のうち狙いに最も近い人）。P* に飛行中に着けない選手は件数に数えない（届かず）。
// 飛行の終わり: 次のキック・誰かの保持・受け手指定の解除・蹴ってから 4秒。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { I, F_B, F_PASS, ACT, DT, dirOf } = await import(R + 'engine/consts.js');
const { NAB, AB } = await import(R + 'engine/abil.js');
const { REACT_BASE } = await import(R + 'engine/geom.js');
const ZF = process.env.Z !== '0'; // 頭より高い（1.8m 超）ボールの点は P* にしない（Z=0 で旧来の数え方）
const BREAK = !!process.env.BREAK, ACTN = Object.keys(ACT), BK = new Map(); const bk = (key, never) => { const e = BK.get(key) || [0, 0]; e[0]++; if (never) e[1]++; BK.set(key, e); };
const { R_CTRL, timeToCoverV } = await import(R + 'engine/geom.js');
const n = +process.argv[2] || 10, seed0 = +process.argv[3] || 1, DUMP = !!process.env.DUMP, t0 = Date.now();
const ROLES = ['受け手', '攻撃の周り', '守備の最短', '守備のPRESS'];
const dat = ROLES.map(() => ({ delay: [], wait: 0, never: 0, n: 0, unreach: 0 })), dat2 = ROLES.map(() => ({ delay: [], wait: 0, never: 0, n: 0, unreach: 0 }));
let thr = 0, flights = 0;
const R0 = process.env.R0, E1 = await import(R + 'engine/match.js'), E0 = R0 ? await import(R0 + 'engine/match.js') : null;
const dat0 = ROLES.map(() => ({ delay: [], wait: 0, never: 0, n: 0, unreach: 0 })), dat02 = ROLES.map(() => ({ delay: [], wait: 0, never: 0, n: 0, unreach: 0 }));
let cur = [dat, dat2], cur0 = null;
// 3つ目の数え方 M3（毎tick）: 飛行中の各 tick で、いまのボールを「誰も触らない」として ball.js の stepBall で 3秒先まで進めた通り道（高さ 1.8m 超は除く）の上で、
// 選手がいまの位置・速度から最短で触れる点 Pt を求め、その tick に Pt へ向かっているか（Pt まで 1m 以内、または速さ ≥1.5m/s かつ 45°以内）を数える。
// 受け手より 0.3秒以上遅くしか触れない人の正解は、受け手が触る点（守備はそこへ寄せる。攻撃の周りは数えない）。反応前の tick は数えない。飛行の長さや、誰が先に触ったかで件数が変わりにくい。役割は tick ごと（攻撃の周り・守備の最短＝その tick で Pt に最も早い人、PRESS＝その tick の ACT.PRESS 全員）
const { stepBall, BALL_EV } = await import(R + 'engine/ball.js');
const M3N = ['受け手', '攻撃の周り', '守備の最短', '守備のPRESS'], m3a = [[0, 0], [0, 0], [0, 0], [0, 0]], m3b = [[0, 0], [0, 0], [0, 0], [0, 0]];
const FB = new Float64Array(6), FP = new Float64Array(61 * 3);
function m3tick(m, fl, acc) {
  const F = m.F; for (let q = 0; q < 6; q++) FB[q] = F[F_B + q];
  let L = 0; FP[0] = FB[0]; FP[1] = FB[1]; FP[2] = FB[2];
  for (L = 1; L <= 60; L++) { const ev = stepBall(FB, 0, DT); FP[L * 3] = FB[0]; FP[L * 3 + 1] = FB[1]; FP[L * 3 + 2] = FB[2]; if (ev !== BALL_EV.NONE) break; }
  const el = (m.t - fl.t0) * DT;
  const pt = (i) => { for (let s = 1; s <= L && s <= 60; s++) { if (FP[s * 3 + 2] > 1.8) continue; const dx = FP[s * 3] - m.px[i], dy = FP[s * 3 + 1] - m.py[i], d = Math.hypot(dx, dy);
    if (timeToCoverV(d - R_CTRL, d > 0.5 ? Math.max(0, (m.vx[i] * dx + m.vy[i] * dy) / d) : 0, m.vmax[i], m.acc[i]) <= s * DT) return s; } return -1; };
  const toward = (i, s) => { const dx = FP[s * 3] - m.px[i], dy = FP[s * 3 + 1] - m.py[i], d = Math.hypot(dx, dy), sp = Math.hypot(m.vx[i], m.vy[i]); return d < 1.0 || (sp >= 1.5 && (m.vx[i] * dx + m.vy[i] * dy) / (sp * d) >= 0.7); };
  const add = (c, i, s) => { acc[c][0]++; const nt = !toward(i, s); if (nt) acc[c][1]++; if (BREAK && acc === m3a) bk(`M3 ${M3N[c]}|役割 ${ACTN[m.act[i]]}`, nt); };
  const k = fl.k, ok = k * 11, od = (1 - k) * 11, sr = pt(fl.r), lim = sr > 0 ? sr + 6 : 99; // 受け手より 0.3秒以上遅い人は、受け手が触る点（受け手の Pt）を目標の正解とする（守備）／数えない（攻撃の周り）
  if (el >= 0.1 && sr > 0) add(0, fl.r, sr);
  let ba = 99, bi = -1; if (el >= 0.1) for (let j = ok + 1; j < ok + 11; j++) if (j !== fl.r && j !== fl.kicker) { const s = pt(j); if (s > 0 && s < ba) { ba = s; bi = j; } }
  if (bi >= 0 && ba <= lim) add(1, bi, ba);
  let bd = 99, bj = -1;
  for (let j = od + 1; j < od + 11; j++) { if (el < REACT_BASE - 0.1 + 0.02 * (20 - m.ab[j * NAB + AB.ANT])) continue; const s = pt(j); if (s > 0 && s < bd) { bd = s; bj = j; } if (s > 0 && m.act[j] === ACT.PRESS) add(3, j, s > lim ? sr : s); }
  if (bj >= 0) add(2, bj, bd > lim ? sr : bd);
}
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
function onPath(fl, i, u0, len, s) { // 目標が通り道（P* 以降）の上か。上なら P* から何秒後の点か
  const u = Math.min(len - 1, u0 + ((len - u0) >> 1)); if (!fl.tg[u]) return 'B2 目標が通り道の外';
  const tx = fl.tg[u][i * 2], ty = fl.tg[u][i * 2 + 1]; let bd = 1e9, bs = -1;
  for (let w = 0; w < len; w++) { const d = Math.hypot(fl.bp[w][0] - tx, fl.bp[w][1] - ty); if (d < bd) { bd = d; bs = w; } }
  if (bd > 1.5) return `B2 目標が通り道の外(${ACTN[fl.ac[u][i]]})`;
  const dt = (bs - s) * DT; return `B1 目標は通り道の上 P*${dt < 0 ? 'より前' : dt <= 0.3 ? '+0〜0.3s' : dt <= 0.6 ? '+0.3〜0.6s' : '+0.6s超'}`;
}
function brk(m, fl, c, i, s, len, on) { // 切り分け（BREAK=1）
  const R0 = ROLES[c], nv = on < 0, rs0 = m.team[i] === fl.k ? 0.1 : REACT_BASE - 0.1 + 0.02 * (20 - m.ab[i * NAB + AB.ANT]), u0 = Math.ceil(rs0 / DT);
  const v0 = fl.vb[0], vbk = v0 < 10 ? '<10' : v0 < 14 ? '10-14' : v0 < 18 ? '14-18' : '18+';
  bk(`${R0}|球速 ${vbk}`, nv); bk(`${R0}|P*まで ${s * DT < 0.5 ? '<0.5' : s * DT < 1 ? '0.5-1' : s * DT < 1.5 ? '1-1.5' : '1.5+'}s`, nv);
  let chg = 0, pt = 0, nt = 0, sl = 0, cl = 0; const ac = new Map();
  for (let u = u0; u < len && fl.ac[u]; u++) {
    const a = fl.ac[u][i]; if (u > u0 && a !== fl.ac[u - 1][i]) chg++; ac.set(a, (ac.get(a) || 0) + 1);
    const q = fl.tr[u], x = q[i * 4], y = q[i * 4 + 1], tx = fl.tg[u][i * 2], ty = fl.tg[u][i * 2 + 1], dx = fl.bp[s][0] - x, dy = fl.bp[s][1] - y, d = Math.hypot(dx, dy) || 1;
    const gx = tx - x, gy = ty - y, g = Math.hypot(gx, gy) || 1, tp = Math.hypot(tx - fl.bp[s][0], ty - fl.bp[s][1]);
    if (tp < 1.5 || (gx * dx + gy * dy) / (g * d) >= 0.7) pt++;
    if (Math.hypot(q[i * 4 + 2], q[i * 4 + 3]) < 1.5) sl++;
    cl += (q[i * 4 + 2] * dx + q[i * 4 + 3] * dy) / d; nt++;
  }
  let am = -1, an = -1; for (const [a, v] of ac) if (v > an) { an = v; am = a; }
  bk(`${R0}|切替 ${chg === 0 ? '0' : chg <= 2 ? '1-2' : '3+'}`, nv); bk(`${R0}|主な役割 ${ACTN[am] ?? '-'}`, nv);
  if (!nv) return;
  const cat = len * DT <= rs0 + 0.15 ? 'A 反応前に飛行が終わる' : pt < nt * 0.5 ? onPath(fl, i, u0, len, s) : pt < nt * 0.5 ? `B 目標が P* でない(${ACTN[am]})` : sl > nt * 0.5 ? 'C 目標は P* 向き・遅い(<1.5m/s)' : 'D その他（向きのずれ等）';
  bk(`${R0}|向かわずの内訳 ${cat}`, true);
  if (process.env.DUMPB === R0) { const u = Math.min(len - 1, u0 + 4), q = fl.tr[u], f = (v) => v.toFixed(1); console.log(R0, cat, `飛行${f(len * DT)}s P*@${f(s * DT)}s 球0(${f(fl.bp[0][0])},${f(fl.bp[0][1])}) v${f(fl.vb[0])} P*(${f(fl.bp[s][0])},${f(fl.bp[s][1])}) 狙い(${f(fl.pass[0])},${f(fl.pass[1])}) 選手0(${f(fl.p0[i * 4])},${f(fl.p0[i * 4 + 1])} v ${f(fl.p0[i * 4 + 2])},${f(fl.p0[i * 4 + 3])}) u${u}:選手(${f(q[i * 4])},${f(q[i * 4 + 1])} v ${f(q[i * 4 + 2])},${f(q[i * 4 + 3])}) 目標(${f(fl.tg[u][i * 2])},${f(fl.tg[u][i * 2 + 1])}) 役割${ACTN[fl.ac[u][i]]}`); } if (nt && cl / nt >= 1) bk(`${R0}|向かわずだが P* へ平均1m/s 以上で近づく`, true);
}
// 反応後の最短点 P*r（2つ目の数え方）: 反応の遅れ（REACT_BASE と ANT。パスを出した側は 0.1秒）が過ぎた tick の位置・速度から、P* と同じ式で求める。
// 設計どおりの反応の遅れを除いて、「反応したあと最短点へ向かったか」を数える（1つ目の P* は遅れを含めないので、守備は反応前に向かえない点を指すことがある）
function rsOf(m, fl, i) { return m.team[i] === fl.k ? 0.1 : REACT_BASE - 0.1 + 0.02 * (20 - m.ab[i * NAB + AB.ANT]); }
function finish2(m, fl) {
  const len = fl.bp.length; if (len < 3) return;
  const reach = (i) => { const u0 = Math.ceil(rsOf(m, fl, i) / DT - 1e-9); if (u0 >= len - 1 || !fl.tr[u0]) return -1; const q = fl.tr[u0];
    const px = q[i * 4], py = q[i * 4 + 1], vx = q[i * 4 + 2], vy = q[i * 4 + 3];
    for (let s = u0 + 1; s < len; s++) { if (ZF && fl.bp[s][2] > 1.8) continue; const dx = fl.bp[s][0] - px, dy = fl.bp[s][1] - py, d = Math.hypot(dx, dy);
      if (timeToCoverV(d - R_CTRL, d > 0.5 ? Math.max(0, (vx * dx + vy * dy) / d) : 0, m.vmax[i], m.acc[i]) <= (s - u0) * DT) return s; }
    return -1; };
  const k = fl.k, ok = k * 11, od = (1 - k) * 11, pick = [fl.r, -1, -1, fl.press]; let ba = 1e9, bd = 1e9;
  for (let j = ok + 1; j < ok + 11; j++) if (j !== fl.r && j !== fl.kicker) { const s = reach(j); if (s >= 0 && s < ba) { ba = s; pick[1] = j; } }
  for (let j = od + 1; j < od + 11; j++) { const s = reach(j); if (s >= 0 && s < bd) { bd = s; pick[2] = j; } }
  for (let c = 0; c < 4; c++) {
    const i = pick[c]; if (i < 0) continue;
    const s = reach(i), D = cur[1][c]; if (s < 0) { D.unreach++; continue; }
    D.n++; const u0 = Math.ceil(rsOf(m, fl, i) / DT - 1e-9); let on = -1;
    for (let u = u0; u < len; u++) { const q = fl.tr[u]; if (!q) break;
      const vx = q[i * 4 + 2], vy = q[i * 4 + 3], sp = Math.hypot(vx, vy), dx = fl.bp[s][0] - q[i * 4], dy = fl.bp[s][1] - q[i * 4 + 1], d = Math.hypot(dx, dy);
      if (d < 1.0 || (sp >= 1.5 && (vx * dx + vy * dy) / (sp * d) >= 0.7)) { on = u; break; } }
    if (on < 0 && process.env.DUMP2 === ROLES[c]) { const f = (v) => v.toFixed(1), u = Math.min(len - 1, u0 + 3), q = fl.tr[u]; console.log(ROLES[c], `t${fl.t0} 飛行${f(len * DT)}s 反応${f(u0 * DT)} P*r@${f(s * DT)} (${f(fl.bp[s][0])},${f(fl.bp[s][1])}) u${u}: 位置(${f(q[i * 4])},${f(q[i * 4 + 1])}) v(${f(q[i * 4 + 2])},${f(q[i * 4 + 3])}) 目標(${f(fl.tg[u][i * 2])},${f(fl.tg[u][i * 2 + 1])}) ${ACTN[fl.ac[u][i]]}`); }
    if (on < 0) { D.never++; D.wait++; continue; }
    D.delay.push((on - u0) * DT); if (fl.vb[on] < 4) D.wait++;
  }
}
function finish(m, fl) {
  finish2(m, fl);
  const len = fl.bp.length; if (len < 3) return;
  const reach = (i) => { // 選手 i の P*（bp の添字）。無ければ -1
    const px = fl.p0[i * 4], py = fl.p0[i * 4 + 1], vx = fl.p0[i * 4 + 2], vy = fl.p0[i * 4 + 3];
    for (let s = 1; s < len; s++) {
      if (ZF && fl.bp[s][2] > 1.8) continue; const dx = fl.bp[s][0] - px, dy = fl.bp[s][1] - py, d = Math.hypot(dx, dy);
      if (timeToCoverV(d - R_CTRL, d > 0.5 ? Math.max(0, (vx * dx + vy * dy) / d) : 0, m.vmax[i], m.acc[i]) <= s * DT) return s;
    }
    return -1;
  };
  const k = fl.k, ok = k * 11, od = (1 - k) * 11;
  const pick = [fl.r, -1, -1, fl.press]; let ba = 1e9, bd = 1e9;
  for (let j = ok + 1; j < ok + 11; j++) if (j !== fl.r && j !== fl.kicker) { const s = reach(j); if (s >= 0 && s < ba) { ba = s; pick[1] = j; } }
  for (let j = od + 1; j < od + 11; j++) { const s = reach(j); if (s >= 0 && s < bd) { bd = s; pick[2] = j; } }
  for (let c = 0; c < 4; c++) {
    const i = pick[c]; if (i < 0) continue;
    const s = reach(i), D = cur[0][c];
    if (s < 0) { D.unreach++; continue; }
    D.n++;
    let on = -1;
    for (let u = 0; u < len; u++) {
      const q = fl.tr[u]; if (!q) break;
      const vx = q[i * 4 + 2], vy = q[i * 4 + 3], sp = Math.hypot(vx, vy), dx = fl.bp[s][0] - q[i * 4], dy = fl.bp[s][1] - q[i * 4 + 1], d = Math.hypot(dx, dy);
      if (d < 1.0 || (sp >= 1.5 && (vx * dx + vy * dy) / (sp * d) >= 0.7)) { on = u; break; } // 1m 以内＝すでに P* にいる
    }
    if (BREAK) brk(m, fl, c, i, s, len, on);
    if (on < 0) { D.never++; D.wait++; if (DUMP) console.log(ROLES[c], '向かわず', 'P*', (s * DT).toFixed(2), 's'); continue; }
    D.delay.push(on * DT);
    if (fl.vb[on] < 4) D.wait++;
    if (DUMP) console.log(ROLES[c], '遅れ', (on * DT).toFixed(2), 's  P*', (s * DT).toFixed(2), 's  球速', fl.vb[on].toFixed(1));
  }
}
function tracker(m) { // 1つの試合 m のスルーパスの飛行を追う（step ごとに呼ぶ）。start で蹴った瞬間を見つけ、飛行が終わったら finish
  const { F, N } = m;
  const tsnap = () => { const a = new Float64Array(44); for (let i = 0; i < 22; i++) { a[i * 2] = m.tx[i]; a[i * 2 + 1] = m.ty[i]; } return a; };
  const snap = () => { const a = new Float64Array(44); for (let i = 0; i < 22; i++) { a[i * 4] = m.px[i]; a[i * 4 + 1] = m.py[i]; a[i * 4 + 2] = m.vx[i]; a[i * 4 + 3] = m.vy[i]; } return a; };
  const T = { fl: null, lastK: -1 };
  T.cont = (ds) => { // 飛行中なら1tick分を記録。終わったら数える。戻り値: まだ飛行中か
    const fl = T.fl; if (!fl) return false;
    const kt = N[I.KICKT], el = m.t - fl.t0, done = N[I.RECV] !== fl.r || N[I.OWN] >= 0 || kt !== fl.kt || el > 80;
    if (done) { cur = ds; finish(m, fl); T.fl = null; return false; }
    m3tick(m, fl, ds[0] === dat ? m3a : m3b);
    fl.bp.push([F[F_B], F[F_B + 1], F[F_B + 2]]); fl.tr.push(snap()); if (BREAK) { fl.ac.push(Uint8Array.from(m.act.subarray(0, 22))); fl.tg.push(tsnap()); } fl.vb.push(Math.hypot(F[F_B + 3], F[F_B + 4]));
    if (el === 10 && fl.press < 0) { // 0.5秒後の PRESS 役（狙いに最も近い相手の外野手）
      let bd = 1e9; const od = (1 - fl.k) * 11;
      for (let j = od + 1; j < od + 11; j++) if (m.act[j] === ACT.PRESS) { const d = Math.hypot(m.px[j] - F[F_PASS], m.py[j] - F[F_PASS + 1]); if (d < bd) { bd = d; fl.press = j; } }
    }
    return true;
  };
  T.start = (count) => { // 蹴った瞬間ならスルーパスの飛行を始める。戻り値: 始めたか
    const kt = N[I.KICKT]; if (T.fl || kt === T.lastK) return false;
    T.lastK = kt;
    if (!(N[I.RECV] >= 0 && N[I.PASSK] >= 0 && F[F_B + 2] < 1.8)) return false;
    if (count) flights++;
    const r = N[I.RECV], k = N[I.PASSK], dir = dirOf(N, k);
    if (!((F[F_PASS] - m.px[r]) * dir >= 4 && m.team[r] === k)) return false;
    let kicker = -1; for (let j = k * 11; j < k * 11 + 11; j++) if (N[I.OWN] === j) kicker = j;
    if (count) thr++;
    T.fl = { t0: m.t, kt, r, k, kicker, press: -1, bp: [[F[F_B], F[F_B + 1], F[F_B + 2]]], tr: [snap()], vb: [Math.hypot(F[F_B + 3], F[F_B + 4])], p0: snap(), pass: [F[F_PASS], F[F_PASS + 1]], ac: [Uint8Array.from(m.act.subarray(0, 22))], tg: [tsnap()] };
    return true;
  };
  return T;
}
for (let sd = 0; sd < n; sd++) {
  const inp = sampleInput(seed0 + sd, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 });
  if (!E0) { const m = createMatch(inp), T = tracker(m); while (stepMatch(m)) { T.cont([dat, dat2]); T.start(true); } continue; }
  const m0 = E0.createMatch(inp), m1 = E1.createMatch(inp), T0 = tracker(m0), T1 = tracker(m1);
  while (E0.stepMatch(m0)) {
    T0.cont([dat0, dat02]);
    if (T0.start(true)) { // 同じ状態から、こちらの版でも同じ飛行を進める
      E1.restore(m1, E0.snapshot(m0)); T1.fl = null; T1.lastK = -1; T1.start(false);
      while (T1.fl && E1.stepMatch(m1)) T1.cont([dat, dat2]);
    }
  }
}
console.log(`試合${n}（種 ${seed0}〜）所要 ${((Date.now() - t0) / 1000).toFixed(0)}秒  パス ${flights}・スルーパス ${thr}（1試合 ${(thr / n).toFixed(1)}）`);
console.log('役割 | 件数 | 遅れ 中央値 | p90 | 向かわず% | 待った%（向かい始めが球速<4m/s 後、または向かわず）| 届かず');
const show = (dd) => ROLES.forEach((nm, c) => { const D = dd[c], nn = D.n; console.log(`${nm} | ${nn} | ${pct(D.delay, 0.5).toFixed(2)}s | ${pct(D.delay, 0.9).toFixed(2)}s | ${(100 * D.never / Math.max(1, nn)).toFixed(1)}% | ${(100 * D.wait / Math.max(1, nn)).toFixed(1)}% | ${D.unreach}`); });
if (E0) { console.log('── 基準の版（R0）'); show(dat0); console.log('反応後の最短点 P*r'); show(dat02); console.log('── こちらの版（同じ場面から）'); }
show(dat);
console.log('反応後の最短点 P*r で数えた場合（遅れは反応後から）');
show(dat2);
const s3 = (a) => M3N.map((nm, c) => `${nm} ${(100 * a[c][1] / Math.max(1, a[c][0])).toFixed(1)}%（${a[c][0]}tick）`).join('／');
console.log('M3 毎tick 向かわず%: ' + s3(m3a) + (E0 ? '\nM3 基準の版: ' + s3(m3b) : ''));
if (BREAK) { const ks = [...BK.keys()].sort(); for (const key of ks) { const [a, b] = BK.get(key), [r, x] = key.split('|'); console.log(x.startsWith('向かわず') ? `${r} | ${x} | ${a}` : `${r} | ${x} | ${a}件 | 向かわず ${(100 * b / a).toFixed(1)}%`); } }

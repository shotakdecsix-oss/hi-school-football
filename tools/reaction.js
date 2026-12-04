// スルーパスへの反応の測定（B37-C。読み取りだけ。engine/ の挙動・digest は変えない）
//   node tools/reaction.js [試合数=10] [最初の種=1]   調整は 1〜99999・確認は 100000 以上。DUMP=1 で事例を1行ずつ
// スルーパス: 蹴ったあと、受け手の位置より 4m 以上前（攻撃方向）に狙いがあり、地面のパス（高さ 1.8m 以下）。
// 最短点 P*: 蹴った瞬間の位置・速度から、実際に飛んだボールの通り道（飛行の終わりまでの各 tick の位置）のうち、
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
const { R_CTRL, timeToCoverV } = await import(R + 'engine/geom.js');
const n = +process.argv[2] || 10, seed0 = +process.argv[3] || 1, DUMP = !!process.env.DUMP, t0 = Date.now();
const ROLES = ['受け手', '攻撃の周り', '守備の最短', '守備のPRESS'];
const dat = ROLES.map(() => ({ delay: [], wait: 0, never: 0, n: 0, unreach: 0 }));
let thr = 0, flights = 0;
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
function finish(m, fl) {
  const len = fl.bp.length; if (len < 3) return;
  const reach = (i) => { // 選手 i の P*（bp の添字）。無ければ -1
    const px = fl.p0[i * 4], py = fl.p0[i * 4 + 1], vx = fl.p0[i * 4 + 2], vy = fl.p0[i * 4 + 3];
    for (let s = 1; s < len; s++) {
      const dx = fl.bp[s][0] - px, dy = fl.bp[s][1] - py, d = Math.hypot(dx, dy);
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
    const s = reach(i), D = dat[c];
    if (s < 0) { D.unreach++; continue; }
    D.n++;
    let on = -1;
    for (let u = 0; u < len; u++) {
      const q = fl.tr[u]; if (!q) break;
      const vx = q[i * 4 + 2], vy = q[i * 4 + 3], sp = Math.hypot(vx, vy), dx = fl.bp[s][0] - q[i * 4], dy = fl.bp[s][1] - q[i * 4 + 1], d = Math.hypot(dx, dy);
      if (d < 1.0 || (sp >= 1.5 && (vx * dx + vy * dy) / (sp * d) >= 0.7)) { on = u; break; } // 1m 以内＝すでに P* にいる
    }
    if (on < 0) { D.never++; D.wait++; if (DUMP) console.log(ROLES[c], '向かわず', 'P*', (s * DT).toFixed(2), 's'); continue; }
    D.delay.push(on * DT);
    if (fl.vb[on] < 4) D.wait++;
    if (DUMP) console.log(ROLES[c], '遅れ', (on * DT).toFixed(2), 's  P*', (s * DT).toFixed(2), 's  球速', fl.vb[on].toFixed(1));
  }
}
for (let sd = 0; sd < n; sd++) {
  const m = createMatch(sampleInput(seed0 + sd, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 })); const { F, N } = m;
  let fl = null, lastK = -1;
  const snap = () => { const a = new Float64Array(44); for (let i = 0; i < 22; i++) { a[i * 4] = m.px[i]; a[i * 4 + 1] = m.py[i]; a[i * 4 + 2] = m.vx[i]; a[i * 4 + 3] = m.vy[i]; } return a; };
  while (stepMatch(m)) {
    const kt = N[I.KICKT];
    if (fl) {
      const el = m.t - fl.t0, done = N[I.RECV] !== fl.r || N[I.OWN] >= 0 || kt !== fl.kt || el > 80;
      if (!done) {
        fl.bp.push([F[F_B], F[F_B + 1]]); fl.tr.push(snap()); fl.vb.push(Math.hypot(F[F_B + 3], F[F_B + 4]));
        if (el === 10 && fl.press < 0) { // 0.5秒後の PRESS 役（狙いに最も近い相手の外野手）
          let bd = 1e9; const od = (1 - fl.k) * 11;
          for (let j = od + 1; j < od + 11; j++) if (m.act[j] === ACT.PRESS) { const d = Math.hypot(m.px[j] - F[F_PASS], m.py[j] - F[F_PASS + 1]); if (d < bd) { bd = d; fl.press = j; } }
        }
      } else { finish(m, fl); fl = null; }
    }
    if (!fl && kt !== lastK && N[I.RECV] >= 0 && N[I.PASSK] >= 0 && F[F_B + 2] < 1.8) {
      lastK = kt; flights++;
      const r = N[I.RECV], k = N[I.PASSK], dir = dirOf(N, k);
      if ((F[F_PASS] - m.px[r]) * dir >= 4 && m.team[r] === k) {
        let kicker = -1; for (let j = k * 11; j < k * 11 + 11; j++) if (N[I.OWN] === j) kicker = j;
        thr++;
        fl = { t0: m.t, kt, r, k, kicker, press: -1, bp: [[F[F_B], F[F_B + 1]]], tr: [snap()], vb: [Math.hypot(F[F_B + 3], F[F_B + 4])], p0: snap() };
      }
    }
    if (kt !== lastK && !fl) lastK = kt;
  }
}
console.log(`試合${n}（種 ${seed0}〜）所要 ${((Date.now() - t0) / 1000).toFixed(0)}秒  パス ${flights}・スルーパス ${thr}（1試合 ${(thr / n).toFixed(1)}）`);
console.log('役割 | 件数 | 遅れ 中央値 | p90 | 向かわず% | 待った%（向かい始めが球速<4m/s 後、または向かわず）| 届かず');
ROLES.forEach((nm, c) => { const D = dat[c], nn = D.n; console.log(`${nm} | ${nn} | ${pct(D.delay, 0.5).toFixed(2)}s | ${pct(D.delay, 0.9).toFixed(2)}s | ${(100 * D.never / Math.max(1, nn)).toFixed(1)}% | ${(100 * D.wait / Math.max(1, nn)).toFixed(1)}% | ${D.unreach}`); });

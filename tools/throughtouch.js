// 「守備が先にボールに近づいたのに触れず、攻撃側が受ける」パスの事例の抽出（v51の調査）。
//   node tools/throughtouch.js [試合数=100] [最初の種=1]   環境変数 D=最接近の距離しきい値(m, 既定 1.5)・DUMP=1 で事例を1行ずつ
// 事例: パスの飛行中に、相手の外野手 D がボールの通り道へ D m 以内まで近づき（最接近の tick ≤ 最初に触れた tick）、
//   最初に触れたのが蹴ったチームの選手（受け手側）であったもの。D が触れなかった理由を仮説ごとに数える。
const R = process.env.R || new URL('../', import.meta.url).href;
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { I, F_B, ACT, ST, ST_N } = await import(R + 'engine/consts.js');
const { R_CTRL } = await import(R + 'engine/geom.js');
const n = +process.argv[2] || 100, seed0 = +process.argv[3] || 1, DTH = +(process.env.D || 1.5);
const C = { dFast: 0, dSlow: 0, dAir: 0, flights: 0, firstA: 0, firstD: 0, firstDfail: 0, cases: 0, lowSpeed: 0, shot10: 0, goal10: 0 };
const why = {}, whyS = {}, S = { n: 0, shot: 0, goal: 0 }, rrs = [], dts = [], why2 = {}, hist = {}, role = {}, spd = [], zs = [], dmins = [];
const add = (o, k) => { o[k] = (o[k] || 0) + 1; };
let passes = 0, icpt = 0, pas = 0, pok = 0, goals = 0, shots = 0;
for (let s = 0; s < n; s++) {
  const m = createMatch(sampleInput(seed0 + s, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 })); const { F, N } = m;
  let fl = null, lastTT = -1, watch = null, lastKick = -1;
  while (stepMatch(m)) {
    const tt = Math.max(N[I.T1T], N[I.T1T + 1]);
    const touched = tt !== lastTT && tt >= 0; lastTT = tt;
    const recv = N[I.RECV], pk = N[I.PASSK];
    if (watch) { // 触ったあと10秒のシュート・得点
      if (N[I.SHOTK] === watch.k && !watch.sh) { watch.sh = 1; C.shot10++; if (watch.st) S.shot++; }
      if (m.t - watch.t > 200) watch = null;
      else if (N[I.SCORE + watch.k] > watch.sc) { C.goal10++; if (watch.st) S.goal++; watch = null; }
    }
    if (fl) {
      const ax = F[F_B + 6], ay = F[F_B + 7], bx = F[F_B], by = F[F_B + 1], bz = F[F_B + 2], vb = Math.hypot(F[F_B + 3], F[F_B + 4]);
      const ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey, o0 = (1 - fl.k) * 11;
      for (let j = o0 + 1; j < o0 + 11; j++) {
        let q = ee > 1e-9 ? ((m.px[j] - ax) * ex + (m.py[j] - ay) * ey) / ee : 1; q = q < 0 ? 0 : q > 1 ? 1 : q;
        const d = Math.hypot(ax + ex * q - m.px[j], ay + ey * q - m.py[j]), r = fl.dm[j - o0];
        if (!r || d < r.d) fl.dm[j - o0] = { sp: Math.hypot(m.vx[j], m.vy[j]), tgd: Math.hypot(m.tx[j] - m.px[j], m.ty[j] - m.py[j]), el: (m.t - N[I.KICKT]) * 0.05, d, t: m.t, bz, vb, act: m.act[j], cd: m.cd[j], rr: R_CTRL * m.rdK[j], icT: m.icT[j] };
      }
      if (touched) { // 最初に触れた選手で締める
        const p = N[I.LAST]; C.flights++;
        if (m.team[p] === fl.k && p !== fl.kicker) { // 受け手側
          C.firstA++;
          for (let j = 1; j < 11; j++) {
            const r = fl.dm[j]; if (!r || r.d > DTH) continue;
            C.cases++; dmins.push(r.d); spd.push(r.vb); zs.push(r.bz);
            let w;
            if (r.bz > 2.0) w = 'H4 高さ(2m超)';
            else if (r.cd > 0) w = 'cd(直前に触れた)';
            else if (r.d <= r.rr) w = 'H6 範囲内だが受け手のほうが近い';
            else if (r.vb > 14) w = 'H1 速い球(>14m/s)で範囲外'; 
            else w = r.act === ACT.CHASE ? 'H2 追っていたが範囲外' : 'H2 追う役でない（マーク・持ち場）で範囲外';
            const dt = (m.t - r.t) * 0.05, strict = r.d <= 1.0 && dt >= 0.25 && r.el >= 0.3; dts.push(dt); if (r.act === ACT.CHASE) rrs.push(r.rr);
            add(why, w); if (strict) { add(whyS, w); S.n++; fl.strict = 1; add(why2, 'rr' + (r.rr < 0.8 ? '<0.8' : r.rr < 1.0 ? '0.8-1.0' : '>=1.0')); } add(role, 'act' + r.act); add(hist, r.d < 0.8 ? '<0.8' : r.d < 1.0 ? '0.8-1.0' : r.d < 1.25 ? '1.0-1.25' : '1.25-1.5');
            if (process.env.DUMP) console.log(seed0 + s, m.t, w, 'd', r.d.toFixed(2), 'rr', r.rr.toFixed(2), 'v', r.vb.toFixed(1), 'z', r.bz.toFixed(2), 'act', r.act, 'icT', r.icT, 'spd', r.sp.toFixed(1), 'tgt', r.tgd.toFixed(1), 'el', r.el.toFixed(2));
            break; // 1パスにつき最初の（最も近い）事例だけ
          }
          watch = { k: fl.k, t: m.t, sh: 0, sc: N[I.SCORE + fl.k], st: fl.strict };
        } else if (m.team[p] !== fl.k) { C.firstD++; const vq = Math.hypot(F[F_B + 3], F[F_B + 4]) ; if (F[F_B + 2] > 0.9) C.dAir++; else if (vq >= 4) C.dFast++; else C.dSlow++; }
        fl = null;
      }
    }
    if (!fl && recv >= 0 && pk >= 0 && N[I.LAST] >= 0 && m.team[N[I.LAST]] === pk && N[I.KICKT] !== lastKick && !touched) {
      lastKick = N[I.KICKT]; fl = { k: pk, kicker: N[I.LAST], dm: new Array(11) }; passes++;
    }
    if (fl && (recv < 0 || pk < 0) && !touched) fl = null;
  }
  icpt += N[I.ST + ST.ICPT] + N[I.ST + ST_N + ST.ICPT]; pas += N[I.ST + ST.PASS] + N[I.ST + ST_N + ST.PASS]; pok += N[I.ST + ST.PASSOK] + N[I.ST + ST_N + ST.PASSOK]; goals += N[I.SCORE] + N[I.SCORE + 1]; shots += N[I.SHOTS] + N[I.SHOTS + 1];
}
const pr = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ');
const pm = x => (x / n).toFixed(2);
console.log(`試合${n} 飛行中のパス ${passes}（1試合 ${pm(passes)}）パスカット(ST.ICPT) 1試合 ${pm(icpt)}`);
console.log(`最初に触れた: 受け手側 ${C.firstA}（1試合 ${pm(C.firstA)}）・相手 ${C.firstD}`);
console.log(`事例(D≤${DTH}m) ${C.cases}（1試合 ${pm(C.cases)}）  そのあと10秒でシュート ${C.shot10}（${(100 * C.shot10 / Math.max(1, C.cases)).toFixed(1)}%）・得点 ${C.goal10}（${(100 * C.goal10 / Math.max(1, C.cases)).toFixed(2)}%）`);
console.log('理由:', pr(why)); console.log('最接近の距離:', pr(hist)); console.log('Dの役割(ACT):', pr(role));
const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : '-';
console.log(`ボールの速さ 平均 ${avg(spd)} m/s・高さ 平均 ${avg(zs)} m・最接近 平均 ${avg(dmins)} m`);
console.log(`明らか(D≤1.0m かつ Dが受け手の触る0.25秒以上前に最接近) ${S.n}（1試合 ${pm(S.n)}）シュート ${S.shot}（${(100*S.shot/Math.max(1,S.n)).toFixed(1)}%）得点 ${S.goal}（${(100*S.goal/Math.max(1,S.n)).toFixed(2)}%）`);
console.log('  理由:', pr(whyS), ' 範囲rr:', pr(why2));
console.log(`パス成功率 ${(100*pok/pas).toFixed(1)}%・シュート 1試合 ${pm(shots)}・得点 ${pm(goals)}`);
console.log(`相手が最初に触れたパス(1チーム1試合) ${(C.firstD/n/2).toFixed(1)}: 地面で速い球(>=4m/s・インターセプト相当) ${(C.dFast/n/2).toFixed(1)}・遅い球(こぼれ・回収) ${(C.dSlow/n/2).toFixed(1)}・頭胸の高さ(空中) ${(C.dAir/n/2).toFixed(1)}`);

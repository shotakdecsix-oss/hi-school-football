// シュートの分布の測定（2026-11-28。シュート再配分の設計用。エンジンは変えない）。
//   node tools/shots.js [試合数=100] [最初の種=1]      環境変数: J（並列数。既定 2）・R（エンジンの場所。/tmp の複製で実験するとき）
//                                                    TACH/TACA（指示 'line=1,pressZone=1'）・AH/AA（能力。既定 10）・FH/FA（陣形。既定 4-4-2）・JSON=1（数字を JSON でも出す）
// 出力（1チーム1試合あたり。PK を除く。直接FKは含む〔種類で分けて出す〕）:
//   距離帯（ゴール中央まで 〜6・6〜11・11〜16.5・16.5〜22・22m〜）ごとの 本数・枠内率・決定率・記録の xG（較正後）・参照 xG
//   角度帯（ゴール中央から見た横の角度 0〜20°・20〜40°・40°〜）・結果（得点・セーブ・枠外・ブロック・その他）
//   18〜30m のシュート（中長距離）・頭の高さ（ボール 0.9m 超）・クロスから5秒以内・決定機（参照 xG ≥ 0.25）
//   ゴール前: 敵ペナルティエリア内でボールを持っている秒・エリア内のタッチ・エリアへの進入
//   クロス: 本数・次に触った側・5秒以内のシュート・8秒以内の得点
// 参照 xG: 公開されている「距離・角度ごとの決定率」の目安（現実の水準）で、このエンジンの見込みとは別。
//   ゴール中央までの距離 d の表（中央の値）× 角度の補正。決定機の定義と、エンジンの決定率との比較に使う。
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const R = process.env.R || new URL('../', import.meta.url).href;
const ME = fileURLToPath(import.meta.url);
const BANDS = [6, 11, 16.5, 22, 99], BN = ['〜6m', '6〜11m', '11〜16.5m', '16.5〜22m', '22m〜'];
const ABN = ['0〜20°', '20〜40°', '40°〜'];
// 参照 xG（現実の目安）: 距離 d（ゴール中央まで・m）→ 中央付近のオープンプレーの決定率。角度で下げる（横 40° で 約0.6 倍、60° で 約0.35 倍）。
const REF = [[2, 0.62], [4, 0.48], [6, 0.36], [8, 0.27], [11, 0.17], [14, 0.11], [16.5, 0.08], [20, 0.055], [25, 0.035], [30, 0.022], [40, 0.01]];
export function refXG(d, ang) {
  let p = REF[REF.length - 1][1];
  for (let i = 1; i < REF.length; i++) if (d <= REF[i][0]) { const [a, pa] = REF[i - 1], [b, pb] = REF[i]; p = d <= a ? pa : pa + (pb - pa) * (d - a) / (b - a); break; }
  const deg = ang * 180 / Math.PI; return p * Math.max(0.2, 1 - 0.011 * Math.max(0, deg - 5));
}
const zero = () => ({
  games: 0, shots: 0, goals: 0, sot: 0, pen: 0, penG: 0, fk: 0, fkG: 0, head: 0, headG: 0, xc: 0, xcG: 0, mid: 0, midG: 0, big: 0, bigG: 0, rawBig: 0,
  out: { goal: 0, save: 0, off: 0, block: 0, other: 0 }, hout: { goal: 0, save: 0, off: 0, block: 0, other: 0 }, xg: 0, ref: 0,
  b: BN.map(() => ({ n: 0, on: 0, g: 0, xg: 0, ref: 0, raw: 0, sv: 0, of: 0, bl: 0 })), a: ABN.map(() => ({ n: 0, g: 0 })),
  boxSec: 0, boxT: 0, boxIn: 0, crs: 0, cMate: 0, cOpp: 0, cGk: 0, cNone: 0, cSh: 0, cG: 0, allGoals: 0,
});
async function part(n, s0) {
  const { createMatch, stepMatch } = await import(R + 'engine/match.js');
  const { sampleInput } = await import(R + 'engine/sample.js');
const withCurve = (inp) => { if (process.env.CURVE) for (const t of inp.teams) for (const p of t.players) { p.foot = (p.slot ?? 0) % 3 === 0 ? -1 : 1; p.weak = 0.5; if (process.env.CURVE === '1') p.traits = (p.traits || []).slice(0, 3).concat(['curve']); } return inp; }; // 試験用: CURVE=1 全員に特性「カーブ」＋利き足（3人に1人が左）／CURVE=f 利き足だけ（E3-b）
  const { I, ST, ST_N, F_B, EV, HL, PA_D, PA_HW, dirOf } = await import(R + 'engine/consts.js');
  const parse = (s) => (s ? Object.fromEntries(s.split(',').map((x) => x.split('=')).map(([k, v]) => [k, +v])) : {});
  const o = { home: process.env.FH || '4-4-2', away: process.env.FA || '4-4-2', abilHome: +(process.env.AH || 10), abilAway: +(process.env.AA || 10), homeTac: parse(process.env.TACH), awayTac: parse(process.env.TACA) };
  const T = [zero(), zero()];
  for (let s = 0; s < n; s++) {
    const m = createMatch(withCurve(sampleInput(s0 + s, o))); const { N, F, team, slot } = m;
    let li = 0, last = -1; const open = [], crs = [], pc = [0, 0], inBox = [false, false];
    while (stepMatch(m)) {
      const t = m.t, bx = F[F_B], by = F[F_B + 1];
      // ゴール前
      for (let k = 0; k < 2; k++) {
        const ib = bx * dirOf(N, k) > HL - PA_D && Math.abs(by) < PA_HW, own = N[I.OWN];
        if (ib && own >= 0 && team[own] === k) { T[k].boxSec += 0.05; if (!inBox[k]) T[k].boxIn++; }
        inBox[k] = ib && own >= 0 && team[own] === k ? true : (own >= 0 && team[own] !== k) || !ib ? false : inBox[k];
      }
      const q = N[I.LAST];
      if (q !== last && q >= 0) {
        const k = team[q]; if (bx * dirOf(N, k) > HL - PA_D && Math.abs(by) < PA_HW) T[k].boxT++;
        for (const sh of open) if (!sh.res && q !== sh.i && t > sh.t) sh.res = team[q] === sh.k ? 'other' : slot[q] === 0 ? null : 'block';
        for (const c of crs) if (!c.done && q !== c.kk && t > c.t + 2) { c.done = true; const tk = T[c.k]; if (slot[q] === 0 && team[q] !== c.k) tk.cGk++; else if (team[q] === c.k) tk.cMate++; else tk.cOpp++; }
      }
      last = q;
      for (let k = 0; k < 2; k++) { const c = N[I.ST + k * ST_N + ST.CRS]; if (c > pc[k]) { pc[k] = c; T[k].crs++; crs.push({ t, k, kk: q, done: false, sh: false, g: false }); } }
      for (; li < m.log.length; li++) {
        const e = m.log[li];
        if (e[1] === EV.SHOT) {
          const k = e[2], x = e[5], y = e[6], gx = Math.sign(x || 1) * HL, d = Math.hypot(gx - x, y), ang = Math.atan2(Math.abs(y), Math.abs(gx - x));
          const sh = { t: e[0], k, i: e[3], kind: e[7], xg: e[4], raw: e[8], d, ang, hz: F[F_B + 2], res: '', xc: false };
          for (const c of crs) if (c.k === k && t - c.t <= 100 && !c.sh) { c.sh = true; T[k].cSh++; sh.xc = true; }
          open.push(sh);
        } else if (e[1] === EV.GOAL) {
          if (!e[5]) { T[e[2]].allGoals++; for (const c of crs) if (c.k === e[2] && t - c.t <= 160 && !c.g) { c.g = true; T[e[2]].cG++; } }
          for (const sh of open) if (sh.res !== 'goal' && sh.res !== 'save' && sh.res !== 'off') if (sh.k === e[2] && !e[5] && t - sh.t < 200) { sh.res = 'goal'; break; }
        } else if (e[1] === EV.SAVE) { for (const sh of open) if (!sh.res && sh.k !== e[2]) { sh.res = 'save'; break; } }
        else if (e[1] === EV.MISS) { for (const sh of open) if (!sh.res && sh.k === e[2]) { sh.res = 'off'; break; } }
      }
      for (let j = open.length - 1; j >= 0; j--) { const sh = open[j]; if (sh.res === 'goal' || sh.res === 'save' || sh.res === 'off' || t - sh.t > 200) { add(T[sh.k], sh); open.splice(j, 1); } }
    }
    for (const sh of open) add(T[sh.k], sh);
    for (const c of crs) if (!c.done) T[c.k].cNone++;
    T[0].games++; T[1].games++;
  }
  return T;
}
function add(tk, sh) {
  const res = sh.res === null ? 'other' : sh.res || 'other';
  if (sh.kind === 2) { tk.pen++; if (res === 'goal') tk.penG++; return; }
  const g = res === 'goal' ? 1 : 0, rf = refXG(sh.d, sh.ang);
  tk.shots++; tk.goals += g; tk.out[res]++; if (res === 'goal' || res === 'save') tk.sot++;
  tk.xg += sh.xg; tk.ref += rf;
  if (sh.kind === 1) { tk.fk++; tk.fkG += g; }
  if (sh.hz > 0.9) { tk.head++; tk.headG += g; tk.hout[res]++; }
  if (sh.xc) { tk.xc++; tk.xcG += g; }
  if (sh.d >= 18 && sh.d < 30) { tk.mid++; tk.midG += g; }
  if (rf >= 0.25) { tk.big++; tk.bigG += g; }
  if (sh.raw >= 0.15) tk.rawBig++;
  const bi = BANDS.findIndex((b) => sh.d < b), b = tk.b[bi]; b.n++; b.g += g; b.xg += sh.xg; b.ref += rf; b.raw += sh.raw; if (res === 'goal' || res === 'save') b.on++; if (res === 'save') b.sv++; if (res === 'off') b.of++; if (res === 'block') b.bl++;
  const deg = sh.ang * 180 / Math.PI; tk.a[deg < 20 ? 0 : deg < 40 ? 1 : 2].n++; tk.a[deg < 20 ? 0 : deg < 40 ? 1 : 2].g += g;
}
function merge(a, b) {
  for (const k in b) {
    if (typeof b[k] === 'number') a[k] += b[k];
    else if (Array.isArray(b[k])) b[k].forEach((x, i) => merge(a[k][i], x));
    else merge(a[k], b[k]);
  }
  return a;
}
export function summary(A) { // A = 両チームを足したもの（games は 2×試合数）
  const G = A.games, f = (x, d = 2) => +(x / G).toFixed(d), r = (x, y) => (y ? +(x / y).toFixed(3) : 0);
  return {
    teamGames: G, shots: f(A.shots), goals: f(A.goals), conv: r(A.goals, A.shots), sotRate: r(A.sot, A.shots), xg: f(A.xg), refXG: f(A.ref),
    goalsAll: f(A.allGoals), pen: f(A.pen, 3), penConv: r(A.penG, A.pen),
    mid18_30: f(A.mid), midConv: r(A.midG, A.mid), head: f(A.head), headConv: r(A.headG, A.head), headOut: Object.fromEntries(Object.entries(A.hout).map(([k, v]) => [k, r(v, A.head)])), fk: f(A.fk), fkConv: r(A.fkG, A.fk),
    big: f(A.big), bigConv: r(A.bigG, A.big), rawBig: f(A.rawBig),
    out: Object.fromEntries(Object.entries(A.out).map(([k, v]) => [k, r(v, A.shots)])),
    bands: BN.map((nm, i) => { const b = A.b[i]; return { band: nm, n: f(b.n), on: r(b.on, b.n), conv: r(b.g, b.n), xg: r(b.xg, b.n), ref: r(b.ref, b.n), raw: r(b.raw, b.n), save: r(b.sv, b.n), off: r(b.of, b.n), block: r(b.bl, b.n) }; }),
    angles: ABN.map((nm, i) => ({ ang: nm, n: f(A.a[i].n), conv: r(A.a[i].g, A.a[i].n) })),
    boxSec: f(A.boxSec, 1), boxTouch: f(A.boxT, 1), boxEntry: f(A.boxIn, 1),
    cross: { n: f(A.crs), mate: f(A.cMate), opp: f(A.cOpp), gk: f(A.cGk), none: f(A.cNone), shot5: f(A.cSh), goal8: f(A.cG, 3), shotsFromCross: f(A.xc), xcConv: r(A.xcG, A.xc) },
  };
}
function print(S, n) {
  const p = (x) => (x * 100).toFixed(1) + '%';
  console.log(`試合 ${n}（1チーム1試合・PK除く）: シュート ${S.shots}  得点 ${S.goals}（全得点 ${S.goalsAll}・両チーム合計 ${(S.goalsAll * 2).toFixed(2)}）  決定率 ${p(S.conv)}  枠内率 ${p(S.sotRate)}  記録xG ${S.xg}  参照xG ${S.refXG}`);
  console.log(`  結果: 得点 ${p(S.out.goal)} セーブ ${p(S.out.save)} 枠外 ${p(S.out.off)} ブロック ${p(S.out.block)} その他 ${p(S.out.other)}   PK ${S.pen}（決定 ${p(S.penConv)}）`);
  console.log('  距離帯     本数   枠内    決定率  記録xG  参照xG  見込み  セーブ 枠外 ブロック');
  for (const b of S.bands) console.log(`  ${b.band.padEnd(9)} ${String(b.n).padStart(5)}  ${p(b.on).padStart(6)}  ${p(b.conv).padStart(6)}  ${b.xg.toFixed(3)}   ${b.ref.toFixed(3)}   ${b.raw.toFixed(3)}  ${p(b.save)} ${p(b.off)} ${p(b.block)}`);
  console.log('  角度: ' + S.angles.map((a) => `${a.ang} ${a.n}本(${p(a.conv)})`).join('  '));
  console.log(`  中長距離18〜30m ${S.mid18_30}本(${p(S.midConv)})  頭の高さ ${S.head}本(${p(S.headConv)})  直接FK ${S.fk}本(${p(S.fkConv)})  決定機(参照xG≥0.25) ${S.big}本(${p(S.bigConv)})  見込み≥0.15 ${S.rawBig}本`);
  console.log(`  頭の高さの結果: 得点 ${p(S.headOut.goal)} セーブ ${p(S.headOut.save)} 枠外 ${p(S.headOut.off)} ブロック ${p(S.headOut.block)} その他 ${p(S.headOut.other)}`);
  console.log(`  ゴール前: エリア内で保持 ${S.boxSec}秒  エリア内タッチ ${S.boxTouch}  進入 ${S.boxEntry}`);
  const c = S.cross;
  console.log(`  クロス ${c.n}本  次に触った 味方 ${c.mate}/相手 ${c.opp}/GK ${c.gk}/誰も ${c.none}  5秒以内のシュート ${c.shot5}  8秒以内の得点 ${c.goal8}  クロス由来のシュートの決定率 ${p(c.xcConv)}`);
}
if (process.argv[2] === '--part') {
  const T = await part(+process.argv[3], +process.argv[4]); process.send(T);
} else if (process.argv[1] === ME) {
  const n = +process.argv[2] || 100, s0 = +process.argv[3] || 1, J = Math.max(1, Math.min(+(process.env.J || 2), n));
  const per = Math.ceil(n / J), jobs = [];
  for (let j = 0; j < J; j++) {
    const a = s0 + j * per, c = Math.min(per, n - j * per); if (c <= 0) break;
    jobs.push(new Promise((res, rej) => { const ch = fork(ME, ['--part', c, a]); ch.on('message', res); ch.on('error', rej); }));
  }
  const parts = await Promise.all(jobs), A = zero();
  for (const T of parts) for (const tk of T) merge(A, tk);
  const S = summary(A); print(S, n);
  if (process.env.JSON) console.log(JSON.stringify(S));
}

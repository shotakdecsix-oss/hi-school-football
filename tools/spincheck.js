// E3-c の確認: render/ballspin.js の回転の推定（軌跡からの逆算）を、エンジンの本当の回転（F_B+8・9）と突き合わせる。
// 使い方: node tools/spincheck.js [試合数=12] [種の開始=100000] [コマ間隔=1]   見た目だけの部品の試験で、エンジンは読むだけ。
// 攻め側の全員に特性（curve）・利き足（左右まぜて）を付けた試合を走らせ、飛んでいる球の各コマで 推定 と 本当の値 を比べる。
import { createMatch, stepMatch, frameLite } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { F_B, BALL_R } from '../engine/consts.js';
import { createSpinEstimator, BS } from '../render/ballspin.js';
const n = +(process.argv[2] || 12), s0 = +(process.argv[3] || 100000), step = +(process.argv[4] || 1);
const pct = (a, p) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const R = { spin: { n: 0, sgn: 0, err: [], rel: [], ex: 0 }, none: { n: 0, wsA: [], wtA: [], act: 0 }, kicks: 0, spinTicks: 0, gap: 0 };
for (let k = 0; k < n; k++) {
  const inp = sampleInput(s0 + k, { home: '4-4-2', away: '4-4-2' });
  for (const t of inp.teams) for (const p of t.players) { p.foot = (p.slot ?? 0) % 3 === 0 ? -1 : 1; p.weak = 0.5; p.traits = (p.traits || []).filter(x => x !== 'curve').slice(0, 3).concat(['curve']); }
  const m = createMatch(inp), est = createSpinEstimator(), ex = createSpinEstimator();
  let prevSpin = false, zr = 0;
  for (let i = 0; stepMatch(m); i++) {
    if (i % step) continue;
    const f = frameLite(m), ws = m.F[F_B + 8], wt = m.F[F_B + 9], air = f.ball[2] > BALL_R + 0.02 && !(f.own >= 0);
    est.feed(f); ex.feed({ ...f, spin: [ws, wt] });
    if (Math.abs(ex.state.ws - ws) > 1e-6 && air) R.gap++; // exact の経路: 空中ならそのまま
    const s = est.state, vh = Math.hypot(s.vx, s.vy), hi = f.ball[2] > BALL_R + BS.Z_MIN;
    const isSpin = Math.abs(ws) > 15 || Math.abs(wt) > 15;
    if (isSpin && !prevSpin) R.kicks++; prevSpin = isSpin; const zNow = zr; zr = ws === 0 && wt === 0 ? zr + 1 : 0; void zNow;
    if (isSpin && air && hi && vh >= BS.VH_MIN) { // 回転のある飛んでいる球（推定が追いついた2コマ後から）
      R.spinTicks++;
      if (est.state.t >= 0) { R.spin.n++; if (Math.sign(s.ws) === Math.sign(ws) || Math.abs(ws) < 15) R.spin.sgn++; R.spin.err.push(Math.abs(s.ws - ws)); R.spin.rel.push((s.ws - ws) / (Math.abs(ws) || 1)); if (est.isActive()) R.spin.ex++; }
    } else if (zr >= 3 && ws === 0 && wt === 0 && air && hi && vh >= BS.VH_MIN) { // 回転なしの飛んでいる球（誤検出の見積もり）
      R.none.n++; R.none.wsA.push(Math.abs(s.ws)); R.none.wtA.push(Math.abs(s.wt)); if (est.isActive()) R.none.act++;
    }
  }
}
const f1 = (x) => (Math.round(x * 10) / 10).toString();
console.log(`試合 ${n}（種 ${s0}〜、コマ間隔 ${step}tick）  回転のあるキック ${R.kicks} 回・回転ありの空中コマ ${R.spinTicks}`);
console.log(`[回転あり] 比較 ${R.spin.n} コマ: 向き一致 ${(100 * R.spin.sgn / R.spin.n).toFixed(1)}%  |ws誤差| 中央 ${f1(pct(R.spin.err, .5))} 90% ${f1(pct(R.spin.err, .9))} rad/s  相対誤差 中央 ${f1(100 * pct(R.spin.rel, .5))}% 10〜90% ${f1(100 * pct(R.spin.rel, .1))}〜${f1(100 * pct(R.spin.rel, .9))}%  「回転あり」と判定 ${(100 * R.spin.ex / R.spin.n).toFixed(1)}%`);
console.log(`[回転なし] 空中コマ ${R.none.n}: |ws推定| 99% ${f1(pct(R.none.wsA, .99))} 99.9% ${f1(pct(R.none.wsA, .999))} 最大 ${f1(Math.max(...R.none.wsA))}  |wt推定| 99% ${f1(pct(R.none.wtA, .99))} 99.9% ${f1(pct(R.none.wtA, .999))} 最大 ${f1(Math.max(...R.none.wtA))}  誤って「回転あり」 ${R.none.act} コマ（${(100 * R.none.act / R.none.n).toFixed(3)}%）`);
console.log(`[exact の経路] 本当の値とずれたコマ ${R.gap}（0 なら一致）`);
// 描画の回転ベクトルの向き: 描画の世界でマグヌスの力（ω × v）が、エンジンの力と同じ向きになること（エンジン → 描画は y と高さの入れ替え＝鏡映。回転は軸ベクトルなので符号が反転する）
{
  const { spinVec } = await import('../render/ballspin.js'); let bad = 0, cnt = 0;
  for (const ws of [-60, 0, 40]) for (const wt of [-50, 0, 30]) for (const [vx, vy, vz] of [[20, 5, 3], [-12, 9, -2], [3, -18, 6]]) {
    const vh = Math.hypot(vx, vy), fe = [-ws * vy + wt * vx * vz / vh, ws * vx + wt * vy * vz / vh, -wt * vh]; // エンジンの力（x・y・高さ）
    const w = spinVec(ws, wt, vx, vy, {}), v = [vx, vz, vy]; // 描画の座標（X・高さ・Z）
    const fr = [w.y * v[2] - w.z * v[1], w.z * v[0] - w.x * v[2], w.x * v[1] - w.y * v[0]]; // ω × v
    const want = [fe[0], fe[2], fe[1]]; cnt++; if (Math.hypot(fr[0] - want[0], fr[1] - want[1], fr[2] - want[2]) > 1e-6) bad++;
  }
  console.log(`[回転ベクトルの向き] 27 通りのうち力が合わない ${bad}（0 なら描画の回転の向きは物理と一致）`);
}

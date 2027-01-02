// 判断AIの「チーム」「認識」層（陣形・役割・動き）と、選手の移動、ボールとの接触（コントロール・タックル・セーブ）。
// 役割は N（N_ACT=役割、N_TGT=相手、N_TMR=タイマー）、目標は F（tx,ty,pc）に持つので、保存と復元ができる。
// 役割の割り当ては8tickごと（状況が変わったときはすぐ）、目標の更新は毎tick。
import {
  NP, DT, HL, HW, GOAL_HW, BALL_R, PA_D, PA_HW, PHASE, NEXT, SP, F_B, F_R, F_PASS, F_SB, F_STA, I, N_RCD, ACT, ST, ST_N, EV, PRED_N, PRED_TICKS, PRED_DT, dirOf,
} from './consts.js';
import { AB, NAB, GK_ANCHOR } from './abil.js';
import { ROLE } from '../data/formations.js';
import { BALL_EV, stepBall } from './ball.js';
import { CV_GKD } from './curve.js';
import { normal4, f4, hash4 } from './core/rng.js';
import { TRAIT_BIT } from '../data/traits.js';
import { statsAir, statsTackle, statsContact } from './stats.js';
import { cue, cueT, CUE, RESC, INSTRC, CUE_INSTR_GAP } from './cue.js';
import { atan2, cos, sin, exp, clamp } from './core/math.js';
import { K_OFF_JD, OFF_LANE, offQ, runCap, BC_ON, bodyScore, K_BC_R, K_BC_CD, K_BC_SIG, K_BC_SPILL, K_BC_SLOW, K_BC_ST, K_BC_FOUL, K_TK_SA, K_TK_SD, K_TK_BD, K_TK_AG, K_LUNGE, CL_BB, CL_BZ, PW_N, PW_UP, TRAP_UP, TRAP_P, TRAP_FAIL, K_TRAP_L, TRAP_J, xt, passV0, rollRoom, timeToCover, timeToCoverV, touchMean, touchPf, K_ROLL, R_CTRL, K_SBLK, REACT_BASE, K_PQ, K_LQ, K_CT, K_LK_Q, K_FT_F, K_LK_S, K_FM_P, K_FM_PR, K_IN_STAY, K_IN_FREE, K_RUN_START, K_RUN_DEEP, K_RUN_REST, K_RUN_OVER, K_SUP_F, K_TRIG, K_TR_RB, K_TR_BB, K_TR_SB, K_TR_LU, K_TR_OV, TR_OV_F, TR_OV_D, Z_AIR, R_AIR, SG_AIR, K_AM, airScore, airScoreGK, LD_R, LD_S, K_LD_L, K_LD_M } from './geom.js';
import { pressureAt, offsideLine, laneSafe, reactTicks, startCarry, touchHazard, winMode, latM, lureOf, decide, prK, tmA, heavyTouch } from './decide.js';
import { FRONT_W, LINE_W } from './tactic.js';
import { lagOf, blindOf } from './percept.js';
import { markTouch, receiveBook } from './touchlog.js';
import { activeOrder, orderMask, BEHIND_D, BEHIND_W, BACK_D } from './order.js';
import { phaseW, ZC, zonesMinus } from './zones.js';

const OT_MEAN = 99, OT_ZONE = 30; // ワンタッチを比べるのは、ファーストタッチの平均がこれ未満（失敗確率 約4%以上）のときと、ゴールから OT_ZONE m 以内のとき
const BLIND = 3.5; // 認知: 気づいていない相手のタックルは、能力の差にこれだけ（能力の点数で）上乗せされる

// 守備のライン（CB・SB・守備的MF）の持ち場の最低の深さ（自陣ゴールラインから m）は、指示（ライン高さ）から決まる m.tac[k].floorD（標準 13）。6ヤードボックスに張り付いて壁になるのを防ぐ
// 後ろからつなぐ陣形（組み立て: つなぐ。指示 build<0 の強さ bsK を掛ける。ボールが自陣にあるとき、自陣の深くほど強い）: GKが前へ出る量(m)・CBが開く倍率（上限 m）・守備的MFが降りる深さ（自陣ゴールラインから m）と、その横位置（ボール側へ寄る割合）
const BS_GK = 4, BS_CB = 0.5, BS_CBMAX = 14.5, BS_DROP = 25, BS_DROPY = 0.25;
const bsW = (fx) => clamp((8 - fx) / 25.5, 0, 1); // 後ろの陣形が効く度合い: ボールが自陣の1/3（-17.5m）より後ろで 1、ハーフウェーの少し先（+8m）で 0
const ZS_C = 0.012, ZS_OUT = 0.07, ZR_OUT = 0.06; // サポート: 領域の中の中心寄りの重み・領域の外の減点(1mあたり)／走り込み: 領域のレーンの外の減点(1mあたり)
const ZM = 3, ZD0 = 0.78, ZW0 = 0.8, ZSH0 = 0.42, ZFAR0 = 0.12, BS_DROPZ = 18; // ゾーン配置（v21）: 領域の余裕(m)・標準の指示（0）の値（守備の縦の詰め・横幅・ボール側への寄り／攻撃の逆サイドの寄り）・後ろからつなぐとき守備的MFが降りる深さ（表の中盤はもう 26m 前後にいるので、従来の 25m より低く。CBの前 2m ほど＝CBの間へ降りる形）
const zv = (Z, sd, s, c, w) => { const o = (sd * 30 + s - 1) * ZC + c; return w[0] * Z[o] + w[1] * Z[o + 10 * ZC] + w[2] * Z[o + 20 * ZC]; }; // 領域の表から、選手 s の数値 c を局面の混ぜ具合 w で混ぜて取り出す
const SB_UP = 15, SB_TUCK = 0.35; // SBの攻撃参加: ボール側で上がる量(m)・逆サイドで絞る割合（ボールが敵陣深くのとき最大）
const REPLAN = 8, REACT = REACT_BASE; // REACT: 守備側がボールの動きを読んで反応し始めるまでの時間（秒）
// 役割ごとに、ボールの位置に合わせて陣形がどれだけ前後するか（攻撃時／守備時）。順は G C S D M W A F
const KX_ATT = [0, 0.95, 1.2, 0.85, 1, 1, 1, 1]; // CBもSBも、ボールに合わせて高く上がる（最終ラインと中盤が離れない）
const KX_DEF = [0, 0.95, 0.95, 1, 1, 1, 0.9, 0.65];
const NOPR_D = 16.5, NOPR_HW = 20.16; // v66
const PRESS_BIAS = [1, 1.7, 1.15, 0.95, 1, 1.05, 1.1, 1.25]; // プレスに行きやすさ（小さいほど行く）
const UR = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
const CH = [-0.65, -0.33, 0, 0.33, 0.65]; // 裏へ抜ける動きの横位置（ピッチ幅に対する割合）
const TURN_ACC = 0.75; // 認知: 体の向きと逆へ動き出すときの加速度の倍率（向きが合っていれば 1。背を向けたまま走り出すと遅れる）
const RISK_PUSH = [0, 3, 4, 3, 4, 3, 3, 2]; // 指示 リスクで前へ出る量（push 1 あたり m。G C S D M W A F）
const laneOf = (y) => (y < -20.4 ? 0 : y < -6.8 ? 1 : y < 6.8 ? 2 : y < 20.4 ? 3 : 4); // 5レーン（幅 13.6m ずつ。大外・ハーフスペース・中央・ハーフスペース・大外）

// いま使う守備の数値。ボールを失った直後の窓（指示 onLose。失ってから loseW tick の間）は、切り替え用の数値（tacT）に替わる
function tcOf(m, k) {
  const c = m.tac[k];
  return c.loseW > 0 && m.N[I.PHASE] === PHASE.LIVE && m.N[I.POSS] !== k && m.t - m.N[I.CHGT] < c.loseW ? c.tacT : c;
}

// 自由なボールの軌道を0.25秒刻みで予測し、各選手が触れる最も早い時刻と場所を求める
// 空中のボール（浮き球・バウンド中）は、実際のボール物理（ball.js の stepBall）を同じ刻み（1tick）で進めて求める。空気抵抗・バウンドが実際と同じになる
// （v13までは転がり抵抗の式で空中も予測していて、浮き球の落下点が22〜24%手前になっていた）。地面を転がり始めたら、転がり抵抗の式で先まで一気に求める。誰かに先に触られることは考えない
// v54（B37）: スルーパスなどで、受け手・守備がボールの通り道の「触れる最短の点」へ向かう。B37_V0=走っている速さを初速に使う割合（0 で止まった状態からの見込み）、
// B37_PW=PRESS が自分の最短点へ行く窓（受け手より何秒遅いまで。大きな負で行かない）、B37_PR=競えない PRESS が受け手の最短点を基準に寄せる割合（0 でパスの狙いの点を基準）
const B37_V0 = 0.5, B37_PW = 0.15, B37_PR = 0.5;
// こぼれ球（B90）: 誰も持たず、味方へのパスでもなく、撃ったチームの選手が最後に触ったシュートが飛んでいるのでもない球（クリア・弾いた球・ブロック・乱れたトラップ）
function looseBall(m) { const N = m.N, sk = N[I.SHOTK], ls = N[I.LAST]; return N[I.OWN] < 0 && !(N[I.RECV] >= 0 && N[I.PASSK] >= 0) && !(sk >= 0 && ls >= 0 && m.team[ls] === sk); }
export function predictBall(m) {
  const { F, N, px, py, vx, vy, vmax, acc, ab, team, bpx, bpy, bpz, bpb, icT, icX, icY } = m;
  for (let q = 0; q < 6; q++) bpb[q] = F[F_B + q];
  bpb[8] = F[F_B + 8]; bpb[9] = F[F_B + 9]; // 回転（実行と同じ式で予測する）
  bpx[0] = F[F_B]; bpy[0] = F[F_B + 1]; bpz[0] = F[F_B + 2]; // s=0 はいまの位置（最短点の補間に使う）
  let s = 1;
  while (s <= PRED_N && !(bpb[2] <= BALL_R + 1e-9 && bpb[5] <= 0)) {
    let dead = false; // ラインを越えたら、そこで止まったとみなす
    for (let q = 0; q < PRED_TICKS; q++) if (stepBall(bpb, 0, DT, false, m.post, null, m.kr, m.wd) !== BALL_EV.NONE) { dead = true; break; }
    bpx[s] = clamp(bpb[0], -HL, HL); bpy[s] = clamp(bpb[1], -HW, HW); bpz[s] = bpb[2]; s++;
    if (dead) for (; s <= PRED_N; s++) { bpx[s] = bpx[s - 1]; bpy[s] = bpy[s - 1]; bpz[s] = bpz[s - 1]; }
  }
  if (s <= PRED_N) { // 転がっている: 位置 = いまの位置 + 速度 × (1 − e^(−K·t)) / K
    const x1 = bpb[0], y1 = bpb[1], vx1 = bpb[3], vy1 = bpb[4];
    for (let s0 = s; s <= PRED_N; s++) {
      const tt = (s - s0 + 1) * PRED_DT, g = (1 - exp(-m.kr * tt)) / m.kr;
      bpx[s] = clamp(x1 + vx1 * g, -HL, HL); bpy[s] = clamp(y1 + vy1 * g, -HW, HW); bpz[s] = BALL_R;
    }
  }
  // 触れる時刻 = 反応の遅れ + 走る時間（加速を考える）。パスを出した側は動きを知っているので遅れが小さい。
  // 反応し終えた選手の「いまの位置」は、走った結果をすでに含む。走れる時間は、いまから先の s×0.25 秒だけ（v13までは経過時間を足していた）
  const el = (m.t - N[I.KICKT]) * DT, pk = N[I.RECV] >= 0 ? N[I.PASSK] : -1;
  const lo = looseBall(m); // こぼれ球（B90）: こぼれ球狙いは反応の遅れが K_TR_SB 秒短い
  for (let i = 0; i < NP; i++) {
    icT[i] = 99;
    const rs = (team[i] === pk ? 0.1 : REACT_BASE - 0.1 + 0.02 * (20 - ab[i * NAB + AB.ANT]) - (lo && (m.trt[i] & TRAIT_BIT.second_ball) ? K_TR_SB : 0)) - el;
    if (rs > 0) continue; // まだ反応していない
    // v53: 走っている速さ（向かう向きの成分）を初速にして着く時間を出す（decide.js の見込みと同じ timeToCoverV）。刻みの内側は線形補間する
    let gp = -1; // 一つ前の刻みの「間に合う余裕」（s×0.25 − 着く時間。0 未満は間に合わない）。s=0 はいまのボールの位置
    if (bpz[0] <= 1.8) { const dx = bpx[0] - px[i], dy = bpy[0] - py[i], d = Math.sqrt(dx * dx + dy * dy); gp = -timeToCoverV(d - R_CTRL, d > 0.5 ? B37_V0 * Math.max(0, (vx[i] * dx + vy[i] * dy) / d) : 0, vmax[i], acc[i]); }
    for (let s = 1; s <= PRED_N; s++) {
      if (bpz[s] > 1.8) { gp = -1; continue; }
      const dx = bpx[s] - px[i], dy = bpy[s] - py[i], d = Math.sqrt(dx * dx + dy * dy);
      const g = s * PRED_DT - timeToCoverV(d - R_CTRL, d > 0.5 ? B37_V0 * Math.max(0, (vx[i] * dx + vy[i] * dy) / d) : 0, vmax[i], acc[i]);
      if (g >= 0) {
        const f = gp < 0 && bpz[s - 1] <= 1.8 ? -gp / (g - gp) : 0; // 前の刻みで間に合わなかった分だけ、手前へ戻す（0〜1）
        icT[i] = (s - 1 + f) * PRED_DT; icX[i] = bpx[s - 1] + (bpx[s] - bpx[s - 1]) * f; icY[i] = bpy[s - 1] + (bpy[s] - bpy[s - 1]) * f;
        if (f === 0) { icT[i] = s * PRED_DT; icX[i] = bpx[s]; icY[i] = bpy[s]; }
        break;
      }
      gp = g;
    }
  }
}

// ボール保持者(cpx,cpy)へのサポート位置: 保持者の周り（7/12/17m × 8方向）から、パスコースが空いていて、
// 相手に離れていて、前へ進めて、持ち場から遠すぎず、味方と重ならない場所を選ぶ。
function supportSpot(m, k, i, dir, cpx, cpy, line, bl0, bl1) {
  const { px, py, tx, ty, hx, hy } = m, ap = m.tac[k], zr = m.zn[k] ? m.zr : null, luB = (m.trt[i] & TRAIT_BIT.link_up) ? K_TR_LU : 0;
  const o0 = (1 - k) * 11, j0 = k * 11;
  let best = -1e9, bx = tx[i], by = ty[i];
  for (let ri = 0; ri < 3; ri++) {
    const r = ri === 0 ? 7 : ri === 1 ? 12 : 17, v0 = passV0(r, m.kr);
    for (let u = 0; u < 8; u++) {
      const wx = cpx + UR[u][0] * r * dir, wy = cpy + UR[u][1] * r * dir;
      if (Math.abs(wy) > HW - 2 || Math.abs(wx) > HL - 2) continue;
      const f = wx * dir;
      if (f > line - 0.5) continue; // オフサイドの位置には立たない
      const safe = laneSafe(m, k, cpx, cpy, wx, wy, v0);
      let dm = 1e9;
      for (let q = o0; q < o0 + 11; q++) { const dx = px[q] - wx, dy = py[q] - wy, d2 = dx * dx + dy * dy; if (d2 < dm) dm = d2; }
      const open = clamp((Math.sqrt(dm) - 1.5) / 5, 0, 1);
      let sc = safe * (0.3 + 0.7 * open) * (0.02 + xt(f, wy * dir) * latM(ap, f, wy * dir)) * 10;
      const hdx = wx - hx[i], hdy = wy - hy[i], cdx = wx - tx[i], cdy = wy - ty[i];
      let hp = 0.04 * Math.sqrt(hdx * hdx + hdy * hdy);
      if (zr) { // ゾーン配置（v21）: 自分の領域の中なら、持ち場（中心）からの距離はほとんど気にしない。領域の外へ出るほど強く減点（領域の中から、空いている所を選ぶ）
        const g = wy * dir, ox = Math.max(0, zr[i * 4] - f, f - zr[i * 4 + 1]), oy = Math.max(0, zr[i * 4 + 2] - g, g - zr[i * 4 + 3]);
        hp = ZS_C * Math.sqrt(hdx * hdx + hdy * hdy) + ZS_OUT * Math.sqrt(ox * ox + oy * oy);
      }
      sc -= hp + 0.02 * Math.abs(r - ap.supR) + 0.015 * Math.sqrt(cdx * cdx + cdy * cdy);
      if (f < bl1 - 1 && f > bl0 + 1) sc += (ap.btwK + luB) * open; // つなぎ役（B90 2回目）は +K_TR_LU。 ライン間（相手の中盤の線と最終ラインのあいだ）で受ける（幅が広い指示のとき。bl0=1e9 なら無効）
      for (let jj = j0 + 1; jj < j0 + 11; jj++) {
        if (jj === i) continue;
        const ax = wx - tx[jj], ay = wy - ty[jj], d2 = ax * ax + ay * ay;
        if (d2 < 49) sc -= 0.35 * (1 - Math.sqrt(d2) / 7);
      }
      if (ap.hsK > 0) { const ln = laneOf(wy); if (ln === 1 || ln === 3) sc += ap.hsK * open; } // 5レーン: ハーフスペースで受ける（幅が広い指示のとき）
      if (sc > best) { best = sc; bx = wx; by = wy; }
    }
  }
  tx[i] = bx; ty[i] = by;
}

const OFF_WIN = 40; // v70 B282: 走り出しの判断違いは、この tick 数の間は同じ
// 裏へ抜ける動き: 相手の最終ラインの肩（ライン-1m）か少し下がった位置のうち、保持者からのコースが空いている横位置へ
function runSpot(m, k, i, dir, cpx, cpy, line) {
  const { px, py, tx, ty, hx, hy } = m, ap = m.tac[k], zr = m.zn[k] ? m.zr : null;
  const o0 = (1 - k) * 11, j0 = k * 11;
  let best = -1e9, bx = tx[i], by = ty[i];
  for (let ci = 0; ci < 5; ci++) {
    for (let di = 0; di < 2; di++) {
      const f = line - (di === 0 ? 1 : 6.5), g = CH[ci] * HW, wx = f * dir, wy = g * dir;
      const ex = wx - cpx, ey = wy - cpy, D = Math.sqrt(ex * ex + ey * ey);
      const safe = D > 45 ? 0.3 : laneSafe(m, k, cpx, cpy, wx, wy, passV0(D, m.kr));
      let dm = 1e9;
      for (let q = o0; q < o0 + 11; q++) { const dx = px[q] - wx, dy = py[q] - wy, d2 = dx * dx + dy * dy; if (d2 < dm) dm = d2; }
      const open = clamp((Math.sqrt(dm) - 1.5) / 5, 0, 1);
      let sc = safe * (0.3 + 0.7 * open) * (0.02 + xt(f, g) * latM(ap, f, g)) * 10 + (di === 0 ? 0.12 + ((m.trt[i] & TRAIT_BIT.run_behind) ? K_TR_RB * 4 : 0) : 0);
      const hdx = wx - hx[i], hdy = wy - hy[i], cdx = wx - tx[i], cdy = wy - ty[i];
      sc -= 0.015 * Math.sqrt(hdx * hdx + hdy * hdy) + 0.015 * Math.sqrt(cdx * cdx + cdy * cdy);
      if (zr) sc -= ZR_OUT * Math.max(0, zr[i * 4 + 2] - g, g - zr[i * 4 + 3]); // ゾーン配置（v21）: 走り込む横位置は、自分の領域のレーンの中から（2人が同じレーンへ走らない）
      for (let jj = j0 + 1; jj < j0 + 11; jj++) {
        if (jj === i) continue;
        const ax = wx - tx[jj], ay = wy - ty[jj], d2 = ax * ax + ay * ay;
        if (d2 < 64) sc -= 0.35 * (1 - Math.sqrt(d2) / 8);
      }
      if (sc > best) { best = sc; bx = wx; by = wy; }
    }
  }
  tx[i] = bx; ty[i] = by;
}

// 自由なボール（パスの途中・こぼれ球）: 受け手、または触れるのが早い選手が追う
// v42: GKは、エリアの外でも、転がるボールに相手より確実に先に触れるときは取りに出る（ゴールを空けすぎない範囲で）
const GK_CX = 22, GK_CY = 22, GK_CM = 0.5; // 自陣ゴールラインからの距離・横・相手より先に触れる余裕（秒）
function gkOut(m, k, i, bfx, bfy) {
  if (!(bfx < -HL + GK_CX && Math.abs(bfy) < GK_CY)) return false;
  const t = m.icT[i];
  if (!(t < 99) || t > 3) return false;
  const o0 = (1 - k) * 11;
  for (let q = o0; q < o0 + 11; q++) if (m.icT[q] < t + GK_CM) return false;
  const j0 = k * 11;
  for (let q = j0 + 1; q < j0 + 11; q++) if (m.icT[q] < t - 0.5) return false; // 味方が明らかに早いなら任せる
  return true;
}
function assignChase(m, k, att, recv, bfx, bfy) {
  const { F, N, team, act, icT } = m, j0 = k * 11;
  if (att && recv >= 0 && team[recv] === k) { act[recv] = ACT.RECV; return; }
  if (N[I.LOCK] > 0 && N[I.LOCKT] !== k) return; // 再開の直後は、ボールを蹴る側だけが取りに行く
  const inBox = bfx < -HL + 17 && Math.abs(bfy) < 20.5;
  let a = -1, b = -1, ta = 99, tb = 99;
  for (let s = 0; s < 11; s++) {
    const i = j0 + s;
    if (s === 0 && !inBox && !gkOut(m, k, i, bfx, bfy)) continue;
    if (act[i] !== ACT.HOME) continue;
    // 予測の範囲（icT が 99）で誰も追いつけないボール（遠くで止まったボール）は、距離でいちばん近い選手を選ぶ（v26。誰も取りに行かず試合が固まるのを防ぐ）
    const tt = icT[i] < 99 ? icT[i] : 99 + Math.sqrt((m.px[i] - F[F_B]) * (m.px[i] - F[F_B]) + (m.py[i] - F[F_B + 1]) * (m.py[i] - F[F_B + 1])) * 0.01;
    if (tt < ta) { b = a; tb = ta; a = i; ta = tt; } else if (tt < tb) { b = i; tb = tt; }
  }
  const lim = !att && recv >= 0 ? Math.min(3.5, icT[recv] + 0.3) : 3.5; // パスを狙う側は、受け手より先に触れるときだけ
  if (a >= 0 && (ta < lim || (ta >= 99 && F[F_B + 3] * F[F_B + 3] + F[F_B + 4] * F[F_B + 4] < 9))) act[a] = ACT.CHASE; // 誰も追いつけない遅いボールは、いちばん近い選手が取りに行く
  if (b >= 0 && tb < lim) act[b] = ACT.CHASE;
}

// 攻撃: 保持者(c)に近い3人がサポート、前線の2人が裏へ抜ける動き。残りは動的な陣形（持ち場）
function assignAttack(m, k, dir, c, cpx, cpy, bfx, line) {
  const { px, py, role, ab, act, fl, tx, ty, rest } = m, j0 = k * 11, o0 = (1 - k) * 11;
  const rn = m.tac[k].restN, wa = winMode(m, k);
  let bl0 = 1e9, bl1 = -1e9; // ライン間: 相手の中盤の線(深い順に5〜8人目の平均)〜最終ライン(深い4人の平均)。指示 幅 が広いときだけ使う
  let luT = false; // つなぎ役（B90 2回目）がいればライン間を計算する（持つ選手だけが使う）
  if (K_TR_LU > 0) for (let s = 1; s < 11; s++) if (m.trt[j0 + s] & TRAIT_BIT.link_up) luT = true;
  if (m.tac[k].btwK > 0 || luT) {
    const fs = [];
    for (let q = o0; q < o0 + 11; q++) if (m.slot[q] !== 0) fs.push(m.px[q] * dir);
    fs.sort((a, b) => b - a);
    bl1 = (fs[0] + fs[1] + fs[2] + fs[3]) / 4; bl0 = (fs[4] + fs[5] + fs[6] + fs[7]) / 4;
  } // rn: 後ろに残す追加の人数（リスク）、wa: 奪った直後の窓の指示値
  const held = (i) => (rest[i] >= 0 && rest[i] < rn) || m.ins[i * 4] < -0.5; // 個人指示「残る」は、後ろに残す選手
  const ovB = (i) => K_TR_OV > 0 && (m.trt[i] & TRAIT_BIT.overlap) !== 0; // オーバーラップ（B90 2回目）: 早い段階から・遠くからでも・より前まで追い越す
  if (c >= 0 && bfx > (K_TR_OV > 0 ? TR_OV_F : 5)) { // SBのオーバーラップ: ボールが自分の側の敵陣にあるとき、保持者の外側・前へ走り込む（1人）
    let a = -1, bd = 1e9;
    for (let s = 1; s < 11; s++) {
      const i = j0 + s;
      if (role[i] !== ROLE.S || act[i] !== ACT.HOME || i === c || held(i)) continue;
      const ov = ovB(i);
      if (!ov && bfx <= 5) continue;
      const side = fl[i] > 0 ? 1 : -1;
      if (cpy * dir * side < -4 || px[i] * dir > bfx + 2) continue; // 反対サイドのボール／すでにボールより前
      const dx = px[i] - cpx, dy = py[i] - cpy, d2 = dx * dx + dy * dy;
      if (d2 < (ov ? TR_OV_D * TR_OV_D : 1444) && d2 < bd) { bd = d2; a = i; }
    }
    if (a >= 0) {
      const side = fl[a] > 0 ? 1 : -1, f = Math.min(line - 1, bfx + 9 + (ovB(a) ? K_TR_OV : 0));
      if (f > px[a] * dir + 3) { act[a] = ACT.RUN; tx[a] = f * dir; ty[a] = side * (HW - 6) * dir; if (m.cues && ovB(a) && m.pa[a] !== ACT.RUN) cueT(m, a, 'overlap', 0, 400); }
    }
  }
  for (let n = 0; n < (wa < -0.3 ? 4 : 3); n++) { // キープの指示では、保持者の近くに 4 人がサポートに入る
    let a = -1, ta = 28 * 28, fs = 0;
    for (let s = 1; s < 11; s++) if (role[j0 + s] === ROLE.F && act[j0 + s] === ACT.SUPPORT) fs++;
    for (let s = 1; s < 11; s++) {
      const i = j0 + s;
      if (act[i] !== ACT.HOME || i === c || held(i)) continue;
      if (role[i] === ROLE.F && fs >= K_SUP_F) continue; // サポートに降りる FW は同時に K_SUP_F 人まで（v69）
      if (role[i] === ROLE.C && bfx > 5) continue; // 最終ラインのCBは残る
      const dx = px[i] - cpx, dy = py[i] - cpy, d2 = dx * dx + dy * dy;
      if (d2 < ta) { ta = d2; a = i; }
    }
    if (a < 0) break;
    act[a] = ACT.SUPPORT;
    supportSpot(m, k, a, dir, cpx, cpy, line, bl0, bl1);
  }
  const lu = lureOf(m.tac[k], line); // 擬似カウンター: 相手を誘い込めた度合い（相手の最終ラインが高い）。強いほど、前線が自陣深くからでも裏へ走り出し、人数も増える
  if (c >= 0 && cpx * dir > -25 - (wa > 0 ? 25 * wa : 0) - 25 * lu) { // 縦に速く: 自陣深くからでも前線が走り出す。人数も増える（最大4人）。キープ: 走る人数が減る
    const nRun = Math.max(0, (wa > 0 ? 2 + (wa > 0.35 ? 1 : 0) + (wa > 0.8 ? 1 : 0) : wa < -0.3 ? (wa < -0.8 ? 0 : 1) : 2) + m.tac[k].runPlus + (lu > 0.3 ? 1 : 0) + (lu > 0.7 ? 1 : 0));
    // 走り出しの条件（v69。K_TRIG=2: 走る先が保持者の視野にあるときだけ。1: さらに保持者が寄せられている(3m)→特性「裏へ抜けたがる」だけ1人、裏が狭い→2人まで、奪った直後で裏が広ければ圧力は見ない）
    let gap2 = 1e9;
    for (let q = o0; q < o0 + 11; q++) { const dx = px[q] - cpx, dy = py[q] - cpy, d2 = dx * dx + dy * dy; if (d2 < gap2) gap2 = d2; }
    const free = gap2 >= 9, space = HL - line, counter = m.N[I.CHGT] > -1000000 && m.t - m.N[I.CHGT] < 4 / DT && space > 20;
    const max = K_TRIG !== 1 || counter ? nRun : !free ? Math.min(1, nRun) : space > 25 ? nRun : Math.min(2, nRun);
    const skip = new Uint8Array(NP);
    for (let n = 0; n < max; n++) {
      let a = -1, ba = -1e9, a0 = -1, ba0 = -1e9;
      for (let s = 1; s < 11; s++) {
        const i = j0 + s, r = role[i];
        if (act[i] !== ACT.HOME || i === c || skip[i]) continue;
        if (r === ROLE.F && K_RUN_DEEP > 0 && (m.t < m.N[N_RCD + i] || (m.pa[i] !== ACT.RUN && px[i] * dir > line - K_RUN_START))) continue; // 助走の距離がない・走ったばかり
        const hd = held(i);
        if (!hd || m.cues) { // 演出キューが有効なときだけ、指示で残された選手も調べる（結果は変えない）
          if (r !== ROLE.F && r !== ROLE.W && r !== ROLE.A) continue;
          if (px[i] * dir < bfx - 6) continue; // ボールよりだいぶ後ろの選手は走らない
        }
        if (hd && !m.cues) continue;
        const dx = px[i] - cpx, dy = py[i] - cpy, d = Math.sqrt(dx * dx + dy * dy);
        if (d > 45) continue;
        const sc = ab[i * NAB + AB.OFF] + 0.5 * ab[i * NAB + AB.SPD] - 0.12 * d + ((m.trt[i] & TRAIT_BIT.run_behind) ? 6 : 0) + 3 * m.ins[i * 4]; // 特性「裏へ抜けたがる」・個人指示「上がる」は、走る役に選ばれやすい
        if (hd) { if (sc > ba && cpx * dir > 10 && !(rest[i] >= 0 && rest[i] < rn)) cue(m, CUE.INSTR, i, INSTRC.STAY_BACK, 0, CUE_INSTR_GAP); continue; } // 指示「残る」で走らなかった（指示が無ければ走る役だった）
        if (sc > ba) { ba = sc; a = i; }
        if (m.cues && sc - 3 * m.ins[i * 4] > ba0) { ba0 = sc - 3 * m.ins[i * 4]; a0 = i; } // 指示の加点が無かったときの1番手
      }
      if (a < 0) break;
      const t0 = tx[a], t1 = ty[a], trait = (m.trt[a] & TRAIT_BIT.run_behind) !== 0;
      runSpot(m, k, a, dir, cpx, cpy, line);
      if (K_TRIG !== 0) {
        const ex = tx[a] - cpx, ey = ty[a] - cpy, D = Math.sqrt(ex * ex + ey * ey);
        let ok = K_TRIG === 2 || counter || (free ? D <= 45 && laneSafe(m, k, cpx, cpy, tx[a], ty[a], passV0(D, m.kr)) >= 0.5 : trait);
        if (ok && m.pOn && D > 1) { // 視野の端なら、動き出しの能力が高い・特性あり・すでに走っている選手だけ
          const cs = (ex * m.fcx[c] + ey * m.fcy[c]) / D;
          ok = cs >= m.cInH[c] || (cs >= m.cOutH[c] && (trait || m.pa[a] === ACT.RUN || ab[a * NAB + AB.OFF] >= 12.5));
        }
        if (K_OFF_JD > 0 && c >= 0 && m.pa[a] !== ACT.RUN) { // v70 B282: 走り始めの判断（OFF）
          const q = offQ(ab[a * NAB + AB.OFF]);
          if (q > 0) {
            if (ok) ok = gap2 >= 9 * q * K_OFF_JD && (D > 45 || laneSafe(m, k, cpx, cpy, tx[a], ty[a], passV0(D, m.kr)) >= OFF_LANE * q * K_OFF_JD);
          } else if (q < 0) {
            const u = hash4(m.seed, (m.t / OFF_WIN) | 0, a, 131) / 4294967296, p = -q * K_OFF_JD;
            if (!ok) ok = u < p; else if (u > 1 - p * 0.5) ok = false;
          }
        }
        if (!ok) { tx[a] = t0; ty[a] = t1; skip[a] = 1; n--; continue; }
      }
      if (role[a] === ROLE.F && K_RUN_DEEP > 0) tx[a] = Math.min(line + K_RUN_DEEP, HL - 3) * dir; // FW は最終ラインの奥へ
      act[a] = ACT.RUN;
      if (m.cues && (m.trt[a] & TRAIT_BIT.run_behind)) cueT(m, a, 'run_behind', 0, 240);
      if (m.cues && m.ins[a * 4] > 0.5 && a0 !== a && cpx * dir > 10) cue(m, CUE.INSTR, a, INSTRC.STAY_FWD, 0, CUE_INSTR_GAP); // 指示「上がる」で、走る役に選ばれた
    }
  }
}

// 守備: ボールに近い1人がプレス、次の1人がカバー、残りは近くの相手をマーク（マークする相手がいなければ持ち場）
function assignDefense(m, k, dir, bx, by, own) {
  const { px, py, vmax, role, act, tgt, pa, hx, hy, mpi, mpo, mpd, usedO } = m;
  const j0 = k * 11, o0 = (1 - k) * 11, tc = tcOf(m, k);
  let a = -1, b = -1, c3 = -1, ta = 1e9, tb = 1e9, tc3 = 1e9;
  const gkHold = own >= 0 && m.slot[own] === 0; // 相手のGKが持っているときは寄せない（v35: SHOの判断でv24の動きに戻した。v33 は1人だけ寄せていた）
  const press = !gkHold && bx * dir <= tc.zMax; // プレス開始位置: ボールがこれより敵陣側にあるうちは、寄せずに形を保つ
  // v66: 相手がPA内で持っている間は寄せる役を出さない（SHO。自ゴール前のロストからの失点を減らす）。戻すなら deep を常に false
  const deep = own >= 0 && HL - bx * dir <= NOPR_D && Math.abs(by) <= NOPR_HW;
  for (let s = 1; s < 11 && press; s++) {
    const i = j0 + s;
    if (act[i] !== ACT.HOME) continue;
    const dx = bx - px[i], dy = by - py[i], d = Math.sqrt(dx * dx + dy * dy);
    if (d > tc.pressR) continue;
    let tt = (d / vmax[i]) * PRESS_BIAS[role[i]];
    if (pa[i] === ACT.PRESS) tt *= 0.8; // 役割がころころ変わらないように
    if (tt < ta) { c3 = b; tc3 = tb; b = a; tb = ta; a = i; ta = tt; } else if (tt < tb) { c3 = b; tc3 = tb; b = i; tb = tt; } else if (tt < tc3) { c3 = i; tc3 = tt; }
  }
  if (deep) { a = -1; b = -1; c3 = -1; }
  if (a >= 0) act[a] = ACT.PRESS;
  // 標準はカバー1人。ゲーゲンプレスの窓（nPress 2〜3）では、近い2番目・3番目も寄せる（tgt = 主役。別の角度から保持者を囲む）
  if (tc.nPress >= 2 && b >= 0 && tb < 2.6) { act[b] = ACT.PRESS; tgt[b] = a; }
  else if (b >= 0 && tb < 5) { act[b] = ACT.COVER; tgt[b] = a; }
  if (tc.nPress >= 3 && c3 >= 0 && tc3 < 2.8) { act[c3] = ACT.PRESS; tgt[c3] = a; }
  let n = 0;
  for (let s = 1; s < 11; s++) {
    const i = j0 + s;
    if (act[i] !== ACT.HOME) continue;
    for (let q = o0 + 1; q < o0 + 11; q++) {
      if (q === own) continue;
      const dx = px[q] - hx[i], dy = py[q] - hy[i], d2 = dx * dx + dy * dy;
      if (d2 < tc.markR2 && n < 128) {
        if (tc.releaseR2 < 1e5) { const rx = px[q] - bx, ry = py[q] - by; if (rx * rx + ry * ry > tc.releaseR2) continue; } // コンパクト: ボールから遠い相手は追わない
        mpi[n] = i; mpo[n] = q; mpd[n] = d2; n++;
      }
    }
  }
  for (let u = 1; u < n; u++) { // 近い順に並べる（挿入ソート）
    const ci = mpi[u], co = mpo[u], cd = mpd[u];
    let w = u - 1;
    while (w >= 0 && mpd[w] > cd) { mpi[w + 1] = mpi[w]; mpo[w + 1] = mpo[w]; mpd[w + 1] = mpd[w]; w--; }
    mpi[w + 1] = ci; mpo[w + 1] = co; mpd[w + 1] = cd;
  }
  usedO.fill(0);
  for (let s = 1; s < 11; s++) { // 個人指示 マーク指定: 指名された相手を、距離に関係なく付いて守る
    const i = k * 11 + s, mk = m.ins[i * 4 + 3];
    if (mk > 0 && act[i] === ACT.HOME) { const q = (1 - k) * 11 + mk; if (m.N[I.CARD + q] !== 2 && !usedO[q]) { act[i] = ACT.MARK; m.tgt[i] = q; usedO[q] = 1; } }
  }
  for (let u = 0; u < n; u++) {
    const i = mpi[u], q = mpo[u];
    if (act[i] !== ACT.HOME || usedO[q]) continue;
    act[i] = ACT.MARK; m.tgt[i] = q; usedO[q] = 1;
  }
}

// GK: 通常はゴール中央とボールを結ぶ線上。ボールが自ゴールへ向かっているときは、通過点へ飛ぶ。
// GKの反応（v39。SHO「キーパーの動きがとろい」）: 撃たれてから動き出すまでの遅れ GK_R0+GK_R1×(20−GKR) tick（v38 は 4+0.55×。GKR 10 で 9.5→7 tick＝0.35秒）・ゴールへ来る球へ動く範囲 GK_TC 秒先まで（v38 は 1.8。いまは 2.0）
export const GK_R0 = 2.5, GK_R1 = 0.45, GK_TC = 2.0;
function planGK(m, k, dir, own, att, bfx, bfy) {
  const { F, N, tx, ty, pc, act, ab, icT, icX, icY } = m, i = k * 11;
  if (i === own) return;
  if (act[i] === ACT.CHASE || act[i] === ACT.RECV) {
    if (icT[i] < 99) { tx[i] = icX[i]; ty[i] = icY[i]; } else { tx[i] = F[F_B]; ty[i] = F[F_B + 1]; }
    pc[i] = 1;
    return;
  }
  const dgx = bfx + HL, dg = Math.sqrt(dgx * dgx + bfy * bfy) + 1e-6;
  const up = tcOf(m, k).gkUp, bsK = m.tac[k].bsK;
  const gkd = att ? clamp(0.1 * dg, 2, 13) + (bsK > 0 ? BS_GK * bsK * bsW(bfx) : 0) : clamp(0.12 * dg + 0.8 + up, 1.2, up > 0 ? 7 + up : 7); // 高いラインのときは、GKも前へ出て背後をカバーする。つなぐ組み立ては、攻めているときもGKが前へ出てつなぎの一員になる
  let fx = -HL + (dgx / dg) * gkd, fy = clamp((bfy / dg) * gkd, -GOAL_HW - 2, GOAL_HW + 2);
  pc[i] = 0.5;
  if (own < 0 && N[I.PHASE] === PHASE.LIVE) {
    const bvx = F[F_B + 3] * dir, bvy = F[F_B + 4] * dir;
    if (bvx < -5) {
      const tc = ((F[F_B] * dir + HL) / -bvx) * 1.15, yc = F[F_B + 1] * dir + bvy * tc * 0.85;
      const react = GK_R0 + GK_R1 * (20 - ab[i * NAB + AB.GKR]) - (dg < 14 ? 0.3 * (ab[i * NAB + AB.GK1] - GK_ANCHOR.GK1) : 0); // 1対1: 近い距離のシュートへは、GK1 で反応が変わる
      const seen = N[I.SHOTK] !== 1 - k || m.t - N[I.SHOTT] >= react + (Math.abs(F[F_B + 8]) > 10 ? CV_GKD : 0); // 回転のある球（カーブ）は読みにくい（E3-b2） // 撃たれてから反応するまでの遅れ
      if (seen && tc < GK_TC && Math.abs(yc) < GOAL_HW + 3) { fx = -HL + 0.8; fy = clamp(yc, -GOAL_HW - 1, GOAL_HW + 1); pc[i] = 1; }
    }
  }
  tx[i] = fx * dir; ty[i] = fy * dir;
}

// 役割に応じて、毎tickの目標位置と走る強さを決める
// 戦術浸透（v38）: 立ち位置のずれ（約3.2秒ごとの乱数を直線でつなぐ。振れ幅 K_FM_P×u m。ボールを追う・受ける・運ぶ役は対象外）とプレスの走り（×(1−K_FM_PR×u)）。乱数は hash4（状態を持たない）
function famSlip(m, i, u) {
  const a = m.act[i];
  if (a === ACT.PRESS) { m.pc[i] *= 1 - K_FM_PR * u; return; }
  if (a === ACT.CHASE || a === ACT.RECV || a === ACT.CARRY) return;
  const seg = m.t >> 6, f = (m.t & 63) / 64, A = K_FM_P * u;
  const nx = (hash4(m.seed, seg, i, 94) / 4294967296 - 0.5) * (1 - f) + (hash4(m.seed, seg + 1, i, 94) / 4294967296 - 0.5) * f;
  const ny = (hash4(m.seed, seg, i, 95) / 4294967296 - 0.5) * (1 - f) + (hash4(m.seed, seg + 1, i, 95) / 4294967296 - 0.5) * f;
  m.tx[i] = clamp(m.tx[i] + 2 * A * nx, -HL, HL); m.ty[i] = clamp(m.ty[i] + 2 * A * ny, -HW, HW);
}
const ordIs = (m, i, a) => { const o = activeOrder(m, i); return o !== null && o.act === a; };
function applyTargets(m, k, dir, att, own, bx, by, bfx, bfy) {
  const { F, px, py, tx, ty, pc, act, tgt, tmr, hx, hy, icT, icX, icY, ab, role } = m;
  const j0 = k * 11, gx = -dir * HL, tc = tcOf(m, k);
  const pin = own < 0 && m.N[I.PHASE] === PHASE.LIVE && m.N[I.RECV] >= 0 && m.N[I.PASSK] === 1 - k; // 相手のパスが飛んでいる
  planGK(m, k, dir, own, att, bfx, bfy);
  for (let s = 1; s < 11; s++) {
    const i = j0 + s;
    if (i === own) continue;
    switch (act[i]) {
      case ACT.PRESS: { // 間合いを保って寄せる: ボールの少し先から、自ゴール側へ jd だけ離れた点に立つ（突っ込まない）
        // v54（B37b）: 相手のパスが飛んでいる間（反応したあと）。受け手と競える（受け手より 0.3秒遅いまで）なら、ボールに最短で触れる点へ。
        // 競えないなら、受け手が触る点（受け手の最短点）を基準に、間合いを保って寄せる（v53 まではパスの狙いの点が基準）
        const rv = m.N[I.RECV];
        if (pin && icT[i] < 99 && icT[i] <= icT[rv] + B37_PW) { tx[i] = icX[i]; ty[i] = icY[i]; pc[i] = 1; break; }
        const jd = (2.6 - 0.05 * ab[i * NAB + AB.AGG]) * tc.jdK;
        const rb = pin && icT[i] < 99 && icT[rv] < 99, ex0 = bx + F[F_B + 3] * 0.4, ey0 = by + F[F_B + 4] * 0.4, ex = rb ? ex0 + (icX[rv] - ex0) * B37_PR : ex0, ey = rb ? ey0 + (icY[rv] - ey0) * B37_PR : ey0;
        let ux = gx - ex, uy = -ey, L = Math.sqrt(ux * ux + uy * uy);
        if (L < 1e-6) L = 1;
        const nx = ux / L, ny = uy / L;
        if (tgt[i] >= 0) { // 追加のプレス役（ゲーゲンプレス）: 主役の脇から、自分のいる側へ55°ずらした位置へ寄せる
          const sd = nx * (py[i] - ey) - ny * (px[i] - ex) >= 0 ? 1 : -1;
          tx[i] = ex + (0.5736 * nx - sd * 0.8192 * ny) * (jd + 0.5); ty[i] = ey + (0.5736 * ny + sd * 0.8192 * nx) * (jd + 0.5);
        } else { tx[i] = ex + nx * jd; ty[i] = ey + ny * jd; }
        const dx = bx - px[i], dy = by - py[i];
        pc[i] = dx * dx + dy * dy > 64 ? 1 : tc.pcNear; // 遠いときだけ全力（強度が高いほど近くでも全力）
        break;
      }
      case ACT.COVER: {
        const a = tgt[i];
        if (a >= 0 && act[a] === ACT.PRESS) {
          let ux = gx - bx, uy = -by, L = Math.sqrt(ux * ux + uy * uy);
          if (L < 1e-6) L = 1;
          tx[i] = bx + (ux / L) * 6; ty[i] = by + (uy / L) * 6; pc[i] = 0.65;
        } else { act[i] = ACT.HOME; tx[i] = hx[i]; ty[i] = hy[i]; pc[i] = 0.5; }
        break;
      }
      case ACT.MARK: {
        const q = tgt[i], des = (m.ins[i * 4 + 3] > 0 && q === (1 - k) * 11 + m.ins[i * 4 + 3]) || (m.ochg.length > 0 && ordIs(m, i, 'mark')); // マーク指定された相手は、持ち場から離れても付いていく
        let ox = px[q], oy = py[q];
        if (m.pOn) { const lg = lagOf(m, i, q); ox -= m.vx[q] * lg; oy -= m.vy[q] * lg; } // 認知: 見えていない相手は、少し前の位置にいるつもりで守る（背後の走り込みに遅れる）
        if (m.cues && des && (ox - hx[i]) * (ox - hx[i]) + (oy - hy[i]) * (oy - hy[i]) > 225 && (bx - ox) * (bx - ox) + (by - oy) * (by - oy) < 625) cue(m, CUE.INSTR, i, INSTRC.MARK, 0, CUE_INSTR_GAP); // 指示のマークで、持ち場から 15m 以上離れ、ボールの近く（25m 以内）で付いていく離れて付いていく
        const ux = gx - ox, uy = -oy, L = Math.sqrt(ux * ux + uy * uy) || 1;
        const wx = bx - ox, wy = by - oy, L2 = Math.sqrt(wx * wx + wy * wy) || 1;
        const gs = (L2 < 12 ? 2 : L2 < 25 ? 3.5 : 5) * tc.gsK * m.mkL[i]; // ボールから遠い相手ほど、ゆるく（深めに）見る。マークが上手いほど寄せる
        let mx = ox + (ux / L) * gs + (wx / L2) * tc.laneCut, my = oy + (uy / L) * gs + (wy / L2) * tc.laneCut; // 相手のゴール側に立つ（強度が高いほどボール側へ寄ってパスコースを切る）
        if (tc.hold > 0 && role[i] <= ROLE.D && !des) { // ラインを守る選手は、持ち場（ライン）から前後に離れすぎない
          const hf = hx[i] * dir, mf = mx * dir;
          if (mf < hf - tc.hold) mx = (hf - tc.hold) * dir; else if (mf > hf + tc.hold) mx = (hf + tc.hold) * dir;
        }
        if (tc.zoneBlend > 0 && !des) { mx += (hx[i] - mx) * tc.zoneBlend; my += (hy[i] - my) * tc.zoneBlend; } // ゾーン: 持ち場の側へ戻る
        const ddx = mx - hx[i], ddy = my - hy[i];
        if (!des && ddx * ddx + ddy * ddy > tc.leash2) { mx = hx[i]; my = hy[i]; } // 持ち場から離れすぎるときは持ち場へ
        tx[i] = clamp(mx, -HL, HL); ty[i] = clamp(my, -HW, HW); pc[i] = tc.markPc;
        if (tc.recPc > 0) { const rx = tx[i] - px[i], ry = ty[i] - py[i]; if (rx * rx + ry * ry > 25 && pc[i] < tc.recPc) pc[i] = tc.recPc; } // 失った直後に戻る: 遠い持ち場へ全力で
        break;
      }
      case ACT.SUPPORT: pc[i] = m.tac[k].supPc; break;
      case ACT.RUN:
        pc[i] = 0.9;
        if (K_RUN_DEEP > 0 && m.role[i] === ROLE.F && px[i] * dir > offsideLine(m, k) - K_RUN_OVER && !(m.ochg.length && activeOrder(m, i))) { // 線に着いてもパスが来なければ戻る（v69）
          m.N[N_RCD + i] = m.t + K_RUN_REST; m.act[i] = ACT.HOME; tx[i] = m.hx[i]; ty[i] = m.hy[i]; pc[i] = 0.45;
        }
        break;
      case ACT.RECV:
        if (icT[i] < 99) { tx[i] = icX[i]; ty[i] = icY[i]; } else { tx[i] = F[F_PASS]; ty[i] = F[F_PASS + 1]; }
        pc[i] = 1;
        break;
      case ACT.CHASE:
        if (icT[i] < 99) { tx[i] = icX[i]; ty[i] = icY[i]; } else { tx[i] = bx; ty[i] = by; }
        pc[i] = 1;
        break;
      case ACT.FOLLOW:
        if (tmr[i] <= 0 || !att) { act[i] = ACT.HOME; tx[i] = hx[i]; ty[i] = hy[i]; pc[i] = 0.5; } else {
          tx[i] = clamp(bx + dir * 8, -HL + 3, HL - 3); ty[i] = clamp(by * 0.5, -HW + 2, HW - 2); pc[i] = 0.65;
        }
        break;
      default: {
        tx[i] = hx[i]; ty[i] = hy[i];
        const dx = hx[i] - px[i], dy = hy[i] - py[i], d2 = dx * dx + dy * dy;
        pc[i] = d2 > 144 ? 0.65 : 0.45;
        if (!att && m.ochg.length && ordIs(m, i, 'back')) pc[i] = 1; // E4-b: order「戻る」は全力（相手が持つときだけ。v63: 味方が持つときに効いていた漏れを直す）
        if (tc.recPc > 0 && d2 > 25 && pc[i] < tc.recPc) pc[i] = tc.recPc;
      }
    }
    if (m.fam[i] < 1) famSlip(m, i, 1 - m.fam[i]); // 戦術浸透（v38）: 身についていない選手は、立ち位置がずれる・プレスの走りが弱い
    if (pc[i] < 1 && act[i] !== ACT.CHASE && act[i] !== ACT.RECV) { // 運動量: ボールを持たない動きの走りの強さ（負けているときは統率で変わる）
      const mo = morale(m, k), p0 = Math.min(1, pc[i] * mo);
      pc[i] = Math.min(1, pc[i] * m.wrkK[i] * mo);
      if (pc[i] > p0) m.wrkX[i] = pc[i] / p0; // v63: WRK が上乗せした速さの倍率（stamina.js tire が体力の減りから除く。毎tick think の最初に 1 へ戻す作業用）
    }
  }
  followNeighbors(m, k, dir, att, bx, by);
}

// 持ち場にいる選手は、隣の味方の動き（持ち場からのずれ）に合わせて動く。
// ボールに近い側から順に遠い側へ伝わるので、ボールから遠い選手も、隣が動けば連鎖して動く。
const FOLLOW = [0, 0.5, 0.6, 0.75, 0.85, 0.85, 0.75, 0.65]; // 役割ごとの追従の強さ（G C S D M W A F）
function followNeighbors(m, k, dir, att, bx, by) {
  const { px, py, tx, ty, pc, hx, hy, act, role, nb, nw, ord, done } = m, j0 = k * 11, rp = tcOf(m, k).recPc;
  let n = 0;
  for (let s = 1; s < 11; s++) {
    const i = j0 + s;
    if (act[i] !== ACT.HOME) { done[i] = 2; continue; } // 役割のある選手は、その動きが「親」になる
    done[i] = 0;
    const d = (hx[i] - bx) * (hx[i] - bx) + (hy[i] - by) * (hy[i] - by);
    let w = n++;
    while (w > 0 && (hx[ord[w - 1]] - bx) * (hx[ord[w - 1]] - bx) + (hy[ord[w - 1]] - by) * (hy[ord[w - 1]] - by) > d) { ord[w] = ord[w - 1]; w--; }
    ord[w] = i;
  }
  for (let u = 0; u < n; u++) {
    const i = ord[u];
    let sw = 0, ax = 0, ay = 0;
    for (let c = 0; c < 3; c++) {
      const j = nb[i * 3 + c];
      if (j < 0 || done[j] === 0) continue; // まだ決まっていない（ボールから遠い側の）隣は見ない
      const w = nw[i * 3 + c];
      sw += w; ax += w * (tx[j] - hx[j]); ay += w * (ty[j] - hy[j]);
    }
    if (sw > 0) {
      const g = FOLLOW[role[i]] / sw;
      let dx = ax * g, dy = ay * g;
      if (att) { // 攻撃中: 横には広がったまま（隣が寄っても付いていかない）。前線の選手は、隣が下がっても下がらない
        dy *= 0.3;
        if (role[i] >= ROLE.M && dx * dir < -3) dx = -3 * dir;
      }
      const L = Math.sqrt(dx * dx + dy * dy);
      if (L > 15) { dx *= 15 / L; dy *= 15 / L; }
      tx[i] = clamp(hx[i] + dx, -HL + 2, HL - 2); ty[i] = clamp(hy[i] + dy, -HW + 1.5, HW - 1.5);
      const ex = tx[i] - px[i], ey = ty[i] - py[i], d2 = ex * ex + ey * ey;
      pc[i] = d2 > 144 ? 0.65 : d2 > 25 ? 0.5 : 0.45;
      if (rp > 0 && d2 > 25 && pc[i] < rp) pc[i] = rp;
    }
    done[i] = 1;
  }
}

// 士気（v30）: 負けているとき（1点差で 1・2点差以上で 2）、チームの統率に応じて走りの強さが変わる（同点・勝ちでは 1）
function morale(m, k) {
  const def = m.N[I.SCORE + 1 - k] - m.N[I.SCORE + k];
  return def > 0 ? clamp(1 + K_LD_M * m.ldm[k] * (def > 2 ? 2 : def), 0.8, 1.2) : 1;
}

const TGM = new Uint8Array(11); // 作業用（パワープレーの的）
function planTeam(m, k, P, own, live) {
  const { F, N, px, py, team, role, fd, fl, act, tgt, tmr, hx, hy, pa } = m;
  const dir = dirOf(N, k), att = P === k, j0 = k * 11, tc = tcOf(m, k), ap = m.tac[k], wa = att ? winMode(m, k) : 0;
  const loose = live && own < 0;
  // パスが止まったのに誰も触れない（行き先がずれたクロス・浮き球が、受け手から遠い所で止まる）とき、「受け手が受ける」の指定を外す。
  // 外さないと、攻撃側は受け手だけがそのボールを待ち（assignChase）、ボールは止まったまま誰も取りに行かず試合が固まる（v26 で見つかった。種2・OPTで 20〜45 分）
  if (loose && N[I.RECV] >= 0 && (m.t - N[I.KICKT]) * DT > RECV_STALE && F[F_B + 2] < 0.4 && F[F_B + 3] * F[F_B + 3] + F[F_B + 4] * F[F_B + 4] < 0.64) N[I.RECV] = -1;
  const recv = loose ? N[I.RECV] : -1;
  let bx = F[F_B], by = F[F_B + 1];
  if (!live) {
    if (N[I.NEXT] === NEXT.RESTART) { bx = F[F_R]; by = F[F_R + 1]; } else { bx = 0; by = 0; }
  } else if (loose) {
    if (!att && (m.t - N[I.KICKT]) * DT < REACT) { /* 守備側はまだ反応前: 蹴られたボールの行き先を読めない */ }
    else if (recv >= 0) { bx = F[F_PASS]; by = F[F_PASS + 1]; } else { bx += F[F_B + 3] * 0.6; by += F[F_B + 4] * 0.6; }
  }
  bx = clamp(bx, -HL, HL); by = clamp(by, -HW, HW);
  // 陣形の基準は、ボールの位置そのものではなく「ならした位置」（ボールにゆっくり追従。チームは一斉に行ったり来たりしない）
  const SB = F_SB + 2 * k;
  if (!live) { F[SB] = bx; F[SB + 1] = by; } else {
    const lim = 6 * DT;
    F[SB] += clamp(bx - F[SB], -lim, lim); F[SB + 1] += clamp(by - F[SB + 1], -lim, lim);
  }
  const bfx = bx * dir, bfy = by * dir, sfx = F[SB] * dir, sfy = F[SB + 1] * dir, line = offsideLine(m, k), cx0 = m.cx0[k];

  // 動的な持ち場: 陣形を基準に、ボールの位置・攻守に合わせて前後左右に動かし、縦を詰める
  const wB = att && ap.bsK > 0 ? bsW(sfx) : 0; // 後ろからつなぐ陣形の度合い
  let drop = -1; // 降りる選手: 守備的MF（D）のうち陣形がいちばん深い1人（いなければ中央のMF）
  if (wB > 0) { let bp = 9, bd = 2; for (let s = 1; s < 11; s++) { const i = j0 + s, r = role[i], pr = r === ROLE.D ? 0 : r === ROLE.M ? 1 : 9; if (pr < bp || (pr === bp && fd[i] < bd)) { bp = pr; bd = fd[i]; drop = i; } } }
  const compr = att ? 0.92 : tc.comprD;
  const shiftA = clamp(0.6 * (sfx - cx0) + 8, -8, 24), shiftD = clamp(0.55 * (sfx - cx0) - 2, -22, 8);
  // ゾーン配置（v21）: 陣形の表（data/zones.js）があるときは、持ち場の土台を「局面ごとの領域の中心」にする（局面はボールの位置で連続的に混ぜる）。
  // 領域は、指示を足す前の動き（ボール側への寄り）の限界にも、サポート・走り込みの行き先の範囲にもなる（m.zr）。表がない・input.zones=0 のときは従来の式
  // 退場者がいるとき（v34）: 入力 zones10[退場した持ち場] があれば（1人退場のとき）その表、なければ陣形の表を、退場者の領域を近い味方が引き継ぐ形（zonesMinus）にして使う。表は入力から決まる値で、mask ごとに作ってしまっておく（状態ではない）
  let Z = m.zn[k], gm = 0, ng = 0;
  if (Z) {
    for (let s = 1; s < 11; s++) if (m.N[I.CARD + j0 + s] === 2) { gm |= 1 << s; ng++; }
    if (gm) {
      let Zg = m.zc[k].get(gm);
      if (!Zg) { Zg = (ng === 1 && m.zn10[k][gm]) || zonesMinus(Z, gm); m.zc[k].set(gm, Zg); }
      Z = Zg;
    }
  }
  const zw = m.zw, zr = m.zr, sd = att ? 0 : 1;
  let zcF = 0;
  if (Z) {
    phaseW(sfx, zw);
    for (let s = 1; s < 11; s++) if (!(gm & (1 << s))) zcF += zv(Z, sd, s, 0, zw);
    zcF /= 10 - ng; // 外野手の領域の中心の奥行の平均（守備: 指示 コンパクトさ はこれを中心に縦の間隔を縮める）
  }
  const tgM = TGM; tgM.fill(0); // パワープレー（v50）: ヘディングの強い長身のCB（PW_N 人）を前線・ゴール前へ上げる（後ろが薄くなる＝カウンターの実コスト）
  if (att && tc.late === 2) for (let q = 0; q < PW_N; q++) {
    let bi = -1, bv = -1e9;
    for (let s = 1; s < 11; s++) { const i = j0 + s; if (role[i] !== ROLE.C || tgM[s] || N[I.CARD + i] === 2) continue; const v = m.ab[i * NAB + AB.HED] + m.ab[i * NAB + AB.JMP]; if (v > bv) { bv = v; bi = s; } }
    if (bi >= 0) tgM[bi] = 1;
  }
  for (let s = 1; s < 11; s++) {
    const i = j0 + s, r = role[i];
    // fo: 領域を決めたあとに足す前後の動き（指示）。ゾーン配置のとき、f・g は「標準の指示（すべて 0）」での位置で、fx・gx は「いまの指示での位置」。
    // 指示の効きは、従来の式での標準との差（fx-f・gx-g）をそのまま足す（領域の枠は標準の動きだけを縛る。指示の効きを枠で消さない）
    let f, g, fo = 0, fx = 0, gx = 0;
    if (Z) {
      const cf = zv(Z, sd, s, 0, zw), cg = zv(Z, sd, s, 1, zw);
      f = cf; g = cg;
      fx = att ? cf : zcF + (cf - zcF) * (tc.comprD / ZD0); // 守備: 指示 コンパクトさ（縦の詰め）
      gx = cg * (att ? ap.wideK * (r === ROLE.W ? ap.wingK : 1) : tc.widthD / ZW0); // 攻撃: 指示 幅（全体の広がり）・攻め方（ウイングの内外）／守備: 指示 コンパクトさ（横幅）
      const zm = ZM + K_IN_FREE * m.ins[i * 4 + 2]; // 個人指示 自由(+)/位置を守る(-): 領域の外へ出てよい余白
      zr[i * 4] = zv(Z, sd, s, 2, zw) - zm; zr[i * 4 + 1] = zv(Z, sd, s, 3, zw) + zm; zr[i * 4 + 2] = zv(Z, sd, s, 4, zw) - zm; zr[i * 4 + 3] = zv(Z, sd, s, 5, zw) + zm;
    } else {
      f = cx0 + (-HL + fd[i] * 2 * HL - cx0) * compr + (att ? shiftA * KX_ATT[r] : shiftD * KX_DEF[r]);
      g = fl[i] * HW * 0.9 * (att ? (r === ROLE.W || r === ROLE.S ? 1.05 : 0.96) * ap.wideK * (r === ROLE.W ? ap.wingK : 1) : tc.widthD); // 攻撃: 指示 幅（全体の広がり）・攻め方（ウイングの内外）
    }
    if (!att) fo += tc.lineOff * LINE_W[r] + tc.frontOff * FRONT_W[r]; // 守備: ライン高さ（ブロック全体）とプレス開始位置（前線の押し上げ）
    else if (wa !== 0 && r >= ROLE.M) fo += 5 * wa; // 奪った直後: 縦に速く(+)は前線が前へ、キープ(-)は少し下がって寄る
    if (att && m.ins[i * 4] > 0) fo += K_IN_STAY * m.ins[i * 4]; // 個人指示 上がる(+)。残る(-)は、最終ラインで切ったあとに引く（v69）
    if (tgM[s]) fo += PW_UP; // パワープレー: 長身のCBが前線へ
    if (att && r === ROLE.S) { // SBはボール側で高く上がる。逆サイドは絞って最終ラインに残る（カウンターへの備え）
      const w = clamp((sfx + 15) / 45, 0, 1), near = clamp(0.5 + (fl[i] > 0 ? sfy : -sfy) / 20, 0, 1);
      fo += SB_UP * ap.sbUpK * w * (0.35 + 0.65 * near);
      if (Z) { const tk = SB_TUCK * (1 - near) * w; g *= 1 - tk; gx *= 1 - tk * tc.tuckK; } // 標準の指示の絞り（tuckK=1）と、いまの指示（リスク）の絞り
      else g *= 1 - SB_TUCK * tc.tuckK * (1 - near) * w;
    }
    if (Z) {
      g = clamp(g + (sfy - g) * (att ? ZFAR0 : ZSH0), -HW + 2, HW - 2); // ボール側へ寄る（標準の指示では 攻撃: 逆サイドの選手の寄る割合 ZFAR0・守備 ZSH0）
      gx = clamp(gx + (sfy - gx) * (att ? ap.farShift : tc.shiftY), -HW + 2, HW - 2); // いまの指示（攻撃: 指示 幅。守備: 指示 コンパクトさ）
      const f0 = clamp(f, zr[i * 4], zr[i * 4 + 1]), g0 = clamp(g, zr[i * 4 + 2], zr[i * 4 + 3]); // 標準の動きは領域の中へ
      if (m.cues && (m.ins[i * 4 + 2] > 0.5 || m.ins[i * 4 + 2] < -0.5)) { // 演出キュー: 個人指示の余白が無ければ領域の枠に収まっていた動き（結果は変えない）
        const dm = K_IN_FREE * m.ins[i * 4 + 2], fs = clamp(f, zr[i * 4] + dm, zr[i * 4 + 1] - dm), gs = clamp(g, zr[i * 4 + 2] + dm, zr[i * 4 + 3] - dm);
        if (Math.abs(fs - f0) + Math.abs(gs - g0) > 3) cue(m, CUE.INSTR, i, m.ins[i * 4 + 2] > 0 ? INSTRC.FREE : INSTRC.KEEP, 0, CUE_INSTR_GAP);
      }
      f = f0 + (fx - f) + fo; g = clamp(g0 + (gx - g), -HW + 2, HW - 2);
    } else f += fo;
    if (wB > 0) { // 後ろからつなぐ: CBが外へ開く（GKから見て横へ出る）・守備的MFがCBの前（ボール側寄り）へ降りる
      const u = ap.bsK * wB;
      if (r === ROLE.C) { const a = g < 0 ? -g : g, b = Math.min(a * (1 + BS_CB), Math.max(a, BS_CBMAX)), n = a + (b - a) * u; g = g < 0 ? -n : n; }
      else if (i === drop) { f += (Math.min(f, -HL + (Z ? BS_DROPZ : BS_DROP)) - f) * u; g += (BS_DROPY * sfy - g) * u; }
    }
    if (!Z) g = clamp(g + (sfy - g) * (att ? ap.farShift : tc.shiftY), -HW + 2, HW - 2); // 攻撃: 逆サイドの選手がボール側へ寄る割合（指示 幅。広いほど持ち場を保つ）
    if (att && ap.push !== 0) f += RISK_PUSH[r] * ap.push; // リスク: 冒険する(+)は全員が前へ出る（安全に(-)は少し控える）
    if (att && (r >= ROLE.M || r === ROLE.S)) f = Math.min(f, line - 0.7); // 攻撃の選手は最終ラインを越えない
    if (att && m.ins[i * 4] < 0) f += K_IN_STAY * m.ins[i * 4]; // 個人指示 残る(-)
    if (att && m.rest[i] >= 0 && m.rest[i] < tc.restN) f = Math.min(f, 3 + 0.25 * sfx); // リスクが低い指示: CB以外の深い選手は、ハーフウェー付近（ボールが敵陣深くでも 10m 前後まで）に残る（カウンターへの備え）
    else if (!att && r <= ROLE.D && r !== ROLE.G) f = Math.max(f, -HL + tc.floorD); // 守備のラインは、ゴールライン際に張り付かない
    f = clamp(f, -HL + 4, HL - 3);
    hx[i] = f * dir; hy[i] = g * dir;
  }

  if (!att && m.ochg.length) { // E4-b: order「戻る」: 持ち場を、ボールより BACK_D m 以上自陣側へ下げる（持ち場がもっと深ければそのまま）
    for (let s = 1; s < 11; s++) { const i = j0 + s, o = activeOrder(m, i); if (o && o.act === 'back') hx[i] = clamp(Math.min(hx[i] * dir, bfx - BACK_D), -HL + 4, HL - 3) * dir; }
  }
  if (!att) { // ライン統率（v30）: 最終ライン（GKの統率も数える）の統率が高いほど前後が揃い、低いと乱れる
    let n = 0, sm = 0, ld = 0;
    for (let s = 0; s < 11; s++) {
      const i = j0 + s;
      if (role[i] > ROLE.D) continue;
      const d = m.ab[i * NAB + AB.LDR] - 10;
      if (Math.abs(d) > Math.abs(ld)) ld = d;
      if (role[i] !== ROLE.G) { n++; sm += hx[i] * dir; }
    }
    if (n > 1 && ld !== 0) {
      const c = clamp(K_LD_L * ld, -0.5, 0.6), mean = sm / n;
      for (let s = 1; s < 11; s++) { const i = j0 + s; if (role[i] <= ROLE.D) hx[i] = (hx[i] * dir + c * (mean - hx[i] * dir)) * dir; }
    }
    // オフサイドトラップ（v46）: 相手の保持者が自由（圧力が低い）で、ボールが自陣深くでないとき、ラインがそろって上がる（統率が低いと、上がり損ねる選手が出る）
    const oc = N[I.OWN];
    if (tc.trapK > 0 && oc >= 0 && m.team[oc] !== k) {
      const gt = tc.trapK * clamp((TRAP_P - pressureAt(m, px[oc], py[oc], 1 - k)) / TRAP_P, 0, 1) * clamp((bfx + 30) / 15, 0, 1);
      if (gt > 0) {
        const pf = clamp(TRAP_FAIL - K_TRAP_L * ld, 0.02, 0.5), sg = m.t >> 5;
        for (let s = 1; s < 11; s++) {
          const i = j0 + s; if (role[i] > ROLE.D) continue;
          if (hash4(m.seed, sg, i, 97) / 4294967296 < pf) continue; // 上がり損ねる
          const up = gt * (TRAP_UP + TRAP_J * (hash4(m.seed, sg, i, 98) / 4294967296 - 0.5)), f0 = hx[i] * dir;
          hx[i] = clamp(Math.min(f0 + up, Math.max(f0, bfx - 3)), -HL + 4, HL - 3) * dir;
        }
      }
    }
  }

  // 役割の割り当て（8tickごと。ボールの状況が変わったときはすぐ）
  const key = (P + 1) + 4 * (loose ? 1 : 0) + 8 * (recv >= 0 ? 1 : 0) + 16 * (N[I.LOCK] > 0 ? 1 : 0) + 32 * (live ? 1 : 0) + (m.ochg.length ? 64 * orderMask(m, k, att, own) : 0); // E4-b: order が始まる・終わるときも作り直す
  const replan = (m.t + (loose ? k : 4 * k)) % (loose ? 2 : REPLAN) === 0 || N[I.PLANK + k] !== key;
  N[I.PLANK + k] = key;
  if (replan) {
    if (j0 !== own) act[j0] = ACT.HOME;
    for (let s = 1; s < 11; s++) {
      const i = j0 + s;
      pa[i] = act[i];
      if (i === own) continue;
      if (act[i] === ACT.FOLLOW && tmr[i] > 0 && att) continue;
      act[i] = ACT.HOME; tgt[i] = -1;
    }
    if (loose) assignChase(m, k, att, recv, bfx, bfy);
    if (att) {
      const c = own >= 0 ? own : (recv >= 0 && team[recv] === k ? recv : -1);
      assignAttack(m, k, dir, c, c >= 0 ? px[c] : bx, c >= 0 ? py[c] : by, bfx, line);
    } else assignDefense(m, k, dir, bx, by, own);
    if (m.ochg.length) applyOrders(m, k, dir, att, own, line);
  }
  applyTargets(m, k, dir, att, own, bx, by, bfx, bfy);
}

// E4-b: オフザボールの指示 order を、役割の割り当ての上に重ねる（割り当ての作り直しのたび。order が始まる・終わるときは必ず作り直す）。
// 走り込む・裏へ抜ける・要求は、味方が持っているとき（持ち主が他の選手のとき）だけ。寄せる・マークは相手が持っているとき。戻るは hx を下げるだけ（planTeam）で、全力で戻る（applyTargets）。
// 持ち主・退場者・ボールを追う／受ける役の選手には重ねない。持っている／持っていないが合わない間は、order は効かない（通常の動き）
function applyOrders(m, k, dir, att, own, line) {
  const { N, act, tgt, tx, ty, px, py } = m, j0 = k * 11;
  for (let s = 1; s < 11; s++) {
    const i = j0 + s, o = activeOrder(m, i);
    if (!o || i === own || N[I.CARD + i] === 2 || act[i] === ACT.CHASE || act[i] === ACT.RECV) continue;
    switch (o.act) {
      case 'run': if (!att) break; act[i] = ACT.RUN; tx[i] = o.x; ty[i] = o.y; break;
      case 'behind': if (!att) break; act[i] = ACT.RUN; tx[i] = Math.min(line + BEHIND_D, HL - 3) * dir; ty[i] = (1 - o.j) * BEHIND_W * HW * dir; break;
      case 'request': if (!att || own < 0 || m.team[own] !== k) break; act[i] = ACT.SUPPORT; supportSpot(m, k, i, dir, px[own], py[own], line, 1e9, -1e9); break;
      case 'move': if (att) break; act[i] = ACT.RUN; tx[i] = o.x; ty[i] = o.y; tgt[i] = -1; break; // 守備で指定の場所へ（相手が持つときだけ）
      case 'press': if (att) break; act[i] = ACT.PRESS; tgt[i] = -1; break;
      case 'mark': {
        const q = (1 - k) * 11 + o.j;
        if (att || N[I.CARD + q] === 2) break;
        for (let u = j0 + 1; u < j0 + 11; u++) if (u !== i && act[u] === ACT.MARK && tgt[u] === q) { act[u] = ACT.HOME; tgt[u] = -1; } // 同じ相手に付いていた別の選手は持ち場へ
        act[i] = ACT.MARK; tgt[i] = q; break;
      }
      case 'back': if (att) break; act[i] = ACT.HOME; tgt[i] = -1; break; // 持ち場（planTeam が下げた hx）へ全力で。マーク・寄せを外す
      default: break;
    }
  }
}

// 全員の役割と目標を更新する
// 統率（v30）: 選手ごとの「近くのいちばん声の大きい統率」m.ldv（基準 10 からの差。±）と、チームの統率 m.ldm を作る（毎tick。状態ではない）
function leadership(m) {
  const { px, py, ab, ldv } = m;
  for (let k = 0; k < 2; k++) {
    const a = k * 11; let sum = 0, mx = 0;
    for (let i = a; i < a + 11; i++) { const d = ab[i * NAB + AB.LDR] - 10; sum += d; if (Math.abs(d) > Math.abs(mx)) mx = d; }
    m.ldm[k] = 0.5 * (sum / 11 + mx);
    for (let i = a; i < a + 11; i++) {
      let best = (ab[i * NAB + AB.LDR] - 10) * LD_S;
      for (let j = a; j < a + 11; j++) {
        if (j === i) continue;
        const dx = px[j] - px[i], dy = py[j] - py[i], d2 = dx * dx + dy * dy;
        if (d2 >= LD_R * LD_R) continue;
        const v = (ab[j * NAB + AB.LDR] - 10) * (1 - Math.sqrt(d2) / LD_R);
        if (Math.abs(v) > Math.abs(best)) best = v;
      }
      ldv[i] = best;
    }
  }
}

export function think(m) {
  m.wrkX.fill(1);
  leadership(m);
  const N = m.N, live = N[I.PHASE] === PHASE.LIVE, own = live ? N[I.OWN] : -1;
  const P = own >= 0 ? m.team[own] : N[I.POSS];
  if (live && own < 0) predictBall(m);
  for (let k = 0; k < 2; k++) planTeam(m, k, P, own, live);
  if (N[I.SETP] > 0) setPieceTargets(m);
  else if (CK_HOLD > 0 && live && own < 0 && N[I.CKF] > 0 && N[I.CKF] === N[I.KICKT] && m.t - N[I.CKF] < CK_HOLD) ckHold(m); // v73: コーナーの球が飛んでいる間
}

// ── 再開（スローイン・ゴールキック・コーナー）──
// 蹴る選手が立つ位置（ボールの脇）。スローインは線の外、ゴールキックはボールの後ろ、コーナーはフィールド側の脇
export const CARD_CAUT = 0.75; // 警告を受けた選手は、そのあと慎重になる（ファウルの確率の倍率）
const FOUL_F = 0.55, FOUL_A = 0.02, FOUL_T = 0.015, FOUL_M = 0.04, FOUL_W = 0.12, FOUL_C = 0.03, FOUL_BOX = 0.08; // ファウルの確率（tackles を見る）
export function standSpot(sp, rx, ry, ad = 1) { // ad: 蹴るチームの攻める向き（x の符号）
  const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1;
  if (sp === SP.THROW) return [rx, ry + sy * 0.5];
  if (sp === SP.GKICK) return [rx + sx * 0.8, ry];
  if (sp === SP.FK || sp === SP.DFK || sp === SP.PEN) return [rx - ad * (sp === SP.PEN ? 1.0 : 0.9), ry]; // フリーキック・ペナルティ: ボールの後ろ（攻める向きの反対側）
  return [rx - sx * 0.9, ry - sy * 0.5];
}
export function takerReady(m) {
  const tk = m.N[I.TAKER]; if (m.N[I.DOWN + tk] > m.t) return false; // 倒れている選手は蹴れない（v40）
  const st = standSpot(m.N[I.SETP], m.F[F_R], m.F[F_R + 1], dirOf(m.N, m.team[tk]));
  return (m.px[tk] - st[0]) * (m.px[tk] - st[0]) + (m.py[tk] - st[1]) * (m.py[tk] - st[1]) < 1.44;
}
// 相手の選手が (x,y) にいてはいけない再開のとき、出てよい最寄りの点を返す（問題なければ null）。
// スローイン2m・コーナー9.15m（少し余裕を見て 2.2 / 9.4）、ゴールキックはペナルティエリアの外。
export function keepOut(sp, x, y, rx, ry) {
  if (sp === SP.THROW || sp === SP.CORNER) {
    // 押し出すのは、ピッチの内側（と横）へだけ。ライン側へはみ出している選手は、先にラインの上へ寄せてから数える（外へ押し出さない）
    const R = sp === SP.CORNER ? 9.4 : 2.2, sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1;
    let dx = clamp(x, -HL, HL) - rx, dy = clamp(y, -HW, HW) - ry;
    if (dy * sy > 0) dy = 0;
    if (sp === SP.CORNER && dx * sx > 0) dx = 0;
    const d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return null;
    if (d2 < 1e-6) return [clamp(rx - sx * R, -HL, HL), ry];
    const d = Math.sqrt(d2);
    let ox = rx + (dx / d) * R, oy = ry + (dy / d) * R;
    if (ox > HL || ox < -HL) { ox = clamp(ox, -HL, HL); const h = Math.sqrt(Math.max(0, R * R - (ox - rx) * (ox - rx))); oy = ry + (dy >= 0 ? h : -h); } // ゴールライン際のスローイン: ラインに沿って R の距離へ
    return [ox, clamp(oy, -HW, HW)];
  }
  if (sp === SP.PEN) { // ペナルティ: 蹴る人とGK以外は、エリアの外で、ペナルティマークから 9.15m（余裕を見て 9.4）離れる
    const sx = rx > 0 ? 1 : -1, ex = (x * sx > HL - PA_D - 0.1 && Math.abs(y) < PA_HW + 0.1), dx0 = x - rx, dy0 = y - ry, in0 = dx0 * dx0 + dy0 * dy0 < 9.4 * 9.4;
    if (!ex && !in0) return null;
    let ux = dx0, uy = dy0, d = Math.sqrt(dx0 * dx0 + dy0 * dy0);
    if (d < 1e-3) { ux = -sx; uy = 0; d = 1; }
    ux /= d; uy /= d;
    for (let r = 9.4; r < 40; r += 0.5) {
      const ox = clamp(rx + ux * r, -HL, HL), oy = clamp(ry + uy * r, -HW, HW);
      if (!(ox * sx > HL - PA_D - 0.1 && Math.abs(oy) < PA_HW + 0.1)) return [ox, oy];
    }
    { // どの向きでもエリアから出られない（ゴールライン側にいた）選手は、エリアの縁のうち、ペナルティマークから 9.4m 離れた点へ（v46: 以前は縁の同じ y で、マークから 6.5m の近さだった）
      const ex = sx * (HL - PA_D - 1), ddx = ex - rx, ddy = Math.sqrt(Math.max(0, 9.4 * 9.4 - ddx * ddx));
      return [ex, ry + (y >= ry ? ddy : -ddy)];
    }
  }
  if (sp === SP.FK || sp === SP.DFK) { // フリーキック: 相手は 9.15m（少し余裕を見て 9.4）離れる。ピッチの外へは出さない
    const R = 9.4, dx = x - rx, dy = y - ry, d2 = dx * dx + dy * dy;
    if (d2 >= R * R) return null;
    const sx = rx > 0 ? 1 : -1, d = Math.sqrt(d2), ux = d < 1e-3 ? -sx : dx / d, uy = d < 1e-3 ? 0 : dy / d;
    return [clamp(rx + ux * R, -HL, HL), clamp(ry + uy * R, -HW, HW)];
  }
  if (sp === SP.GKICK) {
    const sx = rx > 0 ? 1 : -1;
    return x * sx > HL - PA_D && Math.abs(y) < PA_HW ? [sx * (HL - PA_D - 0.6), y] : null;
  }
  return null;
}
// コーナーで攻撃側の選手が入る位置 [ゴールラインからの距離, 蹴る側へのずれ]
const CORNER_SPOTS = [[5, 2.5], [9, 0.5], [6.5, -5], [11, -3.5], [4, -1.5], [12, 4]]; // v39: 4人→6人（コーナーの得点が減りすぎたため）。v73: 4人目を [14,-3]→[11,-3.5]（ファーの受け手が1人だけだった）
// コーナーの守備の位置（v39）[ゴールラインからの距離, 蹴る側へのずれ]。ポスト2人・ゾーン。攻撃側の選手には、その位置からゴール側 CK_MARK_D m で付く
const CK_DEF_POST = [[1.0, 3.0], [1.0, -3.0]], CK_DEF_ZONE = [[5.5, 0], [11, 1.5], [11, -4.5], [16.5, 0]], CK_MARK_D = 2.2, CK_MARK_N = 4, CK_ZONE_N = 2; // 付く人数の上限（攻撃6人のうち、ヘディングの強い順に4人。残りの2人はゾーン守備が見る）
const CK_AX = new Float64Array(CORNER_SPOTS.length), CK_AY = new Float64Array(CORNER_SPOTS.length), CK_U = new Uint8Array(11); // 作業用（毎tick書き直す。状態ではない）
// コーナーのゴール前の位置（攻撃6人・守備）。蹴る前（setPieceTargets）と、蹴った球が飛んでいる間（ckHold）が同じ式
function cornerTargets(m, tk, rx, ry) {
  const { N, px, tx, ty, pc, team, ab, usedO } = m, rt = team[tk];
  let nAtt = 0;
  // 攻撃側: ヘディングに強い6人がゴール前の決まった位置へ
  const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1;
  usedO.fill(0);
  for (let n = 0; n < CORNER_SPOTS.length; n++) {
    let a = -1, ba = -1e9;
    for (let s = 1; s < 11; s++) {
      const i = rt * 11 + s;
      if (i === tk || usedO[i]) continue;
      const sc = ab[i * NAB + AB.HED] + 0.5 * ab[i * NAB + AB.JMP] - 0.02 * Math.abs(px[i] - sx * (HL - 8));
      if (sc > ba) { ba = sc; a = i; }
    }
    if (a < 0) break;
    usedO[a] = 1;
    tx[a] = sx * (HL - CORNER_SPOTS[n][0]); ty[a] = sy * CORNER_SPOTS[n][1]; pc[a] = 0.85;
    CK_AX[n] = tx[a]; CK_AY[n] = ty[a]; nAtt = n + 1;
  }
  // 守備側（v39。SHO「CK守備が、ゴール前の相手選手にしか付いていない」）: 個人指示「前に残る」の選手以外は全員ゴール前の守備位置へ。
  // 優先順に、ポスト2人 → 攻撃側の強い順に CK_MARK_N 人へ付く（ゴール側）→ ゾーン（6ヤード・エリア縁）。各位置へ、まだ空いている最寄りの選手を割り当てる。人数が足りなければ後ろの位置を空ける。
  const d0 = (1 - rt) * 11;
  let nd = 0;
  for (let s = 1; s < 11; s++) { const i = d0 + s; CK_U[s] = (N[I.CARD + i] === 2 || m.ins[i * 4] > 0) ? 1 : 0; if (!CK_U[s]) nd++; }
  const nMk = nAtt < CK_MARK_N ? nAtt : CK_MARK_N, nSp = CK_DEF_POST.length + nMk + CK_ZONE_N;
  for (let q = 0; q < nSp && nd > 0; q++) {
    let wx, wy;
    if (q < CK_DEF_POST.length) { wx = sx * (HL - CK_DEF_POST[q][0]); wy = sy * CK_DEF_POST[q][1]; }
    else if (q < CK_DEF_POST.length + nMk) { const n = q - CK_DEF_POST.length; wx = CK_AX[n] + sx * CK_MARK_D; wy = CK_AY[n]; }
    else { const z = CK_DEF_ZONE[q - CK_DEF_POST.length - nMk]; wx = sx * (HL - z[0]); wy = sy * z[1]; }
    let bi = -1, bd = 1e18;
    for (let s = 1; s < 11; s++) { if (CK_U[s]) continue; const i = d0 + s, dx = px[i] - wx, dy = m.py[i] - wy, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; bi = s; } }
    if (bi < 0) break;
    CK_U[bi] = 1; nd--;
    const i = d0 + bi; tx[i] = wx; ty[i] = wy; pc[i] = 0.9;
  }
}
// v73: コーナーの浮き球が飛んでいて、まだ誰も触っていない間は、ゴール前の選手は位置を保ち（v72 は蹴った瞬間に通常の持ち場へ戻り、受け手以外がゴール前を離れた）、
// 攻撃側の、着地点に近い CK_RUSH 人（受け手以外）が着地点へ詰める。追う・受ける役の選手と、ゴール前にいない選手は通常どおり。CK_HOLD=0 で v72
const CK_HOLD = 60, CK_RUSH = 2, CK_BX = 20, CK_BY = 16; // 保つ最長の tick・詰める人数・対象（ゴールラインから CK_BX m・中央から CK_BY m 以内）
const CK_TX = new Float64Array(NP), CK_TY = new Float64Array(NP), CK_PC0 = new Float64Array(NP); // 作業用
function ckHold(m) {
  const { F, N, px, py, tx, ty, pc, act, team, slot } = m, tk = N[I.TAKER], rx = F[F_R], ry = F[F_R + 1], sx = rx > 0 ? 1 : -1;
  CK_TX.set(tx); CK_TY.set(ty); CK_PC0.set(pc);
  cornerTargets(m, tk, rx, ry);
  for (let i = 0; i < NP; i++) if (i === tk || act[i] === ACT.CHASE || act[i] === ACT.RECV || px[i] * sx <= HL - CK_BX || Math.abs(py[i]) >= CK_BY) { tx[i] = CK_TX[i]; ty[i] = CK_TY[i]; pc[i] = CK_PC0[i]; }
  const lx = N[I.CKX] / 100, ly = N[I.CKY] / 100, j0 = team[tk] * 11;
  for (let n = 0, used = 0; n < CK_RUSH; n++) {
    let bi = -1, bd = 1e18;
    for (let i = j0 + 1; i < j0 + 11; i++) {
      if (i === tk || i === N[I.RECV] || (used & (1 << (i - j0))) || N[I.CARD + i] === 2 || slot[i] === 0) continue;
      const d = (px[i] - lx) * (px[i] - lx) + (py[i] - ly) * (py[i] - ly);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi < 0) break;
    used |= 1 << (bi - j0); tx[bi] = lx; ty[bi] = ly; pc[bi] = 1;
  }
}
function setPieceTargets(m) {
  const { F, N, px, tx, ty, pc, team, ab, usedO } = m;
  const sp = N[I.SETP], tk = N[I.TAKER], rt = team[tk], rx = F[F_R], ry = F[F_R + 1];
  const st = standSpot(sp, rx, ry, dirOf(N, rt));
  tx[tk] = st[0]; ty[tk] = st[1]; pc[tk] = 0.8;
  const gkD = (1 - rt) * 11;
  let nAtt = 0;
  if (sp === SP.PEN) { const sx = rx > 0 ? 1 : -1; tx[gkD] = sx * (HL - 0.5); ty[gkD] = 0; pc[gkD] = 0.8; } // ペナルティ: 守るGKはゴールライン上
  if (sp === SP.CORNER) cornerTargets(m, tk, rx, ry);
  for (let i = 0; i < NP; i++) { // 相手は規定の距離の外へ（ペナルティは、蹴る人と守るGK以外の全員）
    if (sp === SP.PEN ? (i === tk || i === gkD) : team[i] === rt) continue;
    const o = keepOut(sp, tx[i], ty[i], rx, ry);
    if (o) { tx[i] = o[0]; ty[i] = o[1]; pc[i] = 0.9; }
  }
}

// 目標へ向かって、最高速度（×走る強さ）と加速度の範囲で動く。重なった選手は少し離す。
export function movePlayers(m) {
  const { px, py, vx, vy, tx, ty, pc, vmax, acc, slot } = m, N = m.N;
  for (let i = 0; i < NP; i++) {
    if (N[I.DOWN + i] > m.t) { vx[i] = vy[i] = 0; continue; } // 倒れている選手は動けない（v40）
    const dx = tx[i] - px[i], dy = ty[i] - py[i], d = Math.sqrt(dx * dx + dy * dy), cap = runCap(vmax[i], m.vmax0[i], m.lvB, pc[i]) * (N[I.STUM + i] > m.t ? K_BC_SLOW : 1); // 体どうしの当たりでよろけている間は遅い（段3）
    let wx = 0, wy = 0;
    const a = m.act[i], urgent = a === ACT.PRESS || a === ACT.CHASE || a === ACT.RECV || a === ACT.CARRY || a === ACT.RUN || slot[i] === 0;
    const dz = urgent ? 0.4 : 0.8; // 目標の近くでは止まる（持ち場や間合いの細かい修正で走り回らない）
    if (d > dz) { // 近づくほど減速（寄せる・追う役は反応を速く）
      const s = Math.min(cap, (d - dz) * (urgent ? 2.6 : 1.5)) / d; wx = dx * s; wy = dy * s;
    }
    let ax = wx - vx[i], ay = wy - vy[i];
    let lim = acc[i] * (slot[i] === 0 ? (pc[i] >= 1 ? 3 : 2) : 1) * DT;
    if (m.pOn) { const ww = Math.sqrt(wx * wx + wy * wy); if (ww > 0.3) lim *= TURN_ACC + (1 - TURN_ACC) * 0.5 * (1 + (wx * m.fcx[i] + wy * m.fcy[i]) / ww); } // 認知: 動きたい向きが体の向きとずれるほど、加速が遅れる
    const da = Math.sqrt(ax * ax + ay * ay);
    if (da > lim) { const s = lim / da; ax *= s; ay *= s; }
    vx[i] += ax; vy[i] += ay;
    px[i] = clamp(px[i] + vx[i] * DT, -HL - 2, HL + 2);
    py[i] = clamp(py[i] + vy[i] * DT, -HW - 2, HW + 2);
  }
  for (let i = 0; i < NP; i++) {
    for (let j = i + 1; j < NP; j++) {
      const dx = px[j] - px[i], dy = py[j] - py[i], d2 = dx * dx + dy * dy;
      if (d2 < 0.49 && d2 > 1e-9) {
        const di = N[I.DOWN + i] > m.t, dj = N[I.DOWN + j] > m.t; if (di && dj) continue; // 倒れている選手は押されても動かない（v40。相手が全部離れる）
        const d = Math.sqrt(d2), s = (0.7 - d) / (2 * d), si = s * (di ? 0 : dj ? 2 : 1), sj = s * (dj ? 0 : di ? 2 : 1);
        px[i] = clamp(px[i] - dx * si, -HL - 2, HL + 2); py[i] = clamp(py[i] - dy * si, -HW - 2, HW + 2); px[j] = clamp(px[j] + dx * sj, -HL - 2, HL + 2); py[j] = clamp(py[j] + dy * sj, -HW - 2, HW + 2); // 重なりを離す（場外の余白の外へは押し出さない）
      }
    }
  }
}

// ボールを持っている間は、足元（進む向きに0.45m）に付いてくる。ライン越えの判定もここで行う。
export function carryBall(m) {
  const { F, N, px, py, vx, vy, tx, ty, team, ab, cd, t, seed } = m, o = N[I.OWN];
  if (N[I.SETP] > 0) { // 再開の準備中: ボールは置かれた位置から動かない
    F[F_B + 6] = F[F_B]; F[F_B + 7] = F[F_B + 1];
    F[F_B] = F[F_R]; F[F_B + 1] = F[F_R + 1]; F[F_B + 2] = BALL_R; F[F_B + 3] = F[F_B + 4] = F[F_B + 5] = F[F_B + 8] = F[F_B + 9] = 0;
    return BALL_EV.NONE;
  }
  let dx = tx[o] - px[o], dy = ty[o] - py[o], d = Math.sqrt(dx * dx + dy * dy);
  if (d < 0.5) { dx = dirOf(N, team[o]); dy = 0; d = 1; } // 止まっているときは相手ゴールの向き
  const gx = px[o] + (dx / d) * 0.45, gy = py[o] + (dy / d) * 0.45;
  F[F_B + 6] = F[F_B]; F[F_B + 7] = F[F_B + 1];
  F[F_B] = gx; F[F_B + 1] = gy; F[F_B + 2] = BALL_R;
  F[F_B + 3] = vx[o]; F[F_B + 4] = vy[o]; F[F_B + 5] = 0;
  if (gx > HL) return Math.abs(gy) < GOAL_HW ? BALL_EV.GOAL_PX : BALL_EV.OUT_PX;
  if (gx < -HL) return Math.abs(gy) < GOAL_HW ? BALL_EV.GOAL_NX : BALL_EV.OUT_NX;
  if (gy > HW) return BALL_EV.OUT_PY;
  if (gy < -HW) return BALL_EV.OUT_NY;
  const sp = Math.sqrt(vx[o] * vx[o] + vy[o] * vy[o]); // 走りながら運ぶと、タッチミスでボールが足元から離れることがある
  if (sp > 2.5 && !(m.slot[o] === 0 && Math.abs(px[o]) > HL - PA_D && Math.abs(py[o]) < PA_HW)) { // 自陣エリア内の GK は、ボールを足元から離さない（v52）
    const k = team[o], A = o * NAB;
    if (f4(seed, t, o, 67) < DT * touchHazard(sp, pressureAt(m, px[o], py[o], k), ab[A + AB.DRI], ab[A + AB.BAL])) {
      const ht = heavyTouch(px[o] * dirOf(N, k), sp, f4(seed, t, o, 69)); // v72: 自陣は短いタッチ
      const a = atan2(vy[o], vx[o]) + normal4(seed, t, o, 68) * ht[1], ca = cos(a), sa = sin(a);
      let v = ht[0];
      const room = rollRoom(gx, gy, ca, sa); // ライン際では、ほとんどの場合ボールを外へ出さずに収める（止まるまでの距離がラインの内側に収まる強さに抑える）
      if (v / m.kr > room && f4(seed, t, o, 70) < 0.8) { v = m.kr * room; if (v < sp + 1) return BALL_EV.NONE; }
      F[F_B + 3] = ca * v; F[F_B + 4] = sa * v; F[F_B + 5] = 0;
      N[I.OWN] = -1; markTouch(m, o, t); N[I.KICKT] = t; N[I.PASSK] = -1; N[I.RECV] = -1; cd[o] = 6;
      N[I.ST + k * ST_N + ST.HEAVY]++;
    }
  }
  return BALL_EV.NONE;
}

// 選手 p がボールをコントロールした
export function takeControl(m, p) {
  const { F, N, team, slot, px, py, vx, vy, tx, ty, pc, act, tgt, tmr } = m;
  const k = team[p];
  receiveBook(m, p);
  act[p] = ACT.CARRY; tgt[p] = -1;
  if (N[I.SETP] > 0) { tmr[p] = 14; tx[p] = px[p]; ty[p] = py[p]; pc[p] = 0; } // 再開: その場で少し周りを見てから蹴る
  else {
    const press = pressureAt(m, px[p], py[p], k);
    const rt = reactTicks(m, p, press);
    tmr[p] = slot[p] === 0 ? rt + 30 : Math.round(0.65 * rt * (1 - 0.35 * winMode(m, k))); // 奪った直後の窓: 縦に速く(+)は判断が速く、キープ(-)は落ち着く。 GKは持ってから少し間を取る。外野手は受ける前に周りを見ているので、最初の判断が早い
    if (slot[p] === 0) { tx[p] = px[p] + vx[p] * 0.3; ty[p] = py[p] + vy[p] * 0.3; pc[p] = 0.5; }
    else startCarry(m, p, press); // 止まらずに運び出す（相手から離れる・空いた方・今の勢い）
  }
  F[F_B + 3] = vx[p]; F[F_B + 4] = vy[p]; F[F_B + 5] = 0;
}

const RECV_STALE = 2.0; // 止まったパスの「受け手」指定を外すまでの秒数（蹴ってから）
// 遠いシュートの「GKが触っても止めきれない」（v49）: GK は、飛んでくるボールの通り道を正確に予測して、通り道の上に立つので、撃たれたシュートを遠い距離ならほぼ全部止めていた（18m 超の決定率が 0〜1%。現実は約 3〜4%）。
// 撃った場所がゴールから GKB_D0(14m) を超えるほど、ボールが GK の手の届く範囲の縁に近いほど（距離の割合の2乗）・速いほど、触っても止めきれず（枠内に届いたまま）入る確率が上がる。近い距離（14m 以内）は変えない。
const GKB_K = 0.4, GKB_D0 = 14, GKB_DW = 12, GKB_S = 0.12, GKB_G = 0.06;
let TD2 = 0; // looseTouch が onTouch を呼ぶ直前に入れる作業用の値（触った選手とボールの通り道の距離²）。使う直前に毎回書くので状態ではない
const GKP_C = 0.7; // GKがシュートをはじくとき、コーナーへ押し出す確率
// GKがボールに触れた: 遅い・低いボールはキャッチ、速いボールははじく
function keeperTouch(m, p, vb) {
  const { F, N, team, ab, t, seed } = m, k = team[p], dir = dirOf(N, k);
  const shotOn = N[I.SHOTK] === 1 - k && t - N[I.SHOTT] < 100;
  const gh = ab[p * NAB + AB.GKH] - GK_ANCHOR.GKH; // ハンドリング: しっかり掴める速さの上限が上がり、はじいたボールが危ない場所へ行きにくい
  const lim = 11 + ab[p * NAB + AB.GKC] + 0.6 * gh + 2 * normal4(seed, t, p, 62);
  if (shotOn && GKB_K > 0) {
    const far = (N[I.SHOTD] - GKB_D0) / GKB_DW;
    if (far > 0) {
      const l = N[I.LAST], sf = l >= 0 && team[l] !== k ? clamp(1 + GKB_S * (ab[l * NAB + AB.SHT] - 10), 0.5, 1.7) : 1, gf = clamp(1 - GKB_G * gh, 0.5, 1.6); // 撃った人のシュート・GKのハンドリングの差
      const fr2 = TD2 / (m.rgk[p] * m.rgk[p] + 1e-9), pb = GKB_K * (far > 1 ? 1 : far) * fr2 * clamp(vb / 18, 0.3, 1.3) * sf * gf;
      if (f4(seed, t, p, 100) < pb) { m.cd[p] = 8; return; } // 触れたが止めきれない（ボールはそのまま進む）
    }
  }
  if (shotOn) { N[I.ST + k * ST_N + ST.SAVE]++; m.log.push([t, EV.SAVE, k, p]); N[I.SHOTK] = -1; if (m.cues) cue(m, CUE.RESULT, p, RESC.SAVE); }
  if (vb <= lim && F[F_B + 2] < 2.4) { takeControl(m, p); return; }
  const a = atan2(0, dir) + normal4(seed, t, p, 63) * clamp(0.9 - 0.05 * gh, 0.4, 1.4), v = (2 + 0.4 * vb) * clamp(1 - 0.03 * gh, 0.7, 1.3); // フィールドの側へ、ばらつきながらはじく
  F[F_B + 3] = cos(a) * v; F[F_B + 4] = sin(a) * v; F[F_B + 5] = 1.5;
  if (shotOn && f4(seed, t, p, 92) < GKP_C) { // はじくだけでなく、ゴールラインの外（ポストの横）へ押し出す: コーナーになる（v26。シュートをはじいたとき GKP_C の確率）
    const sy = F[F_B + 1] > 0.3 ? 1 : F[F_B + 1] < -0.3 ? -1 : (f4(seed, t, p, 93) < 0.5 ? 1 : -1);
    const ex = -dir * HL - F[F_B], ey = sy * (GOAL_HW + 2.5) - F[F_B + 1], D = Math.sqrt(ex * ex + ey * ey) + 1e-6;
    const vo = clamp(D / 0.4, 6, 14); F[F_B + 3] = ex / D * vo; F[F_B + 4] = ey / D * vo; F[F_B + 5] = 1.0; // 0.4秒ほどでラインを越える速さ（遅いと、GKが拾い直す）
  }
  markTouch(m, p, t); N[I.KICKT] = t; m.cd[p] = 8; N[I.PASSK] = -1; N[I.RECV] = -1;
}

// 選手 p が自由なボールに触れた: 速すぎる・圧力が強いと、ファーストタッチが乱れてボールが弾む
function onTouch(m, p, bonus = 0) { // bonus: 空中の競り合いに大きく勝ったときの、触り方の良さ（点数の差 × K_AM）
  const { F, N, team, slot, ab, px, py, t, seed } = m, k = team[p], A = p * NAB;
  const vb = Math.sqrt(F[F_B + 3] * F[F_B + 3] + F[F_B + 4] * F[F_B + 4]);
  const rcv = N[I.PASSK] === k; // 味方のパスを受けるところか
  if (slot[p] === 0 && !rcv) { keeperTouch(m, p, vb); return; } // GK は、味方のパス（バックパス）を手で捕れない。足で受ける（下の、外野手と同じファーストタッチ）
  let lkv = 0; // 連携（v38）: 蹴った人との組の値（なければ 0）
  if (rcv) { const ps0 = N[I.LAST]; if (ps0 >= 0 && ps0 !== p && team[ps0] === k) lkv = m.lk[ps0 * NP + p]; }
  const press = pressureAt(m, px[p], py[p], k) * (rcv ? m.sepK[p] * (1 - K_LK_S * lkv) : 1) * prK(m, p, px[p] * dirOf(N, k)); // プレス耐性（B90）・ポストプレー（敵陣。B90 2回目）は圧力 ×(1−K_TR_PR)（decide.js のパスの見込みと同じ） // 動き出しが上手い選手は、相手から離れて受ける（連携が深いと、さらに離れて受けやすい）
  const bz = F[F_B + 2], air = bz > 0.9 ? 1.5 * (bz - 0.9) + (bz > 1.4 ? 1 : 0) : 0; // 浮いたボールは難しい（ヘディング・胸）
  let pq = 0; // 味方のパスを受けるとき: 蹴った人のパスの質（浮き球は LNG・GKは配球 GKD、地面のパスは PAS）
  if (N[I.PASSK] === k) { const ps = N[I.LAST]; if (ps >= 0 && ps !== p && team[ps] === k) pq = bz > 0.5 ? K_LQ * (slot[ps] === 0 ? ab[ps * NAB + AB.GKD] - GK_ANCHOR.GKD : ab[ps * NAB + AB.LNG] - 10) : K_PQ * (ab[ps * NAB + AB.PAS] - 10); }
  pq += K_LK_Q * lkv;
  const mean = touchMean(ab[A + AB.TRP], ab[A + AB.CMP], vb, press, N[I.PASSK] >= 0, pq + K_CT * (ab[A + AB.CON] - 10) * (1 + 2 * (1 - F[F_STA + p])), m.lvT) + (bz > 1.4 ? 0.2 * ab[A + AB.HED] : 0) - air + bonus; // ファーストタッチの出来の平均（decide.js のパスの見込みと同じ式）
  // ワンタッチ（v25）: 味方のパスを受けるとき・空中のボール（ヘディング・ボレー）は、止める前に、止めずに蹴るほうが良いか比べる（decide.js）。止められる見込みが高く、ゴールからも遠いときは比べない（止めるのが決まっている）
  if (m.otOn && slot[p] !== 0 && (rcv || bz > Z_AIR) && (mean < OT_MEAN || HL - px[p] * dirOf(N, k) < OT_ZONE) && decide(m, p, { pf: touchPf(mean), vb, bz })) return;
  const q = mean + 2.5 * normal4(seed, t, p, 60);
  if (q >= 0) { if (m.cues && press >= 0.4) { if (m.trt[p] & TRAIT_BIT.press_resist) cueT(m, p, 'press_resist', 0, 240); else if (prK(m, p, px[p] * dirOf(N, k)) < 1) cueT(m, p, 'target_man', 0, 240); } takeControl(m, p); return; } // プレス耐性: 寄せられても収めた
  const a = atan2(F[F_B + 4], F[F_B + 3]) + normal4(seed, t, p, 61), v = Math.max(2, vb * 0.45);
  F[F_B + 3] = cos(a) * v; F[F_B + 4] = sin(a) * v; F[F_B + 5] = 1.5;
  markTouch(m, p, t); N[I.KICKT] = t; m.cd[p] = 8; N[I.PASSK] = -1; N[I.RECV] = -1;
  N[I.ST + k * ST_N + ST.MISC]++;
}

// 空中の競り合いの作業用（1回の呼び出しの中だけで使う。状態ではない）
const CND = new Int32Array(NP), CDS = new Float64Array(NP);

// 前tick→今tickのボールの軌跡に一番近づいた選手が触る。頭・胸の高さ（Z_AIR より上）のボールは、通り道の R_AIR m 以内に相手と味方がそろったら空中の競り合い（aerialDuel）
export function looseTouch(m) {
  const { px, py, team, slot, cd, rgk, F, N } = m;
  const ax = F[F_B + 6], ay = F[F_B + 7], bx = F[F_B], by = F[F_B + 1], bz = F[F_B + 2];
  const ex = bx - ax, ey = by - ay, ee = ex * ex + ey * ey;
  const lock = N[I.LOCK] > 0 ? N[I.LOCKT] : -1, pk = N[I.RECV] >= 0 ? N[I.PASSK] : -1; // pk: 飛んでいるパスを蹴ったチーム
  const air = bz > Z_AIR, shk = N[I.SHOTK]; // shk: 飛んでいるシュートを撃ったチーム（なければ -1）
  let best = -1, bd = 1e18, nc = 0, nt = 0;
  for (let i = 0; i < NP; i++) {
    if (cd[i] > 0 || (lock >= 0 && team[i] !== lock)) continue;
    const gk = slot[i] === 0 && team[i] !== pk; // 味方のパスのときは、GK も外野手と同じ（足・頭で扱う。手は使えない）
    if (bz > (gk ? 2.5 : 2.0)) continue; // 頭・胸で受けられる高さまで
    let s = ee > 1e-9 ? ((px[i] - ax) * ex + (py[i] - ay) * ey) / ee : 1;
    s = s < 0 ? 0 : s > 1 ? 1 : s;
    const dx = ax + ex * s - px[i], dy = ay + ey * s - py[i], d2 = dx * dx + dy * dy, opp = pk >= 0 && team[i] !== pk, rk = (gk ? 1 : 1 + m.mu[team[i]].reach) * (opp ? m.rdK[i] : 1) * (shk >= 0 && team[i] !== shk && !gk && (m.trt[i] & TRAIT_BIT.body_block) ? 1 + K_TR_BB : 1) * (shk >= 0 && team[i] !== shk && !gk && m.tac[team[i]].late === 1 && HL + px[i] * dirOf(m.N, team[i]) < CL_BZ ? 1 + CL_BB : 1); // クロージング: 自陣ゴール前のブロック // 体を張るブロック: 相手のシュートへは足・体の届く範囲が広い
    const rr = gk ? rgk[i] : R_CTRL * rk * (shk >= 0 && team[i] !== shk ? K_SBLK : 1) + (opp && m.act[i] === ACT.CHASE ? K_LUNGE : 0); // 相手のパスには、守備の読みで届く範囲が変わる
    if (d2 < rr * rr && d2 < bd) { bd = d2; best = i; }
    if (air) { const ra = gk ? rgk[i] : R_AIR * rk; if (d2 < ra * ra) { CND[nc] = i; CDS[nc++] = d2; nt |= 1 << team[i]; } }
  }
  if (best < 0) return;
  if (m.cues && shk >= 0 && team[best] !== shk && slot[best] !== 0 && nt !== 3) { if (m.trt[best] & TRAIT_BIT.body_block) cueT(m, best, 'body_block', 0, 60); else cue(m, CUE.RESULT, best, RESC.BLOCK); } // シュートを体で止めた
  TD2 = bd;
  if (m.cues && (m.trt[best] & TRAIT_BIT.second_ball) && looseBall(m) && N[I.LAST] >= 0 && N[I.LAST] !== best) cueT(m, best, 'second_ball', 0, 240); // こぼれ球に先に触った
  if (nt === 3) aerialDuel(m, nc); else onTouch(m, best);
}

// 空中の競り合い: 加わった選手の点数（JMP・HED・STR＋近さ＋乱数。GKは手が使える）が一番高い選手が先に触る。大きく勝つほどきれいに触れる（onTouch の bonus）。
// 触ったあとは onTouch が、止める（きれいに勝つ）か、はじく（触るだけ＝こぼれ球）かを決める。decide.js の aerialP が、同じ式で見込みを見積もる。
function aerialDuel(m, nc) {
  const { team, slot, ab, rgk, N, t, seed } = m;
  let w = -1, ws = -1e9, w2 = -1e9;
  for (let c = 0; c < nc; c++) {
    const i = CND[c], A = i * NAB, d = Math.sqrt(CDS[c]);
    const sc = (slot[i] === 0 && N[I.PASSK] !== team[i] ? airScoreGK(ab[A + AB.JMP], ab[A + AB.GKH], d, rgk[i]) : airScore(ab[A + AB.HED], ab[A + AB.JMP], ab[A + AB.STR], d) + tmA(m, i, m.F[F_B])) + SG_AIR * normal4(seed, t, i, 71); // ポストプレー（B90 2回目）: 敵陣では点数 +K_TR_TM（decide.js aerialP と同じ tmA）
    if (sc > ws) { w2 = ws; ws = sc; w = i; } else if (sc > w2) w2 = sc;
  }
  N[I.ST + ST.AIRD]++; N[I.ST + ST_N + ST.AIRD]++; // 両チームが加わった競り合い
  N[I.ST + team[w] * ST_N + ST.AIRW]++;
  if (m.cues && tmA(m, w, m.F[F_B]) > 0) cueT(m, w, 'target_man', 0, 240); // ポストプレー: 敵陣で競り勝った
  if (m.stats) for (let c = 0; c < nc; c++) statsAir(m, CND[c], CND[c] === w); // 試合の統計
  onTouch(m, w, K_AM * (ws - w2));
}

// ボール保持者 o に、相手が足を出す。奪えるか（きれいに奪う／こぼれる／かわされる）は両者の能力と、
// 足が届く位置関係（保持者の体が間にあると届きにくい）で決まる。
function tackles(m, o) {
  const { F, N, px, py, vx, vy, team, cd, ab, t, seed } = m;
  const k = team[o], j0 = (1 - k) * 11, bx = F[F_B], by = F[F_B + 1];
  let best = -1, bd = 1e9;
  for (let j = j0 + 1; j < j0 + 11; j++) {
    if (cd[j] > 0) continue;
    let reach = 0.75 + 0.012 * ab[j * NAB + AB.TCK];
    if ((px[j] - px[o]) * (bx - px[o]) + (py[j] - py[o]) * (by - py[o]) < 0) reach *= 0.55;
    const dx = px[j] - bx, dy = py[j] - by, d = Math.sqrt(dx * dx + dy * dy);
    if (d < reach && d < bd) { bd = d; best = j; }
  }
  if (best < 0) return;
  const j = best, kj = 1 - k, A = o * NAB, B = j * NAB;
  const rx = px[o] - px[j], ry = py[o] - py[j], dd = Math.sqrt(rx * rx + ry * ry);
  const cs = dd > 0.01 ? ((vx[j] - vx[o]) * rx + (vy[j] - vy[o]) * ry) / dd : 0; // 寄せる速さ
  const qd = 0.6 * ab[B + AB.TCK] + 0.3 * ab[B + AB.AGG] + K_TK_AG * (ab[B + AB.AGG] - 10) + K_TK_SA * (ab[B + AB.STR] - 10) + 0.2 * (ab[B + AB.AGI] - 10) + 0.4 * clamp(cs, 0, 5); // 敏捷: 寄せる側は、相手の切り返しについていける
  const qc = 0.6 * ab[A + AB.DRI] + 0.25 * ab[A + AB.BAL] + 0.15 * ab[A + AB.STR] + K_TK_BD * (ab[A + AB.BAL] - 10) + K_TK_SD * (ab[A + AB.STR] - 10) + 0.3 * (ab[A + AB.AGI] - 10) - (m.pOn ? BLIND * blindOf(m, o, j) : 0); // 認知: 見えていない側から寄せられると、ボールを守れない
  if (f4(seed, t, j, 66) >= (0.05 + 0.004 * ab[B + AB.AGG]) * tcOf(m, kj).tklK) return; // 間合いに入っても、毎tick足を出すわけではない（プレス強度が高いほど出しやすい）
  const mg = qd - qc + 2.2 * normal4(seed, t, j, 64) - 0.5;
  N[I.ST + kj * ST_N + ST.TKL]++;
  if (m.stats) statsTackle(m, j, o, false); // 試合の統計
  { // ファウル（v29）: 取れなかった（遅れて入る・足にかかる）ときに多く、取れたときも少し。荒い選手（AGG）ほど多く、うまい選手（TCK）ほど少ない。守るゴール前では少し減る
    const agg = ab[B + AB.AGG] - 10, tck = ab[B + AB.TCK] - 10;
    let pf = mg < 0 ? FOUL_F + FOUL_A * agg - FOUL_T * tck + FOUL_M * clamp(-mg, 0, 4) : mg < 3 ? FOUL_W + 0.5 * FOUL_A * agg - 0.5 * FOUL_T * tck : FOUL_C;
    const dk = dirOf(N, k);
    if (px[o] * dk > HL - PA_D && Math.abs(py[o]) < PA_HW) pf *= FOUL_BOX;
    if (K_FT_F > 0) pf *= 1 + K_FT_F * (1 - F[F_STA + j]); // 疲れた守備者ほど遅れて入る（v38）
    if (N[I.CARD + j] === 1) pf *= CARD_CAUT; // 警告を受けた選手は慎重になる（v31）
    if (f4(seed, t, j, 93) < pf) { N[I.FOULP] = j + 1; N[I.FOULV] = o + 1; N[I.FOULS] = mg < 0 ? Math.round(100 * clamp(-mg, 0, 4)) : 0; cd[j] = 40; return; }
  }
  if (mg < 0) { cd[j] = mg < -4 ? 40 : 30; return; } // 取れない（大きく外すとかわされて遅れる）
  N[I.ST + kj * ST_N + ST.TKLW]++;
  if (m.stats) statsTackle(m, j, o, true);
  cd[o] = 10;
  if (mg >= 3) { if (m.cues) cue(m, CUE.RESULT, j, RESC.TACKLE, 0, 0); takeControl(m, j); return; } // きれいに奪う
  const a = atan2(by - py[j], bx - px[j]) + normal4(seed, t, j, 65) * 0.6, v = 2.5 + 0.1 * ab[B + AB.TCK];
  F[F_B + 3] = cos(a) * v; F[F_B + 4] = sin(a) * v; F[F_B + 5] = 0;
  F[F_B + 6] = bx; F[F_B + 7] = by;
  N[I.OWN] = -1; markTouch(m, j, t); N[I.KICKT] = t; cd[j] = 4;
}

// 体どうしの当たり（段3。docs/design/ability-use.md §8）: 相手どうしが K_BC_R 以内で、(a) 片方がボールを持つ、(b) ボールが 2m 以内で両者がボールへ向かっている。
// 点数は bodyScore（AI の見込みと同じ式）+ 散らばり。勝った側が先にボールへ・守れる。負けた側はよろけて遅くなる。持つ側が大きく負けるとボールがこぼれる。
// 仕掛けて大きく負けた側は、少し反則（押した）になる。待ち cd は同じ相手と続けて当たらないため。状態は N（STUM・cd）だけ。
function bodyContacts(m) {
  const { F, N, px, py, vx, vy, team, cd, ab, t, seed } = m, o = N[I.OWN], R2 = K_BC_R * K_BC_R;
  if (N[I.FOULP] || N[I.OFFP]) return;
  let w = -1, l = -1, mg = 0;
  if (o >= 0) {
    const k = team[o], j0 = (1 - k) * 11;
    if (m.slot[o] === 0 && Math.abs(px[o]) > HL - PA_D && Math.abs(py[o]) < PA_HW) return; // エリア内の GK は当たらない
    let best = -1, bd = R2;
    for (let j = j0 + 1; j < j0 + 11; j++) {
      if (N[I.BCD + j] > t || N[I.DOWN + j] > t || N[I.CARD + j] === 2) continue;
      const dx = px[j] - px[o], dy = py[j] - py[o], d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = j; }
    }
    if (best < 0) return;
    const j = best, A = o * NAB, B = j * NAB, d = Math.sqrt(bd) || 0.01;
    const cs = ((vx[j] - vx[o]) * (px[o] - px[j]) + (vy[j] - vy[o]) * (py[o] - py[j])) / d; // 寄せる速さ
    mg = bodyScore(ab[B + AB.STR], ab[B + AB.BAL], ab[B + AB.AGG], ab[A + AB.STR], ab[A + AB.BAL], clamp(cs, 0, 5)) + K_BC_SIG * normal4(seed, t, j, 210);
    N[I.BCD + j] = t + K_BC_CD;
    if (mg > 0) { w = j; l = o; } else { w = o; l = j; }
    if (m.stats) statsContact(m, w, l);
    if (m.cues) cue(m, CUE.CONTACT, w, l, Math.round(100 * Math.abs(mg)), 0);
    if (mg > K_BC_SPILL) { // 持つ側が大きく負けた: ボールがこぼれる（タックルのこぼれと同じ処理）
      const bx = F[F_B], by = F[F_B + 1], a = atan2(by - py[j], bx - px[j]) + normal4(seed, t, j, 211) * 0.6, v = 2.5 + 0.1 * ab[B + AB.STR];
      F[F_B + 3] = cos(a) * v; F[F_B + 4] = sin(a) * v; F[F_B + 5] = 0; F[F_B + 6] = bx; F[F_B + 7] = by;
      N[I.OWN] = -1; markTouch(m, j, t); N[I.KICKT] = t; cd[o] = 10; N[I.STUM + o] = t + K_BC_ST; return;
    }
    if (mg > 0) { N[I.STUM + o] = t + K_BC_ST; return; } // よろけるが、ボールは守れる
    N[I.STUM + j] = t + K_BC_ST; // 仕掛けて負けた: よろけ、大きく負けると反則（押した）
    if (mg < -1) {
      let pf = K_BC_FOUL * clamp(-mg - 1, 0, 3) * (1 + 0.05 * (ab[B + AB.AGG] - 10));
      const dk = dirOf(N, k);
      if (px[o] * dk > HL - PA_D && Math.abs(py[o]) < PA_HW) pf *= FOUL_BOX;
      if (N[I.CARD + j] === 1) pf *= CARD_CAUT;
      if (f4(seed, t, j, 212) < pf) { N[I.FOULP] = j + 1; N[I.FOULV] = o + 1; N[I.FOULS] = Math.round(100 * clamp(-mg, 0, 4)); cd[j] = 40; }
    }
    return;
  }
  // (b) こぼれ球・並走: ボールから 2m 以内で、ボールへ向かって走っている相手どうし
  const bx = F[F_B], by = F[F_B + 1];
  if (F[F_B + 2] > 0.5) return; // 空中のボールは対象外
  let a = -1, b = -1, ad = 4, bd = 4, as = 0, bs = 0;
  for (let i = 0; i < NP; i++) {
    if (cd[i] > 0 || N[I.DOWN + i] > t || N[I.CARD + i] === 2) continue;
    const dx = bx - px[i], dy = by - py[i], d2 = dx * dx + dy * dy;
    if (d2 >= 4) continue;
    const d = Math.sqrt(d2) || 0.01, s = (vx[i] * dx + vy[i] * dy) / d; // ボールへ向かう速さ
    if (s < 0.5) continue;
    if (team[i] === 0) { if (d2 < ad) { ad = d2; a = i; as = s; } } else if (d2 < bd) { bd = d2; b = i; bs = s; }
  }
  if (a < 0 || b < 0) return;
  const dx = px[a] - px[b], dy = py[a] - py[b];
  if (dx * dx + dy * dy >= R2) return;
  const f = as >= bs ? a : b, g = f === a ? b : a; // f: 速く向かう側（仕掛ける側）
  mg = bodyScore(ab[f * NAB + AB.STR], ab[f * NAB + AB.BAL], ab[f * NAB + AB.AGG], ab[g * NAB + AB.STR], ab[g * NAB + AB.BAL], Math.abs(as - bs)) + K_BC_SIG * normal4(seed, t, f, 213);
  if (mg > 0) { w = f; l = g; } else { w = g; l = f; }
  cd[l] = K_BC_CD; N[I.STUM + l] = t + K_BC_ST; // 負けた側は先にボールへ行けない（待ち）・よろける
  if (m.stats) statsContact(m, w, l);
  if (m.cues) cue(m, CUE.CONTACT, w, l, Math.round(100 * Math.abs(mg)), 0);
}

export function touches(m) {
  const own = m.N[I.OWN];
  if (own >= 0) { if (!(m.slot[own] === 0 && Math.abs(m.px[own]) > HL - PA_D && Math.abs(m.py[own]) < PA_HW)) tackles(m, own); } // GK がエリア内で持っているときは、奪いに行かない（v24）
  else looseTouch(m);
  if (BC_ON) bodyContacts(m);
}

// 保持者の判断と実行（4層AIの「判断」と「実行」）。
// 選択肢（シュート・パス・スペースへのパス・ドリブル・クリア）に点数をつけ、一番高いものを選ぶ。
// 点数 = ボールを持つ価値(xt)の期待値。乱数は「見え方（点数の誤差）」と「蹴りの誤差」にだけ使う。
import { stepBall } from './ball.js';
import { NP, DT, HL, HW, PA_D, PA_HW, GOAL_HW, GOAL_H, BALL_R, F_B, F_PASS, F_STA, I, ACT, EV, ST, ST_N, SP, PHASE, dirOf } from './consts.js';
import { AB, NAB, GK_ANCHOR } from './abil.js';
import { ROLE } from '../data/formations.js';
import { normal4, f4 } from './core/rng.js';
import { atan2, cos, sin, log, exp, clamp } from './core/math.js';
import { runCap, K_PE, K_TH_B, K_BC_AI, bodyScore, xt, xtA, xgAt, groundPass, lobPlan, rollRoom, timeToCover, timeToCoverV, touchMean, otErr, K_ROLL, R_CTRL, REACT_BASE, K_PQ, K_LQ, K_CS, K_LK_Q, K_LK_S, K_IN_SH, K_IN_PB, K_TR_LS, K_TR_OT, K_TR_HB, K_TR_CI, K_TR_PM, K_TR_FN, K_TR_PR, K_TR_TM, K_TR_TP, K_TR_LP, LU_F, K_TR_SW, K_TR_SWA, SW0, SWW, finNear, R_AIR, Z_AIR, K_LUNGE, SG_AIR, airScore, airScoreGK } from './geom.js';
import { seeAll } from './percept.js';
import { markTouch, receiveBook } from './touchlog.js';
import { TRAIT_BIT } from '../data/traits.js';
import { CV_NOISE, CV_MIN_D, CV_AIM, curvePlan } from './curve.js';
import { statsPass, statsClear, statsShot } from './stats.js';
import { cuePlay } from './cue.js';
import { reqBonus } from './order.js';
import { startLine } from './line.js';

const LOSS_W = 0.75; // ボールを失ったとき、相手がそこから得る価値の重み
const KEEP = 0.008; // ボールを持ち続けること自体の価値（失うと同じ分を失う）
// 前進するパスの加点（v22）: 自陣〜中盤では xt の差が小さく（10m 進んで +0.003）、失う損（自陣ほど大きい）に負けて、前に出せる味方がいても横・後ろのパスが選ばれていた。
// 前進量が PRG_G0 を超えた分（PRG_GW m で最大）× 成功の見込み × 受け手の圧力による割引 prsF(pd) × PRG_B × (2wv−1)（指示「奪った直後」の窓: 標準 1・「縦に速く」2・「キープ」0。1倍の wv のままだと、キープの効き（奪って4秒後のボールの前進 標準との差）が -1.8 → -0.05m に消えた）。prsF を掛けない版は、寄せられている受け手へも前へ出して奪われ、全部入り高プレス 対 標準が 65→75%（掛けると 71%。首振りだけなら 67%。標準誤差 約6pt）。パスを出す位置が PRG_Z0 より前では薄くなり PRG_Z1 でなくなる（ゴール前は zoneCap・gainCap が決める）。
const PRG_B = 0.008, PRG_G0 = 4, PRG_GW = 14, PRG_Z0 = 10, PRG_Z1 = 30;
const K_DRIB = 0.85, K_PASS = 1.0; // 調整用の倍率（一括実行の数値を見て合わせる）
// シュートの価値の倍率: 位置と能力だけの見込み(xG)が低いほど控えめ(SHOT_LO)、高いほど積極的(SHOT_HI)。撃てる位置ほど撃つ意識が強く、遠いシュートは控えめ。
// SHOT_B: 撃つこと自体の価値（こぼれ球・コーナー）。見込みが SHOT_BX 以上の位置でだけ全部つく（遠くの苦し紛れのシュートを減らす）
// v20: 撃てる場面（ゴール11〜25m・見込み2〜6%）で、撃たずに回す・運ぶ・パスするほうが価値が高く、撃つのが1%以下だった（SHO のビューアでの指摘）。撃つ価値を上げた（0.3/1.05/0.03/0.07 → 下の値）
const SHOT_LO = 0.7, SHOT_HI = 1.2, SHOT_X0 = 0.02, SHOT_XW = 0.05, SHOT_B = 0.004, SHOT_BX = 0.06;
// ゴール前の価値の整合。撃つ見込みは「コースに立つ相手（1人ごとに BLK 倍）× 圧力（PRS_S）」で割り引く（強制シュートの実測に合わせた）。
// パスの行き先・運ぶ先の「ボールを持つ価値(xt)」も、同じ式で見積もった「そこで撃てる見込み」の CONT 倍を上限にする。
// 上限が効くのはゴールから ZN m 以内。これが無いと、ゴール前で撃てる場面でも、後ろの味方へのパスや運ぶほうが得に見えて撃たなくなる。
// v20: ZN=15 のとき、上限の外（15m 超）の価値は xt のまま（20m で約0.1。そこで撃つ見込みは約0.04）で、境界に段差ができていた。ボックスの手前（16〜22m）が一番得に見えて、
// そこで回し続け、撃たずに進まない（SHO の指摘）。実測でも、ゴール11〜16.5m で撃つのは 6〜11m の半分ほどだった（20m 付近の実際の得点は xt の1/10）。
// そこで、上限を ZN=36 m まで広げ、上限は「前へ進んでいるぶんの価値 xtA ＋ 撃てる見込み×CONT」にした（段差がなく、ゴールに近いほど高い傾きは残る）。
const BLK = 0.75, PRS_S = 0.3, ZN = 36, CONT = 1.0;
// 撃つとき（v20）: まともな見込みの（SHOT_A0〜SHOT_A0+SHOT_AW）シュートは、その位置の価値 xtA を手放さずに済む（撃つのはチャンスを生かすこと）。見込みが低いシュートは手放す（撃たない）
const SHOT_A0 = 0.06, SHOT_AW = 0.05;
// 撃った球の精度（v32。SHOの指摘: ドフリーでも大きく枠を外す）: 寄せられていない（圧力 0.35 未満）ほど角度の誤差を最大 SHT_FREE(0.5) 減らす。SHT_SG・SHT_V は全体の倍率・初速の上乗せ（1・0 で従来と同じ）
const SHT_SG = 0.42, SHT_V = 0, SHT_FREE = 0.85, SHT_FREEZ = 0.75; // v66: 寄せられていないシュートは横（SHT_FREE）も上下（SHT_FREEZ）もぶれを減らす。戻すなら 0.5・0
// 遠いシュートの弾道（v49。遠くから撃つと、設計どおり 0.9m の高さで着くはずが、空気抵抗と着地の弾みで遅く低く着いていた〔25m で着く速さ 約12m/s・高さ 0.2m。着く前に地面で弾む〕。GKがほぼ全部止めていた）:
//  ①SHT_VF: ゴールまで SHT_VD0(14m) から SHT_VDW(12m) かけて、初速に最大 SHT_VF(m/s) を上乗せ（強く振り抜く）②ゴールまでの距離が SHT_ZD0(12m) を超えるほど、上向きの速さ vz を、ゴールの前で高さ SHT_ZT(0.9m) になる値（stepBall で解く）へ寄せる
const SHT_HVZ = 1.0, SHT_VF = 4, SHT_VD0 = 14, SHT_VDW = 12, SHT_ZD0 = 12, SHT_ZDW = 6, SHT_ZT = 0.9;
const SC = new Float64Array(8); // 弾道の計算用の作業領域（状態ではない）
export function arrZ(D, v0, vz, kr = K_ROLL, wd = null) { // ゴールの前 D m から、水平 v0・上向き vz で蹴ったボールが、ゴールラインを通る高さ（stepBall と同じ刻み）
  SC[0] = HL - D; SC[1] = 0; SC[2] = BALL_R; SC[3] = v0; SC[4] = 0; SC[5] = vz;
  for (let q = 0; q < 100; q++) if (stepBall(SC, 0, 0.05, false, false, null, kr, wd) !== 0) return SC[2];
  return BALL_R;
}
function solveVz(D, v0, lo, hi, zt = SHT_ZT, kr = K_ROLL, wd = null) { // 高さ zt（省略は SHT_ZT）で着く vz（二分法。高さは vz に対して増える）
  for (let q = 0; q < 7; q++) { const mid = 0.5 * (lo + hi); if (arrZ(D, v0, mid, kr, wd) < zt) lo = mid; else hi = mid; }
  return 0.5 * (lo + hi);
} // v48: SHT_V を 0 に戻した（得点水準の調整値ではなく、ブロック・質の足切りで直す。v47 までは +1.0）
// 見込み（位置と能力だけ）が SHOT_MIN 未満の位置からは撃たない（コーナーフラッグ際・遠すぎる位置。SHOの指摘: 絶対に入らない所から撃つ）。ペナルティキックを除く
const SHOT_MIN = 0.018; // v48: 0.03 から下げた（18〜30m のシュートを 1.5→約4本に。SHOの指摘「中長距離が無さすぎる」）
// v48: ペナルティエリア内（ゴールから SHOT_QD m 以内）では、相手・圧力を織り込んだ見込み xg0 が SHOT_QB 未満の質の低いシュートは撃たない（0 で従来）。ワンタッチ（ヘディング・ボレー）は除く（除くとヘディングが 0.86→0.24本に消える）。
// v65: 足切りの見込みは「実際の状況」（全員が見えている shotQ）で出す。本人に見えている相手だけの xg0 で切ると、視野が広い選手ほど相手を多く数えて撃てず、DEC・VIS の効きが消えていた。水準 G>10 では m.lvQ 倍に厳しくする。
const SHOT_QB = 0.07, SHOT_QD = 16.5;
// 直接フリーキック（v41。追7 SHO「フリーキックは、もっとシュート選択するようにして」）。v40 までは、直接FKで撃ったのは 968本中 1本（16〜35m の 234本は 0本）。通常のプレーと同じ「見込み 0.03 以上」の足切り（25m 超は 0.024 で足切り）と
// 価値の比べ方（撃つ 0.005〜0.024 対 ゴール前へのパス・クロス 0.022〜0.046）のためで、撃つ価値が常に負けていた。
// 直す: ①足切りは外し、撃つ価値を「そのFKの得点率（FKC。ボールからゴール中央まで dist m の標準の外野手の実測）× 角度の形 × 能力」にする。止められるだけの位置は価値が低く、自然に撃たなくなる。②DFK_B: フリーで撃てる分の加点（ここを上げるほど撃つ）。
// ③初速: 近いFKは壁を越すために山なりで遅く（DFK_VA）、遠いほど速い（DFK_VB）。GKの届く範囲は 25m 超だとほぼ全部止めるので、初速が同じだと 16〜20m が 4割・20〜25m がほぼ 0 だった（現実は 約12・7%）。
const DFK_VA = -6, DFK_VB = 3.5, DFK_D0 = 16, DFK_DW = 8, DFK_MAXD = 25;
const FKC = [[0, 0.20], [16, 0.20], [20, 0.12], [24, 0.05], [28, 0.012], [34, 0.004], [60, 0.004]]; // 撃つ価値のもとの得点率（ゴール中央までの距離 m）。実測（tools/fklab.js・初速を直したあと）は 16〜25m で約8%・25m超は約0.5% だが、SHO の「もっと撃つ」で 25〜28m を実測より高く置いている（撃つ割合は 20〜25m 45%・25〜30m 10%）
const DFK_B = 0.012;
const fkConv = (d) => { for (let q = 1; q < FKC.length; q++) if (d <= FKC[q][0]) { const a = FKC[q - 1], b = FKC[q]; return a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0]); } return FKC[FKC.length - 1][1]; };
// 運ぶ・パスで「いまの位置より良くなる分」は、そのあいだに守備が寄せてコースが塞がれるので割り引く（撃てる位置に近いほど。GAIN_Z0→GAIN_Z1 m で全面的に）。割り引かないと、
// 撃てる場面でも「もう少し運んでから」「あの味方へ」のほうが得に見えて、撃たずにゴールに近づき続ける（運ぶ=GAIN_KC、パス=GAIN_KP。1 で割り引きなし）
const GAIN_KC = 0.8, GAIN_KP = 1, // v72: 自陣のミスからの得点が減った分、0.5・0.75 から弱めた。 v48: 0.75・0.9 から圧縮を強めた（ゴール前へ入る回数を減らす）
   GAIN_Z0 = 36, GAIN_Z1 = 26;
const gainCap = (v, vh, dgx, gk) => (v <= vh ? v : vh + (1 - (1 - gk) * clamp((GAIN_Z0 - dgx) / (GAIN_Z0 - GAIN_Z1), 0, 1)) * (v - vh));
const WIN_K = 0.5; // 奪った直後の窓での、前へ進める価値・リスクの重みの変え方（指示 ±1 で ±50%）
// 受け手が止められる確率に使う圧力: パスが飛んでいる間に相手が寄る・見えていない相手がいるので、到着時の圧力は、決めた時に見込んだ pd より高い。
// 実測（v15・地面パス約10万本。受け手10・到着の速さ10）で、予測圧力 pd ごとの実際の受け成功率を再現する実効の圧力は 0.50（pd=0）〜0.77（pd=0.56）〜0.85（pd=0.69）だった。
// 実効の圧力 ≒ PA0 + PA1×pd（pd=0 でも到着時に4.7%は圧力下で受けに失敗する）。判断の p が実際より楽観的だった（p=0.65 で実際 0.35 など）主な原因。
const PA0 = 0.5, PA1 = 0.52;
const GKS_P = 0.35, GKS_MIN = 0, GKS_SAFE = 0.85; // GKの安全第一のゲート（v33。圧力が GKS_P 以上で、最良の短いパスの成功見込みが GKS_MIN 未満なら大きく蹴る）。測ると、寄せられたGKの短いパスは96%味方に渡り、ゲートを入れて長く蹴らせるほうが被シュートが増えた（浮き球 8秒以内 100本あたり 12→16〜21）ので無効（0）
// GKの逆サイド展開（v47。SHO「同じサイドにすぐ返して手詰まり・逆サイドへ回す選択も」）: 相手の守備の選手が目標の側より反対側に寄っている（lean）ほど、目標の味方へのパスの価値に加点 GKL_W×lean×（横の離れ）×GKの視野・配球の能力。
// 寄せられているときの「最も確実な短いパス」の選び方にも、同じ傾き GKL_SK×lean を成功見込みに足す。0 で従来。
const GKL_W = 0.04, GKL_SK = 0.30, GKL_Y0 = 6, GKL_YW = 10;
const GK_VIS = 70, GKL_B = 0.008, GKL_S = 0.008, GKL_P = 0.010, GKL_C = 0.012, GKL_A = 0.004, GKL_T = 0.010; // GKの配球（v24）: 見える範囲(m)と、長いキックの加点（基本・ゴールキック・寄せられている・短い出口の乏しさ・GKD。GKL_* を 0 にすると加点なし）
// スルーパス（受け手の前のスペースへ）: 前 SP_L0・SP_L1 m。見込みは、受け手が着く時間（走り込んでいれば勢いから）と、相手が先に着く競走で見る。SP_K=受けるときの難しさ、SP_LAG=受け手が遅れたときの割引、SP_RACE=競走の重み
const SP_L0 = 8, SP_L1 = 16, SP_K = 0.97, SP_LAG = 0.6, SP_RACE = 1.0;
// ワンタッチ（v25）: 受け手が触る瞬間に、止めて（コントロールして）から決めるか、止めずにそのまま蹴るか（パス・シュート・クリア。ヘディング・ボレーも同じ）を同じ式で比べる。
// 止める価値 = 止められる確率 × (止めたあとの最良の選択 − 止めている間に寄せられる分 OT_DL×圧力) + 失敗する確率 × 失敗の価値（失ったボールの価値 × OT_LAM。失敗のあとも味方が約半分は持つ）。
// 止めない価値 = 最良の選択（蹴りの誤差が otErr 倍。シュートの見込みも otSq で割り引く）+ OT_B。誤差が大きいぶん成功の見込みが下がるので、圧力が強いとき・空中のとき・シュートのときに選ばれる。
const OT_TB = 0.002; // ワンタッチのテンポの加点（× ap.otK。圧力がなくても、いいパスの出口があれば止めずにつなぐ。v36）
const OT_B = 0.002, OT_DL = 0.004, OT_LAM = 0.6, OT_SQ = 0.4;
const K_PRS = 0.5; // 行き先の圧力による価値の割引（圧力1.5で 1-1.5*K_PRS）。人でごった返すゴール前へ突っ込まない
const prsF = (pd) => { const f = 1 - K_PRS * (pd > 1.5 ? 1.5 : pd); return f > 0.25 ? f : 0.25; };

// 擬似カウンター（組み立てをつなぐ側にしたチームが、相手を誘い込んで裏へ出す）: 相手の最終ライン（攻める向きを+にした座標）が LURE_L0 より前（相手側のハーフウェー寄り）に上がっているほど、
// 誘い込めた度合いが 0〜1 に上がる（LURE_W m で最大。標準の相手は 7/18/31（10/50/90%）、高いライン・強いプレスの相手は 0/4/8）。指示の強さ lureK を掛けた値。lureK=0 なら 0（従来と同じ）。
// 効き: ライン裏（最終ラインの 8m 手前〜）へのパスは、行き先の価値が最大 (1+LURE_X) 倍・長いパスの減点が 0 になる。brain.js では前線が自陣深くからでも裏へ走り出す
const LURE_L0 = 14, LURE_W = 12, LURE_X = 1.5;

// 浮き球・クリアの蹴り出し: ボールは蹴ってから約 3m のあいだ（高さが頭の高さ 2m を超えるまで）、通り道の横 1m（足が届く 0.8m ＋ 寄せてくる分）に
// 相手が立っていると止められる。蹴る人のすぐそば（LB_NEAR m 以内）の相手も、足を出して止めることがある。止められずに済む確率 f を返す（見込み p に掛ける）。
// 実測 v16: 浮き球の約半数が、蹴った直後に寄せてきた相手に当たり、95%が相手のボールになった。高プレスの強さの大きな原因（全部入り 18勝6分0敗 → 10勝9分5敗）。
const LB_A = 3.4, LB_W = 1.0, LB_PL = 0.85, LB_NEAR = 1.7, LB_PN = 0.35, LB_C = 0.03;
const CLR_C = 0.019, CLR_CX = 38; // ゴールラインの外へ蹴り出す（コーナーにする）案の、価値の差・自分のゴールラインからの範囲（HL−38=14.5m 以内）
const CLR_B = -0.045, CLR_P = 0.030, CLR_K = 0.02, CLR_T = 0.018, CLR_S = 0.030, CLR_TS0 = 10, CLR_TS1 = 10; // クリアの価値（下の「クリア」を見る）
export function lobSafe(m, o0, x, y, tx, ty, aw) {
  const { px, py } = m, ex = tx - x, ey = ty - y, D = Math.sqrt(ex * ex + ey * ey);
  if (D < 1e-6) return 1;
  const ux = ex / D, uy = ey / D;
  let f = 1;
  for (let q = o0; q < o0 + 11; q++) {
    if (aw && aw[q] < 0.5) continue; // 見えていない相手は数えない
    const qx = px[q] - x, qy = py[q] - y, a = qx * ux + qy * uy, l = qx * uy - qy * ux;
    if (a > 0.3 && a < LB_A && l < LB_W && l > -LB_W) f *= 1 - LB_PL;
    else if (qx * qx + qy * qy < LB_NEAR * LB_NEAR) f *= 1 - LB_PN;
  }
  return f;
}
// 浮き球の着地点 (lx,ly) で、受け手 a が空中の競り合いに勝って先に触れる見込み（brain.js の aerialDuel と同じ式）。T=飛んでいる時間。
// 受け手も相手も、T 秒のあいだ着地点へ走ったあとの「ボールへの近さ」で点数がつく（近さの R_AIR m 以内の選手だけが加わる）。見えていない相手は数えない。
// 勝つ確率は、受け手の乱数 z について 5点の積分（標準正規分布）: P = E_z[ Π_j Φ((sa - sj)/σ + z) ]（Φ はロジスティックで近似）。
const GHZ = [0, 1.3556, -1.3556, 2.857, -2.857], GHW = [0.5333, 0.2221, 0.2221, 0.01126, 0.01126];
const lgs = (x) => 1 / (1 + exp(-1.702 * x));
const covered = (tt, vm, ac) => (tt <= 0 ? 0 : tt < vm / ac ? 0.5 * ac * tt * tt : (vm * vm) / (2 * ac) + vm * (tt - vm / ac)); // tt 秒で走れる距離
const SQ = new Float64Array(11);
export function aerialP(m, a, lx, ly, T, k, aw) {
  const { px, py, vmax, acc, ab, slot, rgk } = m, o0 = (1 - k) * 11, A = a * NAB;
  const ra = Math.sqrt((px[a] - lx) * (px[a] - lx) + (py[a] - ly) * (py[a] - ly)), dA = Math.max(0, ra - covered(T - 0.1, vmax[a], acc[a]));
  if (dA >= R_AIR) return 0.05; // 着地点に間に合わない
  const sa = airScore(ab[A + AB.HED], ab[A + AB.JMP], ab[A + AB.STR], dA) + tmA(m, a, lx);
  let n = 0;
  for (let q = o0; q < o0 + 11; q++) {
    if (aw && aw[q] < 0.5) continue;
    const B = q * NAB, gk = slot[q] === 0, dq = Math.sqrt((px[q] - lx) * (px[q] - lx) + (py[q] - ly) * (py[q] - ly)), rem = dq - covered(T - REACT_BASE, vmax[q], acc[q]);
    if (rem >= (gk ? rgk[q] : R_AIR * m.rdK[q] * (1 + m.mu[m.team[q]].reach))) continue; // 間に合わない
    const d = rem > 0 ? rem : 0;
    SQ[n++] = gk ? airScoreGK(ab[B + AB.JMP], ab[B + AB.GKH], d, rgk[q]) : airScore(ab[B + AB.HED], ab[B + AB.JMP], ab[B + AB.STR], d) + tmA(m, q, lx);
  }
  if (n === 0) return 1;
  let p = 0;
  for (let g = 0; g < 5; g++) { let pr = 1; for (let j = 0; j < n; j++) pr *= lgs((sa - SQ[j]) / SG_AIR + GHZ[g]); p += GHW[g] * pr; }
  return p;
}
// 浮き球が場内に落ちる確率: 蹴りの誤差（向きの誤差で横に sp m、速さの誤差で飛距離に sr m）で、狙い点のまわりにばらつく。タッチライン・ゴールラインの外へ出ると相手ボール（26m以上の浮き球が場外へ出る割合: バウンドの水平の残りが 0.9 のとき約3割、0.75（v19）で約2%）
const ROLL = 2; // 着地したあと弾んで転がる分（m）。ラインまでの余裕から引く
const landIn = (dx, dy, ux, uy, sp, sr) => {
  const sy = Math.sqrt(sp * sp * ux * ux + sr * sr * uy * uy) + 0.3, sx = Math.sqrt(sp * sp * uy * uy + sr * sr * ux * ux) + 0.3;
  return lgs((HW - Math.abs(dy) - ROLL * Math.abs(uy)) / sy) * lgs((HL - Math.abs(dx) - ROLL * Math.abs(ux)) / sx);
};
const lobC = []; // 浮き球の計画（着地までの時間・水平の初速）は距離だけで決まるので、0.5m刻みで覚えておく
const lobW = new Map(); // 風のある試合（E3-f）: 距離 0.5m 刻み・風（向きに沿う／左向き）0.25m/s 刻み
const lobMemo = (m, D, ux, uy) => {
  const i = Math.round(D * 2);
  if (!m.wd) return lobC[i] || (lobC[i] = lobPlan(i / 2));
  const wa = Math.round((m.wd[0] * ux + m.wd[1] * uy) * 4), wc = Math.round((-m.wd[0] * uy + m.wd[1] * ux) * 4), key = (i * 512 + wa + 256) * 512 + wc + 256;
  let r = lobW.get(key); if (r === undefined) { r = lobPlan(i / 2, wa / 4, wc / 4); lobW.set(key, r); }
  return r;
};
const CKT_X = 14, CKT_Y = 7; // コーナーの浮き球の狙い: ゴールラインから CKT_X m 以内・中央から CKT_Y m 以内
const CK_LOB_MIN = 16, SPS_B = 1; // セットプレー（v34）。コーナーの浮き球は落下点まで CK_LOB_MIN m 以上（近い味方への短い浮き球をやめる。v33 までは約4割が15m未満）。SPS_B=設定したやり方（短く・クロス・直接）の加点（価値は 0.1 前後なので、設定どおりになる）
// コーナーの蹴り先（v73。SHO「CKがいつもニアサイドまでしか届かなくて、チャンス感が全然ない」）。蹴る側を+にした横ずれ u で ニア u>CK_ZU ／ 中央 ／ ファー u<−CK_ZU に分け、蹴るたびにどこを狙うかを CK_PN・CK_PC（残りがファー）の割合で決めて、そのゾーンの味方への浮き球に CK_ZB を足す。
// CK_OUT: 浮き球は受け手の手前（ゴールから CK_OUT m 離れた側）へ蹴り、走り込んで合わせる（v72 は受け手の足元＝GK とゴール側の守備の前で取られやすい）。CK_ET: 浮き球の見込みに、クロスと同じ「止めずに合わせる」下限 CRX_T を使う（v72 までは見込みがほぼ 0 で、蹴り先は乱数で決まっていた）。
// 設定「短く」のコーナーは v72 のまま（下の変更はどれも掛けない）。
// CK_VIS: コーナーは止まった球で、ゴール前は決まった位置なので、見える範囲（10+2.5×VIS）で切らない（v72 までは、能力の低いチームは 15〜22m しか見えず、ゴール前の味方が候補に入らなかった）。CK_ZB・CK_OUT・CK_VIS・CK_ET=0 で蹴り先は v72
const CK_OUT = 3, CK_VIS = 60, CK_ZU = 2, CK_PN = 0.26, CK_PC = 0.32, CK_ZB = 0.5, CK_ET = 1;
const CRX_X = 38, CRX_Y = 13, CRX_BX = 22, CRX_BY = 17, CRX_D0 = 8, CRX_D1 = 40, CRX_H = 0.85, CRX_T = 0.75, CRX_B = 0.016; // CRX_B: クロスを上げること自体の価値（こぼれ球・コーナー。シュートの SHOT_B と同じ） // クロス（v26）: 蹴る位置（ゴールから 38m 以内・横 13m 以上外）・受け手の落下点（ゴールから 22m 以内・横 17m 以内）・距離の範囲・ヘディングの見込みの倍率
const LOB_K = 1.0, AIR_H = 1.9; // 浮き球の見込みの調整・接触の高さ 1.5m での空中の難しさ（brain.js の onTouch: 1.5×(1.5-0.9)+1）

export function lureOf(ap, line) { return ap.lureK > 0 ? ap.lureK * clamp((LURE_L0 - line) / LURE_W, 0, 1) : 0; }

// 攻め方（中央から ←→ サイドから）: 行き先の価値を、横位置で増減する倍率。敵陣のほうが強く効く。指示が 0 なら 1
export function latM(ap, dfx, dfy) {
  if (ap.latK === 0) return 1;
  const w = clamp((dfx - 5) / 25, 0, 1), a = (Math.abs(dfy) - 17) / 17;
  return 1 + ap.latK * w * (a < -1 ? -1 : a > 1 ? 1 : a);
}

// 点 (fx,fy)（攻める向きを+にした座標）から撃ったときの見込み（得点の確率の目安）。
// 位置の見込み(xG) × シュート能力の補正 shtF × コースに立つ相手（GK以外）× 圧力
function shotQ(m, k, dir, fx, fy, press, shtF, aw) { // aw: 認知（見えていない相手は、コースに立っていても気づかない）。省略は全員が見えている
  const { px, py } = m, o0 = (1 - k) * 11, dgx = HL - fx;
  let block = 1;
  for (let q = o0 + 1; q < o0 + 11; q++) {
    const qf = px[q] * dir, qy = py[q] * dir;
    if (qf > fx && qf < HL) {
      const ly = fy * (1 - (qf - fx) / dgx);
      if (Math.abs(qy - ly) < 2.2) block *= aw ? 1 - (1 - BLK) * aw[q] : BLK;
    }
  }
  return xgAt(dgx, fy) * block * shtF * (1 - PRS_S * press);
}

// ゴール前の「ボールを持つ価値」v（xt から作った値）に、上限（xtA ＋ そこで撃てる見込みの CONT 倍）をかける。ZN m より遠い所は v のまま
// sc: 価値にかかる倍率（奪った直後の縦に速く wv × 攻め方の左右 latM。標準は 1）。xtA の側にも掛ける（掛けないと上限で指示の効きが消える）
function zoneCap(m, k, dir, dfx, dfy, pd, v, shtF, aw, sc, fn = 0) { // fn: 仕上げ役（B90）の SHT の精度の加点（満点の値。行き先の近さ finNear を掛ける。shtF の 0.06/点と同じ）
  if (HL - dfx >= ZN) return v;
  if (fn) shtF += 0.06 * fn * finNear(dfx, dfy);
  const cap = xtA(dfx, dfy) * sc + CONT * shotQ(m, k, dir, dfx, dfy, pd, shtF, aw);
  return cap < v ? cap : v;
}
// B90: 仕上げ役の SHT の精度の加点（満点。GK は 0）・プレス耐性のファーストタッチの圧力の倍率（onTouch とパスの見込みが同じ値）
export const finOf = (m, i) => (m.trt[i] & TRAIT_BIT.finisher) && m.slot[i] !== 0 ? K_TR_FN : 0;
export const prK = (m, i, f) => (1 - m.mu[m.team[i]].touch) * ((m.trt[i] & TRAIT_BIT.press_resist) ? 1 - K_TR_PR : 1) * ((m.trt[i] & TRAIT_BIT.target_man) && f > 0 ? 1 - K_TR_TP : 1) * ((m.trt[i] & TRAIT_BIT.link_up) && f > -LU_F && f < LU_F ? 1 - K_TR_LP : 1); // f: 受ける位置（攻める向きの x）。B90 2回目: ポストプレーは敵陣、つなぎ役は中盤（|f|<LU_F）で圧力が下がる
export const tmA = (m, i, x) => (m.trt[i] & TRAIT_BIT.target_man) && m.slot[i] !== 0 && x * dirOf(m.N, m.team[i]) > 0 ? K_TR_TM : 0; // ポストプレー: 敵陣（x＝ボール・着地点）での空中の競り合いの加点（brain.js aerialDuel と同じ）
// 運ぶ（ドリブル）の候補: ゴールへ向かう向きを前として、前・斜め前・横・斜め後ろの7方向 × 近く(4.5m)と遠く(9m)
const CD = [[1, 0], [0.7071, 0.7071], [0.7071, -0.7071], [0, 1], [0, -1], [-0.7071, 0.7071], [-0.7071, -0.7071]];
const CL = [4.5, 9];
const RELIEF = 0.016; // 相手の圧力が減る場所へ運ぶ価値（圧力1あたり）
const MOM = 0.005; // 今の走る向きを続ける価値（急に向きを変える・止まるのは時間を失う）
const CARRY_COST = 0.002, CARRY_M = 0.0; // 運ぶ手間（ボールが足元から離れる。距離にも比例）
const HOLD_W = 0.006; // 持ち続けて hold0（指示 テンポ。標準 1.5）秒を過ぎると、1秒ごとに HOLD_W ずつ運ぶ価値が下がる（味方を探してパスする）

// v72 自陣の運ぶタッチは短く（SHO 2026-12-31「弱いパスが味方とズレて奪われる」）。v71 までは、タッチミスのボールが 速さ+2.5〜3.5m/s・向き±29°（標準偏差）で離れて数m先まで転がり、
// 自陣で1試合 約110回起きて約半分を奪われていた（パスの失敗より多い）。自陣（攻める向き fx が OH_X0 以下で全部、OH_X1 以上で従来）では OH_V0＋0〜OH_V1 m/s・OH_ANG。起こる頻度は変えない。
// OH_V0=2.5・OH_V1=1・OH_ANG=0.5 で v71 と同じ。
const OH_V0 = 0.5, OH_V1 = 0.6, OH_ANG = 0.18, OH_X0 = -10, OH_X1 = 5;
export function heavyTouch(fx, sp, r) { // r: 0〜1 の乱数。[ボールの速さ, 向きの散らばり(rad)]
  const w = clamp((OH_X1 - fx) / (OH_X1 - OH_X0), 0, 1);
  return [sp + 2.5 - w * (2.5 - OH_V0) + (1 - w * (1 - OH_V1)) * r, 0.5 - w * (0.5 - OH_ANG)];
}
// ドリブルのタッチミス（ボールが足元から離れて奪い合いになる）の起こりやすさ（1秒あたり）。
// 速く走るほど・圧力が強いほど・ドリブルが下手なほど起こる。brain.js の carryBall が実際に起こし、判断（運ぶ価値）も同じ式で見積もる。
export function touchHazard(sp, press, dri, bal) {
  const r = sp * 0.125;
  return (0.02 + 0.10 * r * r) * (1 + 0.8 * (press > 1 ? 1 : press)) * (1.3 - 0.025 * dri - 0.005 * bal - K_TH_B * (bal - 10));
}

// 奪った直後の窓（指示 onWin。奪ってから winW tick の間）なら、その指示の値（-1〜+1）を返す。窓の外・指示なしは 0（標準）。
// 縦に速く(+)は、リスクを取って前へ進める価値を上げ、キープ(-)は、失う危険を重く見て落ち着く。
export function winMode(m, k) {
  const c = m.tac[k];
  return c.winW > 0 && m.N[I.PHASE] === PHASE.LIVE && m.N[I.POSS] === k && m.t - m.N[I.CHGT] < c.winW ? c.t.onWin : 0;
}

// 点 (x,y) の周りの、相手チームの圧力（6m以内の相手の近さの合計。最大1.5）
// aw（認知。選手ごとの見えている度合い）があれば、見えている相手だけが圧力に入る。省略は全員が見えている
export function pressureAt(m, x, y, k, aw) {
  const { px, py } = m, j0 = (1 - k) * 11;
  let p = 0;
  for (let j = j0; j < j0 + 11; j++) {
    const dx = px[j] - x, dy = py[j] - y, d2 = dx * dx + dy * dy;
    if (d2 < 36) p += (aw ? aw[j] : 1) * (1 - Math.sqrt(d2) / 6);
  }
  return p > 1.5 ? 1.5 : p;
}

// チームkから見た相手の最終ライン（相手の後ろから2人目の位置。攻める向きを+にした座標）
export function offsideLine(m, k) {
  const dir = dirOf(m.N, k), o0 = (1 - k) * 11;
  let l1 = -1e9, l2 = -1e9;
  for (let j = o0; j < o0 + 11; j++) {
    const f = m.px[j] * dir;
    if (f > l1) { l2 = l1; l1 = f; } else if (f > l2) l2 = f;
  }
  return l2;
}

// オフサイド（v28）: 味方 i（チーム k）がパスを蹴った瞬間に、相手ゴール側で、ボールと相手の後ろから2人目の両方より前にいる味方を記録する。
// 最初にボールに触れたのがその選手なら反則（touchlog.js の markTouch が OFFP に立てる）。位置は蹴った瞬間のもの（再開の場所）。
export const OFF_TOL = 0.15; // 少し前にいるだけ（0.15m）までは数えない（同じ位置＝オンサイド）
export function setOffsideMask(m, i, k) {
  const { N, px, py } = m, dir = dirOf(N, k), line = offsideLine(m, k), kf = px[i] * dir, lim = Math.max(line, kf, 0) + OFF_TOL, k0 = k * 11;
  let mask = 0;
  for (let j = k0; j < k0 + 11; j++) {
    if (j === i || px[j] * dir <= lim) continue;
    mask |= 1 << j; N[I.OFFX + j] = Math.round(px[j] * 100); N[I.OFFY + j] = Math.round(py[j] * 100);
  }
  N[I.OFFM] = mask;
}

// ボールが (x0,y0)→(x1,y1) を初速 v0 で転がる間に、相手に触られずに済む確率。
// 相手は①今の位置（すぐ近くを通るなら動かなくても触れる）と、②反応するまで走り続けた先の位置から、走って間に合うかで見積もる。
// v71 自陣のパスの慎重さ（SHO 2026-12-30）。
// RISK_*: 自陣深く（ゴールラインから RISK_X0 m 以内で効き始め、RISK_W m 手前で最大）では、味方へのパスは失う見込み（1−p）に減点、クリアにも小さい減点。
// パスの減点は判断力（DEC）が高いほど強い。RISK_K=0・RISK_C=0 で v70 と同じ。
const RISK_K = 0.06, RISK_A = 0.8, RISK_MIN = 0.5, RISK_C = 0.015, RISK_X0 = 40, RISK_W = 15;
const riskW = (fx) => clamp((RISK_X0 - HL - fx) / RISK_W, 0, 1);
// v72 自陣深くは安全第一（SHO 2027-01-01）。効く範囲は riskW と同じ。強さは ap.deepK（指示 組み立て・リスク。標準 1）倍。ON=0 で外れる（前の段階の v72 になる）。
// ①パスの失う見込みに、実測で失敗が多いのに見込み p に出ていなかった分を足す: 受け手が走って受ける距離 MV・受け手のそばの相手 NR・長さ LN・タッチライン際 SD。全体を K 倍。
//   中央へのパスは失うと危ないので最大 1+CT 倍。裏へのパスを減点しない決まり（v71）は、相手の最終ラインが高いほど（lureOf と同じ度合い × EL）か、擬似カウンターの指示があるときだけにする（標準の相手への自陣からの裏へのパスは失敗が多かった。EL=0 だと高プレス 対 標準が 66%）。
// ②クリアは、いちばん減点の小さいパスの減点（標準の強さで）の CN 倍だけ下げる（安全な味方がいればつなぎ、いなければ逃がす）。蹴る先は横位置の CY 倍（外寄り。中央へ返さない）。
// ③地面のパスは丁寧に蹴る（散らばり ×(1−PE)。見込みと実行が同じ値）。
// 試して外した案: 運ぶ選択への同じ減点（パスの本数とクリアだけが増えた）・圧力や時間でクリアに加点（1チーム 40〜60本）・安全に前へ出すパスの加点（失敗が増えた）。
export const DEEP = { ON: 1, K: 1.5, MV: 0.06, NR: 0.06, LN: 0.04, SD: 0.04, CT: 0.5, EL: 1, CN: 0.2, CY: 1.1, PE: 0.2 };
const deepDec = (dec) => Math.max(RISK_MIN, 1 + RISK_A * (dec - 10)); // 判断力が高いほど、失うおそれを重く見る
const deepPe = (fx) => (DEEP.ON ? 1 - DEEP.PE * riskW(fx) : 1); // 自陣深くの地面のパスは丁寧に蹴る（散らばりの倍率。見込みと実行が同じ値）
const deepMid = (fy) => 1 + DEEP.CT * clamp((22 - Math.abs(fy)) / 12, 0, 1);

export function laneSafe(m, k, x0, y0, x1, y1, v0, aw) { // aw: 認知（見えていない相手は、パスコースの危険に入らない）。省略は全員が見えている
  const { px, py, vx, vy, vmax, acc, ab } = m;
  const ex = x1 - x0, ey = y1 - y0, D2 = ex * ex + ey * ey, D = Math.sqrt(D2), o0 = (1 - k) * 11;
  let p = 1;
  for (let j = o0; j < o0 + 11; j++) {
    let r = 0;
    // ① 今いる場所を通る（出だしの0.2秒以内に、すぐそばを通る）
    for (let u = 0; u < 2 && r < 1; u++) { // 今の位置と、0.15秒走った先の位置
      const qx = px[j] + vx[j] * 0.15 * u, qy = py[j] + vy[j] * 0.15 * u;
      const raw = D2 > 1e-6 ? ((qx - x0) * ex + (qy - y0) * ey) / D2 : 0;
      const s = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const cx = x0 + ex * s - qx, cy = y0 + ey * s - qy;
      if (cx * cx + cy * cy <= (R_CTRL + 0.25) * (R_CTRL + 0.25) && D * s < 3) r = 1;
    }
    if (r < 1) { // ② 反応するまで走り続けた先から、間に合うか
      const rc = REACT_BASE - 0.1 + 0.02 * (20 - ab[j * NAB + AB.ANT]);
      const qx = px[j] + vx[j] * rc * 0.8, qy = py[j] + vy[j] * rc * 0.8;
      const raw = D2 > 1e-6 ? ((qx - x0) * ex + (qy - y0) * ey) / D2 : 0;
      const s = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const cx = x0 + ex * s - qx, cy = y0 + ey * s - qy, dq = Math.sqrt(cx * cx + cy * cy);
      if (dq <= R_CTRL + 0.3 && raw > 0.02) r = 1; // 進路上に立っている
      else {
        const v = v0 - m.kr * D * s;
        const tb = v > 0.5 ? log(v0 / v) / m.kr : 9; // ボールがそこへ着く時間
        const tq = rc + timeToCover(dq - R_CTRL, vmax[j], acc[j]); // 相手が着く時間（反応の遅れつき）
        const q = 0.5 + (tb - tq) / 0.5;
        r = q < 0 ? 0 : q > 1 ? 1 : q;
      }
    }
    p *= 1 - 0.9 * r * (aw ? aw[j] : 1);
  }
  return p;
}

// ボールを受けてから次の判断までの tick（判断力が高いほど早く、圧力が強いほど急ぐ）
export function reactTicks(m, p, press) {
  const q = clamp(1 - 0.55 * press, 0.3, 1);
  return Math.round(clamp((8 + (18 + 0.8 * (20 - m.ab[p * NAB + AB.DEC])) * q * q) * m.tac[m.team[p]].reactK , 6, 50)); // reactK: 指示 テンポ（標準 1）
}

// 自陣深くの持ち出し（v67 SHO）: 相手がPA内の持ち手に寄せない（v66）と、自ゴール前でボールを動かすだけで時間が過ぎることがある。
// 自陣深く（ゴールラインから X0 m 以内で最大・X1 m で 0）で、寄せられていなくて（圧力 PR 未満）、チームの保持が T0 秒より長いほど（T1 秒かけて最大）、
// 前へ進めて、向かう先に相手がいないパス・運びだけに加点する（全体の前進の価値は変えない）。K=0 で v66 と同じ。
export const OWNB = { K: 0.01, X0: 20, X1: 35, T0: 6, T1: 10, PR: 0.35 };
export function ownBoxW(m, fx, press) {
  const st = m.N[I.POSST];
  if (OWNB.K <= 0 || st < 0) return 0;
  return clamp(((m.t - st) * 0.05 - OWNB.T0) / OWNB.T1, 0, 1) * clamp((OWNB.X1 - (fx + HL)) / (OWNB.X1 - OWNB.X0), 0, 1) * clamp(1 - press / OWNB.PR, 0, 1);
}
// (x,y) から (tx,ty) の少し先までの通り道に相手がいない度合い（3m 以内で 0・8m 離れて 1）
function openAhead(m, k, x, y, tx, ty, aw) {
  const ex0 = tx - x, ey0 = ty - y, L = Math.sqrt(ex0 * ex0 + ey0 * ey0);
  if (L < 1e-6) return 0;
  const ex = ex0 * (L + 6) / L, ey = ey0 * (L + 6) / L, D2 = ex * ex + ey * ey;
  let dm = 1e9;
  for (let q = (1 - k) * 11; q < (1 - k) * 11 + 11; q++) {
    if (aw && aw[q] < 0.5) continue;
    let s = ((m.px[q] - x) * ex + (m.py[q] - y) * ey) / D2;
    s = s < 0 ? 0 : s > 1 ? 1 : s;
    if (s <= 0) continue; // 後ろの相手は数えない
    const cx = x + ex * s - m.px[q], cy = y + ey * s - m.py[q], d2 = cx * cx + cy * cy;
    if (d2 < dm) dm = d2;
  }
  return clamp((Math.sqrt(dm) - 3) / 5, 0, 1);
}

// 保持者 i が運ぶ先の候補を全部採点して、cb(価値, 目標x, 目標y, 走る強さ, 距離) に渡す。
// 価値 = 運んだ先のxt + 相手の圧力が減る分 + 今の勢いを続ける分 − 途中で奪われる危険。hold=true のときは「その場でボールを守る」も候補に入れる。
export function carryOptions(m, i, press, hold, cb, aw, fresh) { // aw: 認知（見えている度合い。省略は全員が見えている）
  const { px, py, vx, vy, team, ab, N } = m;
  const k = team[i], dir = dirOf(N, k), A = i * NAB, o0 = (1 - k) * 11;
  const x = px[i], y = py[i], fx = x * dir, fy = y * dir, dri = ab[A + AB.DRI], shtF = 0.4 + 0.06 * ab[A + AB.SHT], fnI = finOf(m, i);
  const ap = m.tac[k], wa = winMode(m, k), wv = 1 + WIN_K * wa; // 奪った直後: 前へ進める価値の倍率（wv）。失う危険の重みは LOSS_W × (1 - WIN_K×wa) × lossK（指示 リスク）
  const vh = zoneCap(m, k, dir, fx, fy, press, xt(fx, fy) * prsF(press) * wv * latM(ap, fx, fy), shtF, aw, wv * latM(ap, fx, fy), fnI); // いまの位置の価値（運ぶ先の価値の割引の基準）
  const sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), lossV = LOSS_W * (1 - WIN_K * wa) * ap.lossK * xt(-fx, fy) + KEEP, pr = press > 1 ? 1 : press;
  const held = fresh ? 0 : (m.t - N[I.GOT]) * 0.05, tired = held > ap.hold0 ? HOLD_W * (held - ap.hold0) : 0; // 持ち続けた時間によるぶん
  const obw = ownBoxW(m, fx, press);
  for (let li = hold ? -1 : 0; li < 2; li++) {
    for (let u = 0; u < (li < 0 ? 1 : 7); u++) {
      const L = li < 0 ? 0 : CL[li], ux = li < 0 ? 0 : CD[u][0], uy = li < 0 ? 0 : CD[u][1];
      const dfx = clamp(fx + ux * L, -HL + 2, HL - 3), dfy = clamp(fy + uy * L, -HW + 1.5, HW - 1.5);
      const dx = dfx * dir, dy = dfy * dir, ex = dx - x, ey = dy - y, D2 = ex * ex + ey * ey;
      if (li >= 0 && D2 < 6.25) continue; // 2.5m も進めない（タッチライン際など）
      let keep = 1;
      for (let q = o0; q < o0 + 11; q++) { // 進路の近くにいる相手（動きを0.3秒先まで見込む）
        const qx = px[q] + vx[q] * 0.3, qy = py[q] + vy[q] * 0.3;
        let s = D2 > 1e-6 ? ((qx - x) * ex + (qy - y) * ey) / D2 : 0;
        s = s < 0 ? 0 : s > 1 ? 1 : s;
        const cx = x + ex * s - qx, cy = y + ey * s - qy, d = Math.sqrt(cx * cx + cy * cy);
        if (d < 4.5) keep *= 1 - (aw ? aw[q] : 1) * clamp(0.55 * (1 - d / 4.5) + 0.03 * (ab[q * NAB + AB.TCK] - dri) + (K_BC_AI > 0 ? K_BC_AI * bodyScore(ab[q * NAB + AB.STR], ab[q * NAB + AB.BAL], ab[q * NAB + AB.AGG], ab[A + AB.STR], ab[A + AB.BAL], 0) : 0), 0, 0.75);
      }
      const pd = pressureAt(m, dx, dy, k, aw), dist = Math.sqrt(D2);
      keep *= 1 - 0.08 * (pd > 1 ? 1 : pd);
      const pace = clamp(0.4 + 0.012 * dri + 0.22 * (ux > 0 ? ux : 0) * (1 - 0.4 * pr), 0.4, 0.9);
      if (dist > 0.1) { // 走る間のタッチミスで、半分ほどは奪われる
        const vc = runCap(m.vmax[i], m.vmax0[i], m.lvB, pace);
        keep *= 1 - 0.5 * touchHazard(vc, (press + pd) * 0.5, dri, ab[A + AB.BAL]) * dist / vc;
      }
      // 今の勢いを続ける価値。認知ありのときは体の向きで見る（止まっていても、向いている方へ運ぶほうが楽。背を向けていると、前へ運ぶには向きを変える手間がかかる）
      const mom = m.pOn ? MOM * (0.4 + 0.6 * (sp > 5 ? 1 : sp / 5)) * (dist > 0.1 ? (m.fcx[i] * ex + m.fcy[i] * ey) / dist : -1)
        : sp > 1.5 ? MOM * (sp > 5 ? 1 : sp / 5) * (dist > 0.1 ? (vx[i] * ex + vy[i] * ey) / (sp * dist) : -1) : 0;
      const V = K_DRIB * (keep * (gainCap(zoneCap(m, k, dir, dfx, dfy, pd, xt(dfx, dfy) * prsF(pd) * wv * latM(ap, dfx, dfy), shtF, aw, wv * latM(ap, dfx, dfy), fnI), vh, HL - fx, GAIN_KC) + KEEP + RELIEF * (press - pd)) - (1 - keep) * lossV) + mom - (li < 0 ? 0 : CARRY_COST + CARRY_M * dist + tired);
      const ob = obw > 0 && li >= 0 && dfx > fx ? OWNB.K * obw * clamp((dfx - fx) / 10, 0, 1) * openAhead(m, k, x, y, dx, dy, aw) * keep : 0; // v67: 自陣深くの持ち出し
      cb(V + ob, dx, dy, pace, dist, li < 0 ? 7 : u, keep);
    }
  }
}

// ボールを受けた直後: 止まらずに運び出す（相手から離れる・空いた方・今の勢いの向き）。その場で守るほうが良ければ止まる。
export function startCarry(m, p, press) {
  const { px, py, vx, vy, tx, ty, pc, ab, seed, t } = m, A = p * NAB;
  const aw = m.pOn ? seeAll(m, p) : null; // 認知: 見えている相手だけで、運ぶ先を選ぶ
  const sig = 0.04 + 0.008 * (20 - (ab[A + AB.DEC] + ab[A + AB.VIS]) / 2);
  let bw = -1e9, n = 0;
  tx[p] = px[p] + vx[p] * 0.3; ty[p] = py[p] + vy[p] * 0.3; pc[p] = 0.5;
  carryOptions(m, p, press, true, (V, dx, dy, pace, dist) => {
    const w = V * (1 + sig * normal4(seed, t, p, 300 + n)) + 0.002 * normal4(seed, t, p, 340 + n);
    n++;
    if (w > bw && dist >= 0.1) { bw = w; tx[p] = dx; ty[p] = dy; pc[p] = pace; }
    else if (w > bw) { bw = w; tx[p] = px[p] + vx[p] * 0.3; ty[p] = py[p] + vy[p] * 0.3; pc[p] = 0.5; }
  }, aw);
}

// 蹴る。向きと強さに誤差が乗る。dx,dy=狙い点、v0=水平方向の初速、vz=上向きの初速
const KV = new Float64Array(3); // kickVel の結果（作業用。使う直前に毎回書くので状態ではない）
function kickVel(m, i, dx, dy, v0, vz, sigAng, sigSpd, tg, wpsi = 0) { // 蹴った直後のボールの速度（誤差込み）。kick と GK の蹴り出し前の確認が同じ式を使う
  const { F, t, seed } = m, bx = F[F_B], by = F[F_B + 1];
  const cs = clamp(1 - K_CS * (m.ab[i * NAB + AB.CON] - 10) * (1 + 2 * (1 - F[F_STA + i])), 0.5, 1.5); // 集中力: 疲れるほど、集中力の差が蹴りの誤差に出る
  const a = atan2(dy - by, dx - bx) + normal4(seed, t, i, tg) * sigAng * cs + wpsi;
  const v = v0 * (1 + normal4(seed, t, i, tg + 1) * sigSpd);
  KV[0] = cos(a) * v; KV[1] = sin(a) * v; KV[2] = vz;
  return KV;
}

// パス・クリアの蹴り方（初速・角度と速さの誤差）。lob=浮き球、q=蹴りの能力、pe=圧力による乱れ
function passKick(m, x, y, tx, ty, lob, q, pe) {
  const D = Math.sqrt((tx - x) * (tx - x) + (ty - y) * (ty - y));
  if (!lob) return [groundPass(D, rollRoom(tx, ty, (tx - x) / D, (ty - y) / D), m.kr).v0, 0, Math.max(0.02, 0.1 - 0.0045 * q) * pe * K_PE * m.lvE, 0.05];
  const l = m.wd ? lobPlan(D, m.wd[0] * (tx - x) / D + m.wd[1] * (ty - y) / D, -m.wd[0] * (ty - y) / D + m.wd[1] * (tx - x) / D) : lobPlan(D);
  return [l.vh, l.vz, Math.max(0.03, 0.12 - 0.005 * q) * pe, 0.06, l.psi]; // [4]=横風で流される分の狙いの回転（rad。風なしは 0）
}

// GK の蹴りが目の前の相手に当たるか（v52）。実際に蹴る速度で、実行と同じ ball.js の物理を GKC_D m 先まで進め、
// brain.js の looseTouch と同じ届く範囲（足 R_CTRL×守備の読み＋K_LUNGE、両チームがそばの高いボールは R_AIR、高さ GK 2.5m・外野手 2.0m）に相手が入るかを見る。
// 相手は今の速さで動き、さらに GKC_M＋加速で変えられる分（0.5×加速×時間²。上限 GKC_MA）だけ寄れるとする。
// 目の前の相手は、扇の外でも気配で分かるので、認知（aw）では外さない。
const GKC_D = 7.5, GKC_M = 0.15, GKC_MA = 1.0, GKC_T = 24;
const GKB = new Float64Array(6); // 作業用
function gkBlocked(m, i, tx, ty, lob, q, pe) {
  const { F, N, px, py, vx, vy, acc, team, slot, rdK } = m, k = team[i], o0 = (1 - k) * 11, j0 = k * 11;
  const bx = F[F_B], by = F[F_B + 1], kk = passKick(m, px[i], py[i], tx, ty, lob, q, pe), v = kickVel(m, i, tx, ty, kk[0], kk[1], kk[2], kk[3], 30, kk[4] || 0);
  GKB[0] = bx; GKB[1] = by; GKB[2] = F[F_B + 2]; GKB[3] = v[0]; GKB[4] = v[1]; GKB[5] = v[2];
  for (let n = 1; n <= GKC_T; n++) {
    const ax = GKB[0], ay = GKB[1];
    stepBall(GKB, 0, DT, false, false, null, m.kr, m.wd);
    const cx = GKB[0], cy = GKB[1], z = GKB[2], ex = cx - ax, ey = cy - ay, ee = ex * ex + ey * ey, tt = n * DT;
    for (let o = o0; o < o0 + 11; o++) {
      const gk = slot[o] === 0;
      if (N[I.CARD + o] === 2 || z > (gk ? 2.5 : 2.0)) continue;
      const qx = px[o] + vx[o] * tt, qy = py[o] + vy[o] * tt;
      let s = ee > 1e-9 ? ((qx - ax) * ex + (qy - ay) * ey) / ee : 1;
      s = s < 0 ? 0 : s > 1 ? 1 : s;
      const dx = ax + ex * s - qx, dy = ay + ey * s - qy, d2 = dx * dx + dy * dy;
      const rk = rdK[o] > 1 ? rdK[o] : 1; // 目標のないクリアには守備の読みが掛からないので、1 を下回らせない
      let rr = gk ? m.rgk[o] : R_CTRL * rk * (1 + m.mu[team[o]].reach) + K_LUNGE;
      if (!gk && z > Z_AIR) for (let j = j0; j < j0 + 11; j++) { if (j !== i && (px[j] - cx) * (px[j] - cx) + (py[j] - cy) * (py[j] - cy) < R_AIR * R_AIR * 4) { if (R_AIR * rk > rr) rr = R_AIR * rk; break; } }
      const mg = 0.5 * acc[o] * tt * tt;
      rr += GKC_M + (mg < GKC_MA ? mg : GKC_MA);
      if (d2 < rr * rr) return true;
    }
    if ((cx - bx) * (cx - bx) + (cy - by) * (cy - by) > GKC_D * GKC_D) break;
  }
  return false;
}

// GK に通せる蹴り先がないとき（v52）: 前から順に向きを変えて、通り道の空いた大きな蹴り出しを探す。見つかれば [x, y]
const GKE_A = [0, 0.44, -0.44, 0.87, -0.87, 1.31, -1.31, 1.75, -1.75, 2.27, -2.27], GKE_L = [35, 22];
function gkEscape(m, i, q, pe) {
  const { px, py } = m, dir = dirOf(m.N, m.team[i]), x = px[i], y = py[i], side = y >= 0 ? 1 : -1;
  for (const L of GKE_L) for (const a0 of GKE_A) {
    const a = a0 * side, tx = clamp(x + dir * cos(a) * L, -HL + 3, HL - 3), ty = clamp(y + sin(a) * L, -HW - 3, HW + 3);
    if ((tx - x) * (tx - x) + (ty - y) * (ty - y) < 144) continue;
    if (!gkBlocked(m, i, tx, ty, true, q, pe)) return [tx, ty];
  }
  return null;
}

// 蹴れる所がない GK は持ち直す: いちばん近い相手から離れる向きへ体を入れ替えて（ボールは進む向きの先に置かれる）、少し後で考え直す。エリア内では外へ出ない
const GKH_T = 5, GKH_PC = 0.3;
function gkHoldBall(m, i) {
  const { px, py, team } = m, dir = dirOf(m.N, team[i]), o0 = (1 - team[i]) * 11, x = px[i], y = py[i];
  let ox = x + dir, oy = y, bd = 1e18;
  for (let o = o0; o < o0 + 11; o++) { const d = (px[o] - x) * (px[o] - x) + (py[o] - y) * (py[o] - y); if (m.N[I.CARD + o] !== 2 && d < bd) { bd = d; ox = px[o]; oy = py[o]; } }
  const d = Math.sqrt(bd) + 1e-6;
  let tx = x + (x - ox) / d * 4, ty = y + (y - oy) / d * 4;
  const fx = x * dir, inBox = fx < -HL + PA_D && Math.abs(y) < PA_HW;
  tx = clamp(tx * dir, -HL + 1.5, inBox ? -HL + PA_D - 1 : HL - 1.5) * dir;
  ty = clamp(ty, inBox ? -PA_HW + 1 : -HW + 1.5, inBox ? PA_HW - 1 : HW - 1.5);
  if ((tx - x) * (tx - x) + (ty - y) * (ty - y) < 1) { tx = x - (oy - y) / d * 4; ty = clamp(y + (ox - x) / d * 4, -HW + 1.5, HW - 1.5); tx = clamp(tx * dir, -HL + 1.5, HL - 1.5) * dir; } // 隅に追い込まれたら横へ
  m.tx[i] = tx; m.ty[i] = ty; m.pc[i] = GKH_PC; m.tmr[i] = GKH_T;
}

// cvq > 0 のとき、特性「カーブ」を持つ選手が（利き足があれば）回転をかけて蹴る（E3-b。cvq = そのキックの能力。直接FK・CK・クロスだけが渡す）。
// 回転の向きは「ゴールの中心へ向かって曲がる」（中央付近は利き足の自然な向き）。利き足と同じ向きなら全量・逆の向きは逆足で、weak に応じて量が減り誤差が増える。
// 終点が目標に着くよう、狙いを curveAim（実行と同じ stepBall）で回す。回転の量の誤差は蹴りの誤差とは別に足す。
function kick(m, i, dx, dy, v0, vz, sigAng, sigSpd, tg, cvq = 0, wpsi = 0) {
  const { F, N } = m, bx = F[F_B], by = F[F_B + 1];
  let ws = 0, sm = 1;
  const cp = cvq > 0 ? curvePlan(m, i, bx, by, dx, dy, cvq, v0, vz, false) : null;
  if (cp) { // 狙いを回して終点を目標に合わせ、散らばりを小さく（利き足）／回転の量の誤差は蹴りの誤差とは別に足す
    const ex = dx - bx, ey = dy - by, c = cos(cp.psi), s = sin(cp.psi);
    dx = bx + c * ex - s * ey; dy = by + s * ex + c * ey;
    ws = cp.W * (1 + normal4(m.seed, m.t, i, tg + 2) * (CV_NOISE + (cp.nat ? 0 : 0.25 * (1 - m.weakF[i])))); sm = cp.sig;
  }
  const v = kickVel(m, i, dx, dy, v0, vz, sigAng * sm, sigSpd * sm, tg, cp ? 0 : wpsi); // カーブの補正角は風の流れも含めて測る（curveAim）ので、風の補正は重ねない
  F[F_B + 3] = v[0]; F[F_B + 4] = v[1]; F[F_B + 5] = v[2];
  F[F_B + 6] = bx; F[F_B + 7] = by;
  N[I.OWN] = -1; markTouch(m, i, m.t); F[F_B + 8] = ws; F[F_B + 9] = 0; N[I.KICKT] = m.t; m.cd[i] = 10; m.act[i] = ACT.HOME; m.tmr[i] = 0;
}

// ボールを持っている選手 i が次の行動を決めて実行する
const XG_PEN = 0.76; // ペナルティキックの xG（記録用。実測 0.765）
// 試合の記録のシュートごとの xG（v40）。AI の見込み（shotQ。位置・圧力・コースの相手・シュート能力）を、このエンジンで実際に点になった割合に合わせた値（標準どうし 300試合・13,000本から等張回帰。tools/xgcal.js で作り直せる）。
// 見込み（raw）はそのまま記録の最後（e[8]）にも残す。近い距離は GK が止めるので、見込みが高くても実際の得点率は約0.14 で頭打ち。エンジンを変えたら tools/xgcal.js で測り直す。
const XG_CAL = [[0,0],[0.006,0.01],[0.011,0.036],[0.023,0.036],[0.043,0.041],[0.062,0.096],[0.078,0.119],[0.083,0.163],[0.088,0.223],[0.095,0.237],[0.102,0.239],[0.108,0.261],[0.12,0.303],[0.134,0.32],[0.199,0.327],[1,0.327]]; // v73: 作り直し（300試合・種 1〜。コーナーの蹴り先のあと）。v72: 作り直し（300試合・種 1〜。自陣深くの安全第一のあと）。v66: 作り直し（300試合・種 1〜。tools/xgcal.js と同じ条件）。v65: 段B のあとで作り直し（300試合・種 1〜。tools/xgcal.js）。v64: 段3 のあとで作り直し（150試合）。v49: 300試合の等張回帰
function xgCal(r) {
  for (let q = 1; q < XG_CAL.length; q++) if (r <= XG_CAL[q][0]) { const a = XG_CAL[q - 1], b = XG_CAL[q]; return a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0]); }
  return XG_CAL[XG_CAL.length - 1][1];
}
// B29: 選択の入口（決定的場面で、主人公のシュート・パス・ドリブルを選ぶ）。種類の番号 0=シュート 1=パス 2=ドリブル（運ぶ）
export const CHOICES = ['shot', 'pass', 'dribble'];
function catBuf(n) { return { w: new Float64Array(n).fill(-1e9), bt: new Int8Array(n), j: new Int16Array(n), dx: new Float64Array(n), dy: new Float64Array(n), pc: new Float64Array(n), dist: new Float64Array(n), cr: new Uint8Array(n), sp: new Uint8Array(n), p: new Float64Array(n) }; }
export function choiceBuf() { // 種類別の最良を覚える作業用（状態ではない）。ps=パス（受け手の持ち場 0〜10 × 種類 3）・dr=運ぶ（向き 0〜6 と「その場」7）・sh=シュートの前提（E4-a）
  return { w: new Float64Array(3), bt: new Int8Array(3), j: new Int16Array(3), dx: new Float64Array(3), dy: new Float64Array(3), pc: new Float64Array(3), dist: new Float64Array(3), cr: new Uint8Array(3), sp: new Uint8Array(3), p: new Float64Array(3), ebt: 0, ebj: -1, ps: catBuf(33), dr: catBuf(8), sh: new Float64Array(8) };
}
function catSet(b, c, w, type, j, dx, dy, pace, dist, cr, sp, p) { if (w > b.w[c]) { b.w[c] = w; b.bt[c] = type; b.j[c] = j; b.dx[c] = dx; b.dy[c] = dy; b.pc[c] = pace === undefined ? 0.5 : pace; b.dist[c] = dist === undefined ? 0 : dist; b.cr[c] = cr; b.sp[c] = sp; b.p[c] = p; } }
export function choiceFindPass(b, ce) { // パスの指定（aim=受け手の持ち場 0〜10・kind）に合う候補の表の番号（無ければ -1）。受け手だけ・種類だけの指定なら、合うものの最良
  const kd = ce.kind === undefined ? -1 : PASS_KINDS.indexOf(ce.kind);
  let best = -1;
  for (let n = 0; n < 33; n++) {
    if (b.w[n] <= -1e9) continue;
    if (ce.aim !== undefined && (n / 3 | 0) !== ce.aim) continue;
    if (kd >= 0 && n % 3 !== kd) continue;
    if (best < 0 || b.w[n] > b.w[best]) best = n;
  }
  return best;
}
function choiceEnt(m, i) { // この tick・この選手の選択の記録（無ければ null）
  const c = m.cchg;
  for (let u = 0; u < c.length; u++) if (c[u].t === m.t && c[u].k * 11 + c[u].slot === i) return c[u];
  return null;
}
// E4-a: 狙い付きの選択。パスの種類 0=足元 1=スペース（スルー）2=浮き球（クロス含む）。シュートの狙いは 0〜5 = 行×3+列（行 0=下 1=上・列 0=左 1=中 2=右。撃つ選手がゴールに向かって見た左右）。種類 normal=標準 power=強く（速い・散らばる）place=丁寧に（遅い・散らばらない）
export const PASS_KINDS = ['foot', 'space', 'lob'], SHOT_KINDS = ['normal', 'power', 'place'];
const SH_KM = [1, 1.12, 0.88], SH_KS = [1, 1.25, 0.8], SH_CX = 2.44, SH_Z = [0.6, 1.83]; // 種類ごとの初速・散らばりの倍率／ゴールの三分の一の中心（横）・下半分と上半分の中心の高さ
// 狙いを指定したシュートの計画（実行と choiceEval が同じ式）。c = { x, y, dir, sht, fin（仕上げ役の精度の加点。B90。省略は 0）, press, oE, hi（頭・胸の高さから）}
export function aimPlan(c, aim, kind) {
  const col = aim % 3, row = (aim - col) / 3, dir = c.dir;
  const ax = HL * dir, ay = (col === 0 ? 1 : col === 2 ? -1 : 0) * SH_CX * dir, D = Math.sqrt((ax - c.x) * (ax - c.x) + (ay - c.y) * (ay - c.y));
  const v0 = (clamp(16 + SHT_V + c.sht, 18 + SHT_V, 32 + SHT_V) + SHT_VF * clamp((D - SHT_VD0) / SHT_VDW, 0, 1)) * SH_KM[kind], zt = SH_Z[row];
  const vz = solveVz(D, v0, 0, 12, zt, c.kr, c.wd);
  const sigA = SHT_SG * Math.max(0.045, 0.45 - 0.018 * (c.sht + (c.fin || 0))) * (1 + 0.35 * c.press) * (1 - SHT_FREE * clamp(1 - c.press / 0.35, 0, 1)) * clamp(D / 18, 0.6, 1.4) * c.oE * SH_KS[kind];
  return { ax, ay, D, v0, vz, sigA, sigS: 0.06, sdz: (c.hi ? SHT_HVZ : 1.8) * (1 - SHT_FREEZ * clamp(1 - c.press / 0.35, 0, 1)), zt };
}
export function decide(m, i, ot, peek) { // peek（B29）: 候補を採点して種類別の最良を m.cq に書くだけ（実行しない・状態を変えない） // ot（ワンタッチ。brain.js の onTouch から {pf, vb, bz}）があるときは、止めずに蹴るほうが良ければ蹴って true を返す（ボールの扱いの記録も済ませる）。そうでなければ false（このあと onTouch が止める）
  const { px, py, vx, vy, team, slot, role, ab, vmax, acc, F, N, t, seed } = m;
  const k = team[i], dir = dirOf(N, k), A = i * NAB, gk = slot[i] === 0, j0 = k * 11, o0 = (1 - k) * 11;
  if (ot && gk) return false;
  const trI = m.trt[i], inS = m.ins[i * 4 + 1]; // 特性のビット・個人指示 シュート(+)/パス(-)優先（v38）
  const oE = (ot ? otErr(ab[A + AB.TRP], ab[A + AB.CMP], ab[A + AB.HED], ot.vb, ot.bz) : 1) * ((trI & (TRAIT_BIT.one_touch | TRAIT_BIT.link_up)) ? 0.97 : 1); // つなぎ役（B90 2回目）もワンタッチの誤差 ×0.97。 止めずに蹴るときの、蹴りの誤差の倍率
  const sp = N[I.SETP]; // 再開（スローイン・ゴールキック・コーナー・フリーキック）の最初のプレーか。蹴るだけで、運ぶ・クリアはしない（直接フリーキックは撃てる。ペナルティは必ず撃つ）
  const shtA = sp === SP.DFK ? 0.5 * (ab[A + AB.SHT] + ab[A + AB.SET]) : ab[A + AB.SHT]; // シュートの能力（直接フリーキックは SHT と セットプレー SET の平均）
  const x = px[i], y = py[i], fx = x * dir, fy = y * dir;
  const fin = sp === SP.NONE ? finOf(m, i) * finNear(fx, fy) : 0; // 仕上げ役（B90）: ゴール近くの SHT の精度の加点（シュートの散らばり・撃つ見込み・記録の xG・choiceEval が同じ値。初速は変えない）
  const aw = m.pOn ? seeAll(m, i, sp !== SP.NONE) : null; // 認知: 自分から見て、周りの選手がどれだけ分かっているか（オフなら全員が分かっている）。再開の最初のプレーは、周りを見渡せる
  const press = pressureAt(m, x, y, k), line = offsideLine(m, k), obw = ownBoxW(m, fx, press); // obw: 自陣深くの持ち出し（v67）
  const sig = 0.04 + 0.008 * (20 - (ab[A + AB.DEC] + ab[A + AB.VIS]) / 2); // 見え方の誤差（点数に対する割合）
  const st = gk ? 0 : sp === SP.CORNER ? m.spk[k * 5 + 3] : sp === SP.DFK || sp === SP.FK ? m.spk[k * 5 + 4] : 0; // 設定したやり方（v34）。コーナー 1=短く・2=クロス／フリーキック 1=短く・2=クロス・3=直接（直接フリーキックだけ）
  const vis = gk ? GK_VIS : sp === SP.CORNER && st !== 1 ? Math.max(CK_VIS, 10 + 2.5 * ab[A + AB.VIS]) : 10 + 2.5 * ab[A + AB.VIS]; // 見える範囲 (m)。GKは後ろからピッチ全体を見渡せる（v24。前線の味方へのロングキックの候補に入る）
  const pas = ab[A + AB.PAS], lng = gk ? ab[A + AB.GKD] : ab[A + AB.LNG];
  const crsQ = sp === SP.CORNER || sp === SP.DFK ? (ab[A + AB.CRS] + 0.5 * ab[A + AB.SET]) / 1.5 : ab[A + AB.CRS]; // クロス・コーナーの蹴りの能力（コーナーは CRS と セットプレー SET）
  const stBon = (lob, shot) => { // 設定したやり方に合う候補に加点・合わない候補に減点（lob=浮き球・クロス、shot=シュート）
    if (st === 0) return 0;
    if (sp === SP.CORNER) return (st === 1) === !lob ? SPS_B : -SPS_B;
    if (st === 1) return !lob && !shot ? SPS_B : -SPS_B;
    if (st === 2) return lob ? SPS_B : -SPS_B;
    return shot ? SPS_B : -SPS_B;
  };
  // コーナー: 今回狙うゾーン（0=ニア 1=中央 2=ファー）。判断の見込み（peek）と実行は同じ乱数なので同じになる
  let ckz = -1;
  if (sp === SP.CORNER && st !== 1) { const r = f4(seed, t, i, 97); ckz = r < CK_PN ? 0 : r < CK_PN + CK_PC ? 1 : 2; }
  const ckzOf = (dy) => { const u = y > 0 ? dy : -dy; return u > CK_ZU ? 0 : u >= -CK_ZU ? 1 : 2; };
  const crossOK = !gk && (sp === SP.NONE || sp === SP.DFK) && ((fx > HL - CRX_X && Math.abs(fy) > CRX_Y) || (st === 2 && sp === SP.DFK && fx > HL - 45)); // サイドからゴール前へ上げられる位置（設定がクロスの直接フリーキックは、中央からも）
  const pe0 = 1 + 0.5 * press * (1 - 0.03 * ab[A + AB.CMP]); // 圧力による蹴りの乱れ
  let pe = pe0; // 候補を作る gen(e) が pe0×e にする（e=ワンタッチの誤差の倍率。標準は 1）
  const ap = m.tac[k], wa = winMode(m, k), wv = 1 + WIN_K * wa, lw = LOSS_W * (1 - WIN_K * wa) * ap.lossK; // 奪った直後の窓・リスクの指示（標準は、倍率はすべて 1）
  const vh0 = zoneCap(m, k, dir, fx, fy, press, xt(fx, fy) * prsF(press) * wv * latM(ap, fx, fy), 0.4 + 0.06 * ab[A + AB.SHT], aw, wv * latM(ap, fx, fy), finOf(m, i)); // いまの位置の価値（パスの行き先の価値の割引の基準）
  const lu = lureOf(ap, line); // 擬似カウンター: 相手を誘い込めた度合い（指示がなければ 0）

  let bV = -1e9, bt = 0, bj = -1, bdx = 0, bdy = 0, bpc = 0.5, bdist = 0, tag = 0, ob = 0, crossing = false, bcr = false; // ob: ワンタッチの加点 OT_B
  const pBon = -K_IN_PB * inS - ((trI & TRAIT_BIT.hold_ball) ? 0.75 * K_TR_HB : 0), cBon = (trI & TRAIT_BIT.hold_ball) ? K_TR_HB : 0; // パスの加点（パス優先・持ちすぎる）・運ぶ加点（持ちすぎる）
  const cq = !ot && m.cq ? m.cq : null; // B29: 種類別の最良（シュート・パス・運ぶ）を別に覚える（作業用。選択の入口があるときだけ。結果は変えない）
  if (cq) { cq.w.fill(-1e9); cq.ps.w.fill(-1e9); cq.dr.w.fill(-1e9); }
  let cqP = 0, cqS = false, cqU = 0, cqK = 0; // 直前に採点した候補の見込み（パスの成功率・シュートの xG）と、スペースへのパスか
  let rbn = 0; // E4-b: いま採点しているパスの受け手への「要求」の加点（パス以外の候補では 0）
  const consider = (V, type, j, dx, dy, pace, dist) => {
    const w = V * (1 + sig * normal4(seed, t, i, 100 + tag)) + 0.002 * normal4(seed, t, i, 200 + tag) + ob + sb + (j >= 0 ? pBon + rbn : type === 4 ? cBon : 0);
    tag++;
    if (w > bV) { bV = w; bt = type; bj = j; bdx = dx; bdy = dy; bpc = pace; bdist = dist; bcr = crossing; }
    if (cq) { const c = type === 1 ? 0 : j >= 0 ? 1 : type === 4 ? 2 : -1; if (c >= 0 && w > cq.w[c]) { cq.w[c] = w; cq.bt[c] = type; cq.j[c] = j; cq.dx[c] = dx; cq.dy[c] = dy; cq.pc[c] = pace === undefined ? 0.5 : pace; cq.dist[c] = dist === undefined ? 0 : dist; cq.cr[c] = crossing ? 1 : 0; cq.sp[c] = c === 1 && cqS ? 1 : 0; cq.p[c] = c === 2 ? 0 : cqP; }
      if (c === 1) catSet(cq.ps, (j - k * 11) * 3 + (type === 3 ? 2 : cqS ? 1 : 0), w, type, j, dx, dy, pace, dist, crossing ? 1 : 0, type !== 3 && cqS ? 1 : 0, cqP); // E4-a: 受け手×種類の表
      else if (c === 2) catSet(cq.dr, cqU, w, type, j, dx, dy, pace, dist, 0, 0, cqK); // 向き別の表
    }
  };

  // --- パス（足元・スペース）---
  // space=true は、受け手の L m 前のスペースへ（スルーパス。受け手が走り込んで受ける）。L は 8m と 16m の2通り
  let gkSwF = 1, gkCp = 0, gkCn = 0;
  if (gk) { // 相手の守備の選手が、どちらの側に寄っているか（GKからの距離で重み。左右はピッチの中心から）
    for (let o = (1 - k) * 11 + 1; o < (1 - k) * 11 + 11; o++) { const d = Math.sqrt((px[o] - x) * (px[o] - x) + (py[o] - y) * (py[o] - y)); if (d > 45 || Math.abs(py[o]) < 3) continue; if (py[o] > 0) gkCp += 1 / (1 + d / 15); else gkCn += 1 / (1 + d / 15); }
    gkSwF = clamp(0.7 + 0.03 * (ab[A + AB.VIS] - 10) + 0.015 * (lng - GK_ANCHOR.GKD), 0.3, 1.6);
  }
  const gkLean = (jx, jy) => { const ay = Math.abs(jy); if (ay < GKL_Y0) return 0; const l = ((jy > 0 ? gkCn - gkCp : gkCp - gkCn)) / (gkCp + gkCn + 1); return (l > 0 ? l : 0) * clamp((ay - GKL_Y0) / GKL_YW, 0, 1); };
  const swOn = (trI & TRAIT_BIT.switch_play) && !gk && (sp === SP.NONE || sp === SP.FK), swW = (dy) => swOn ? clamp((Math.abs(dy - y) - SW0) / SWW, 0, 1) : 0;
  const swB = (dy) => K_TR_SW * swW(dy), swE = (dy) => 1 - K_TR_SWA * swW(dy); // サイドチェンジ（B90 2回目）: 横に大きく動かすパスの加点（下で成功見込み p を掛ける）
  const evalPass = (j, space, L, cross) => {
    crossing = !!cross;
    const jx = px[j], jy = py[j], B = j * NAB;
    let dx, dy;
    if (space) { dx = jx + dir * L; dy = jy * 0.85; } // 受け手の前のスペース
    else {
      const T0 = Math.sqrt((jx - x) * (jx - x) + (jy - y) * (jy - y)) / 16;
      dx = jx + vx[j] * T0; dy = jy + vy[j] * T0; // 動きを見越して少し先へ
    }
    if (sp === SP.CORNER && st !== 1) dx -= dir * CK_OUT; // コーナー: 受け手の手前（ゴールから離れた側）へ蹴り、走り込んで合わせる（GK と、ゴール側に付く守備の前で触る）
    dx = clamp(dx, -HL + 1.5, HL - 1.5); dy = clamp(dy, -HW + 1.5, HW - 1.5);
    const ex = dx - x, ey = dy - y, D = Math.sqrt(ex * ex + ey * ey);
    if (D < 3 || D > 55 || (sp === SP.THROW && D > ((trI & TRAIT_BIT.long_throw) ? 36 : 24))) return; // ロングスロー: 最大約36m
    if (sp === SP.CORNER && D > 8 && D < CK_LOB_MIN && !(D <= 26 && st === 1)) return; // コーナー: 近い味方への浮き球はしない（短いコーナーは地面のパス）
    if (sp === SP.CORNER && D > 8 && !(D <= 26 && st === 1) && (HL - dx * dir > CKT_X + (st !== 1 ? CK_OUT : 0) || Math.abs(dy) > CKT_Y)) return; // コーナーの浮き球はゴール前を狙う（手前の味方へ蹴って届かないのをやめる）
    if (cross && (D < CRX_D0 || D > CRX_D1 || HL - dx * dir > CRX_BX || Math.abs(dy) > CRX_BY)) return; // クロス: 落下点はゴール前
    const dfx = dx * dir, dfy = dy * dir, lkv = m.lk[i * NP + j], pd = pressureAt(m, dx, dy, k, aw) * m.sepK[j] * (1 - K_LK_S * lkv); // 受け手が動き出しで離れられる分を見込む（連携が深いと、離れて受けやすい）
    const air = cross || (sp === SP.CORNER && D > 8 && !(st === 1 && D <= 26)); // 設定が「短く」のコーナーは、26m までは地面のパス // コーナーは浮き球でゴール前へ
    let p;
    if (D <= 26 && !air) {
      const g = groundPass(D, rollRoom(dx, dy, ex / D, ey / D), m.kr);
      if (g.v0 > 18 + 0.9 * lng) return; // 強く蹴れない距離
      p = laneSafe(m, k, x, y, dx, dy, g.v0, aw);
      const rx = dx - jx, ry = dy - jy, dr = Math.sqrt(rx * rx + ry * ry);
      const tr = 0.1 + timeToCoverV(dr - 0.5, space && dr > 0.5 ? Math.max(0, (vx[j] * rx + vy[j] * ry) / dr) : 0, vmax[j], acc[j]); // 受け手がそこへ着く時間（走り込んでいれば、その勢いから）
      const lag = tr - g.T;
      if (lag > 0.3) p *= clamp(1 - SP_LAG * (lag - 0.3), 0, 1);
      if (space && lag > -0.2) { // スルーパス: 受け手が着くまでの間に、相手が先に着いてしまう（着くのが受け手と同じ頃なら半々）
        for (let q = o0; q < o0 + 11; q++) {
          const qa = aw ? aw[q] : 1;
          if (qa < 0.3) continue;
          const qx = dx - px[q], qy = dy - py[q], dq = Math.sqrt(qx * qx + qy * qy);
          if (dq > 24) continue;
          const tq = REACT_BASE - 0.1 + 0.02 * (20 - ab[q * NAB + AB.ANT]) + timeToCoverV(dq - R_CTRL, dq > 0.5 ? Math.max(0, (vx[q] * qx + vy[q] * qy) / dq) : 0, vmax[q], acc[q]);
          const f = clamp(0.5 + (tq - Math.max(tr, g.T)) / 0.8, 0, 1);
          p *= 1 - qa * (1 - f) * SP_RACE;
        }
      }
      p *= clamp(1 / (1 + exp(-0.681 * touchMean(ab[B + AB.TRP], ab[B + AB.CMP], g.vA, (PA0 + PA1 * pd) * prK(m, j, dfx), true, K_PQ * (pas - 10) + K_LK_Q * lkv, m.lvT))), 0.05, 0.99) * (space ? SP_K : 1); // 受け手が止められる確率（onTouch と同じ式。1.702/2.5=0.681）。圧力は、決めた時の見込み pd ではなく到着時の実効値 PA0 + PA1×pd
      const sg = D * Math.max(0.02, 0.1 - 0.0045 * pas) * pe * K_PE * m.lvE * swE(dy) * deepPe(fx); // サイドチェンジ（B90 2回目）: 横に大きく動かすパスの散らばり ×(1−K_TR_SWA)（実行の passKick と同じ）
      p *= 1 / (1 + (sg * sg) / 10.24);
    } else {
      const lp = lobMemo(m, D, (dx - x) / D, (dy - y) / D); // 浮き球: 着地点で、空中の競り合いに勝つ（aerialP）→ 浮いたボールを止める（onTouch と同じ式）
      const tm = touchMean(ab[B + AB.TRP], ab[B + AB.CMP], 0.9 * lp.vh, (PA0 + PA1 * pd) * prK(m, j, dfx), true, K_LQ * ((cross || sp === SP.CORNER ? crsQ : lng) - (gk ? GK_ANCHOR.GKD : 10)) + K_LK_Q * lkv, m.lvT) + 0.2 * ab[B + AB.HED] - AIR_H;
      p = clamp(aerialP(m, j, dx, dy, lp.T, k, aw), 0.02, 1) * clamp(1 / (1 + exp(-0.681 * tm)), cross || (CK_ET && sp === SP.CORNER && st !== 1) ? CRX_T : 0.05, 0.99) * LOB_K; // クロス・コーナーの浮き球は、止めずに頭・足で合わせる（ワンタッチ）ので、止められる確率の下限 CRX_T
      const isCr = cross || sp === SP.CORNER, cp = isCr ? curvePlan(m, i, x, y, dx, dy, crsQ, lp.vh, lp.vz, true) : null; // カーブ（特性）: 実行（kick）と同じ式で、散らばりと蹴った直後の経路を見積もる
      const sg = D * Math.max(0.03, 0.12 - 0.005 * (isCr ? crsQ : lng)) * pe * (cp ? cp.sig : 1) * (cross ? 1 : swE(dy));
      p *= 1 / (1 + (sg * sg) / 20.25);
      p *= landIn(dx, dy, ex / D, ey / D, sg, 0.06 * D); // ラインを割る
      p *= cp ? lobSafe(m, o0, x, y, x + cos(cp.psi) * ex - sin(cp.psi) * ey, y + sin(cp.psi) * ex + cos(cp.psi) * ey, aw) : lobSafe(m, o0, x, y, dx, dy, aw); // 蹴り出しで止められる（カーブは回した狙いの向き）
    }
    let xtv = xt(dfx, dfy), lp = D > 26 ? ap.longPen - ap.longBon : 0;
    if (lu > 0) { const sb = lu * clamp((dfx - line + 8) / 8, 0, 1); xtv *= 1 + LURE_X * sb; lp *= 1 - sb; } // 擬似カウンター: ライン裏への行き先を高く、長いパスの減点を外す
    let V = K_PASS * (p * (gainCap(zoneCap(m, k, dir, dfx, dfy, pd, xtv * prsF(pd) * wv * latM(ap, dfx, dfy), cross ? CRX_H * (0.4 + 0.06 * (0.6 * ab[B + AB.HED] + 0.4 * ab[B + AB.SHT])) : 0.4 + 0.06 * ab[B + AB.SHT], aw, wv * latM(ap, dfx, dfy), cross ? CRX_H * 0.4 * finOf(m, j) : finOf(m, j)), vh0, HL - fx, GAIN_KP) + KEEP) - (1 - p) * (lw * xt(-dfx, dfy) + KEEP)) + 0.012 * ap.reliefK * press * p - lp + (cross ? CRX_B : 0) + (D < 14 ? ap.shortB : 0) + (dfx < fx - 3 ? ap.backB : 0) - ap.passCost + PRG_B * Math.max(0, 2 * wv - 1) * p * prsF(pd) * clamp((dfx - fx - PRG_G0) / PRG_GW, 0, 1) * clamp(1 - (fx - PRG_Z0) / (PRG_Z1 - PRG_Z0), 0, 1);
    if ((trI & TRAIT_BIT.playmaker) && !cross && !gk && (sp === SP.NONE || sp === SP.FK)) V += K_TR_PM * p * clamp((dfx - fx - 6) / 14, 0, 1) * (space ? 1 : clamp((dfx - line + 6) / 6, 0, 1)); // キラーパス（B90）: 裏・前方への決定的なパスを選びやすい（成功見込み p を掛ける＝通らないパスは選ばない）
    const rw = cross ? 0 : riskW(fx);
    if (rw > 0) { // v72: 見込み p に出ていない失敗の分 xf を足し、中央は重く
      let xf = 0, kw = 1;
      if (DEEP.ON) {
        let dn = 1e9;
        for (let q = o0; q < o0 + 11; q++) { if (aw && aw[q] < 0.5) continue; const d2 = (px[q] - jx) * (px[q] - jx) + (py[q] - jy) * (py[q] - jy); if (d2 < dn) dn = d2; }
        xf = DEEP.MV * clamp((Math.sqrt((dx - jx) * (dx - jx) + (dy - jy) * (dy - jy)) - 1) / 3, 0, 1) + DEEP.NR * clamp((7 - Math.sqrt(dn)) / 4, 0, 1) + DEEP.LN * clamp((D - 9) / 8, 0, 1) + DEEP.SD * clamp((Math.abs(dy) - 22) / 8, 0, 1);
        kw = DEEP.K * ap.deepK * deepMid(dfy);
      }
      const pen = RISK_K * rw * kw * (1 - p + xf) * deepDec(ab[A + AB.DEC]);
      if (pen < dpN) dpN = pen;
      V -= pen * (1 - clamp((dfx - line + 8) / 8, 0, 1) * (DEEP.ON && lu <= 0 ? DEEP.EL * clamp((LURE_L0 - line) / LURE_W, 0, 1) : 1));
    } // v71: 自陣深くは、失うおそれのあるパスを避ける（裏へのパスは対象外）
    if (obw > 0 && !cross && dfx > fx) V += OWNB.K * obw * clamp((dfx - fx) / 12, 0, 1) * openAhead(m, k, x, y, dx, dy, aw) * p * (1 - clamp(pd, 0, 1)); // v67: 自陣深くの持ち出し（前へ・前に相手がいない向き）
    if (!cross) V += swB(dy) * p * (1 - clamp(pd, 0, 1)); // サイドチェンジ（B90 2回目）: 空いた逆サイドへの展開を選びやすい（成功見込み p・受ける所の空き具合を掛ける）
    let swn = 0;
    rbn = m.ochg.length ? reqBonus(m, j) : 0; // E4-b: 「要求」中の味方へのパスの加点。実行・見込み・choiceEval は同じ候補の点数（consider の w）を使うので、同じ値になる
    if (gk && GKL_W > 0) { swn = gkLean(px[j], py[j]); if (swn > 0) V += GKL_W * swn * gkSwF; }
    if (gk && gkBlocked(m, i, dx, dy, !(D <= 26 && !air), (D <= 26 && !air) ? pas : lng, pe)) return; // v52: 目の前の相手に当たる先は選ばない
    if (gk) V += rbn; // GK の配球（consider を通らない）にも同じ加点
    if (!gk) { sb = stBon(!(D <= 26 && !air), false) + (air && ckz >= 0 && ckzOf(dy) === ckz ? CK_ZB : 0); cqP = p; cqS = !!space; consider(V, D <= 26 && !air ? 2 : 3, j, dx, dy); sb = 0; }
    else if (D <= 26 && !air) { if (V > gkS[0]) { gkS[0] = V; gkS[1] = j; gkS[2] = dx; gkS[3] = dy; } if (p > gkShortP) gkShortP = p; const pk = p + GKL_SK * swn; if (pk > gkSP[0] + 1e-9 || (pk > gkSP[0] - 1e-9 && V > gkSP[1])) { gkSP[0] = pk; gkSP[1] = V; gkSP[2] = j; gkSP[3] = dx; gkSP[4] = dy; } }
    else if (V > gkL[0]) { gkL[0] = V; gkL[1] = j; gkL[2] = dx; gkL[3] = dy; } // GK: 短いパスの最良と、長いキックの最良を取っておく（下で、確率で選ぶ）
  };
  let dpN = 1e9; // v72: パスの減点のうち、いちばん小さい値
  let gkShortP = 0; const gkS = [-1e9, -1, 0, 0], gkL = [-1e9, -1, 0, 0], gkSP = [-1, -1e9, -1, 0, 0];
  const otSq = ot ? clamp(1 - OT_SQ * (oE - 1), 0.4, 1) : 1; // 止めずに撃つときの、シュートの見込みの割引（誤差が大きいぶん）
  let tagCarry = 0, sb = 0; // sb: 設定したやり方の加点（候補ごとに、consider の前に入れる）
  const gen = (e, isOT) => { // 選択肢を全部採点する。e=蹴りの誤差の倍率（標準 1）。isOT=止めずに蹴る場合（運ぶ候補は無く、加点 OT_B）
    pe = pe0 * e; tag = 0; dpN = 1e9; ob = isOT ? OT_B + OT_TB * ap.otK + ((trI & TRAIT_BIT.one_touch) ? K_TR_OT : 0) : 0; gkShortP = 0; gkSP[0] = -1; gkS[0] = -1e9; gkS[1] = -1; gkL[0] = -1e9; gkL[1] = -1;
    for (let j = j0; j < j0 + 11; j++) {
      if (j === i || m.N[I.CARD + j] === 2) continue; // 退場した味方には出せない（v31）
      const jx = px[j], jy = py[j], ddx = jx - x, ddy = jy - y, dd = Math.sqrt(ddx * ddx + ddy * ddy);
      if (dd < 4 || dd > vis) continue;
      if (aw && aw[j] <= f4(seed, t, i, 400 + j)) continue; // 認知: 見えている度合いが、そのときの候補に入る確率（見えていない味方には出せない。見えていれば必ず入る）
      if (slot[j] === 0 && fx > ap.gkFx) continue; // GKへ戻すのは自陣深くだけ（組み立てがショートなら、自陣の半分ほどまで）
      if (jx * dir > line + 0.3) continue; // すでにオフサイドの位置の味方には出さない
      evalPass(j, false);
      if (crossOK && jx * dir > HL - 26 && Math.abs(jy) < 22) evalPass(j, false, 0, true); // サイドからゴール前の味方へ（クロス）
      if (sp !== SP.CORNER && ddx * dir > -3 && (role[j] >= ROLE.M || role[j] === ROLE.S)) { evalPass(j, true, SP_L0); evalPass(j, true, SP_L1); }
    }

    crossing = false;
    // GKの配球（v24）: 短いパスと長いキックを、状況と能力で使い分ける。長いキックの加点 = 基本 + ゴールキック + 寄せられている + 短い出口の乏しさ（最良の短いパスの成功見込みが低いほど）+ 配球の能力（GKD）。
    // v23 までは、味方が見える範囲（10+2.5×VIS＝約35m）に入る近い味方への短いパスばかりで（1チーム1試合 約42本中 浮き球は1.4本）、ロングキックがほぼ無かった。
    if (gk && (gkS[1] >= 0 || gkL[1] >= 0)) {
      let c = gkS; // 短いか長いかは、価値の差（長いほうに加点）に応じた確率で選ぶ。同じ状況でも、ときどき違う選び方になる
      if (gkS[1] < 0) c = gkL;
      else if (press >= GKS_P && gkSP[0] >= GKS_SAFE) c = [gkSP[1], gkSP[2], gkSP[3], gkSP[4]]; // v33（SHO「GKは寄せられても安全第一の素早い選択に」）: 寄せられている（圧力 GKS_P 以上）とき、成功見込みが GKS_SAFE 以上の短いパスがあれば、価値ではなくいちばん確実なものを選ぶ
      else if (gkL[1] >= 0 && press >= GKS_P && gkShortP < GKS_MIN) c = gkL; // v33: 寄せられていて確実な短い出口が無いときは、安全第一で大きく蹴る（奪われたら即失点なので、つなぎにいかない）
      else if (gkL[1] >= 0) {
        const lb = clamp((0.012 / ap.longPen) * (0.012 / ap.longPen), 0.2, 1.5), bonus = GKL_B * lb + (sp === SP.GKICK ? GKL_S : 0) + GKL_P * clamp(press / 0.6, 0, 1) + GKL_C * (1 - gkShortP) + GKL_A * (lng - GK_ANCHOR.GKD) / 10;
        if (f4(seed, t, i, 91) < 1 / (1 + exp(-(gkL[0] + bonus - gkS[0]) / GKL_T))) c = gkL;
      }
      consider(c[0], c === gkL ? 3 : 2, c[1], c[2], c[3]);
    }

    // --- シュート ---
    if (!gk && (sp === SP.NONE || sp === SP.DFK)) { // 直接フリーキックからは撃てる
      const dgx = HL - fx, shMin = SHOT_MIN * (inS > 0 ? 1 - 0.4 * inS : 1) * ((trI & TRAIT_BIT.long_shot) ? 0.5 : 1); // 撃つ位置の下限（シュート優先・ミドルを狙うは遠くから撃つ）
      const dfk = sp === SP.DFK; // 直接フリーキック: 足切りなし・撃つ価値は実測の得点率（v41）
      if (dgx > 0.3 && dgx < (dfk ? DFK_MAXD : 32)) {
        const shtF = 0.4 + 0.06 * (shtA + fin), raw = xgAt(dgx, fy) * shtF; // raw = 位置と能力だけの見込み
        const xg0 = shotQ(m, k, dir, fx, fy, aw ? pressureAt(m, x, y, k, aw) : press, shtF, aw) * (isOT ? otSq : 1); // 相手・圧力を織り込んだ見込み
        const xg = xg0 * (SHOT_LO + (SHOT_HI - SHOT_LO) * clamp((raw - SHOT_X0) / SHOT_XW, 0, 1));
        if (dfk) { // 直接FK: 角度の形（正面＝1）× 距離ごとの得点率 × 能力 × 相手・圧力の織り込み。そこへフリーで撃てる加点 DFK_B
          const dd = Math.sqrt(dgx * dgx + fy * fy), pf = fkConv(dd) * (xgAt(dgx, fy) / xgAt(dgx, 0)) * shtF * (raw > 0 ? xg0 / raw : 0);
          sb = stBon(false, true); consider((pf + DFK_B) * ap.shtK * (1 + K_IN_SH * inS), 1, -1, HL * dir, 0); sb = 0;
        } else if ((raw >= shMin && (isOT || dgx > SHOT_QD || shotQ(m, k, dir, fx, fy, press, shtF, null) >= SHOT_QB * m.lvQ)) || sp === SP.PEN) { sb = stBon(false, true); if (cq) cqP = xgCal(clamp(xg0, 0, 0.95)); consider(xg * ap.shtK * (1 + K_IN_SH * inS) + ((trI & TRAIT_BIT.long_shot) ? K_TR_LS * clamp((dgx - 16) / 10, 0, 1) : 0) + xtA(fx, fy) * clamp((xg0 - SHOT_A0) / SHOT_AW, 0, 1) + SHOT_B * clamp(raw / SHOT_BX, 0, 1), 1, -1, HL * dir, 0); sb = 0; } // shtK: 指示 リスク（冒険するほど撃つ。標準 1）
      }
    }

    // --- ドリブル（運ぶ）---
    if (isOT) tag = tagCarry; // ワンタッチでは運ばない。次の候補（クリア）の乱数の番号は、標準の候補と同じにそろえる
    else if (!gk && sp === SP.NONE) { carryOptions(m, i, press, false, (V, dx, dy, pace, dist, u, kp) => { cqU = u; cqK = kp; consider((trI & TRAIT_BIT.cut_in) && Math.abs(y) > 12 && (dx - x) * dir > 1 ? V + K_TR_CI * clamp((Math.abs(y) - Math.abs(dy)) / 6, 0, 1) : V, 4, -1, dx, dy, pace, dist); }, aw, !!ot); tagCarry = tag; } // カットイン: 外から中へ運ぶ

    // --- クリア（自陣で強く寄せられているとき）---
    // 最後の手段。蹴り出しても、相手のボールになることが多い（取り返せるのは3割強）ので、価値は低い（CLR_B）。圧力が強いほど高くなる（CLR_P）。
    // v19 までは 0.010+0.025×圧力 と、パス・運ぶ（自陣では失う危険で負になる）より常に高く、圧力が 0.4 を超えた自陣では100%クリアしていた（1チーム1試合110本。半分はタッチへ蹴り出し）。
    // v20: 持ち続けて圧力が続くほど、クリアの価値が上がる（CLR_S。保持の連なりが CLR_TS0 秒を過ぎ、さらに CLR_TS1 秒かけて最大）。
    // 受けた直後は首を振り・運んで味方の出口を作り、それでも10〜20秒詰まったときに蹴り出す（実際の守備陣の動き）。連なりの長さは N[I.POSST]（クリアで終わり）。
    // 組み立ての指示は、標準を 0 とした差で効く（clrK・clrLoss）
    if (!gk && sp === SP.NONE && fx < -28 && press > 0.4) {
      const dcb = DEEP.ON && dpN < 1 ? -DEEP.CN * dpN / ap.deepK : 0; // v72: 安全な出し先がないときほど、クリアが選ばれる
      const c1y = DEEP.ON ? clamp(y * DEEP.CY, -28, 28) : clamp(y * 0.4, -20, 20), c2y = y > 0 ? HW + 4 : -HW - 4, cb = CLR_B + CLR_P * press + CLR_K * (ap.clrK - 1) - ap.clrLoss + CLR_S * clamp(((N[I.POSST] >= 0 ? (m.t - N[I.POSST]) * 0.05 : 0) - CLR_TS0) / CLR_TS1, 0, 1) - RISK_C * riskW(fx) + dcb; // v71: 自陣深くのクリアにも小さい減点（パスを避けすぎて蹴るだけにならないように）
      consider(cb - LB_C * (1 - lobSafe(m, o0, x, y, x + dir * 36, c1y, aw)), 3, -1, x + dir * 36, c1y);
      consider(cb - CLR_T - LB_C * (1 - lobSafe(m, o0, x, y, x + dir * 12, c2y, aw)), 3, -1, x + dir * 12, c2y); // 外（タッチライン）へ蹴り出す。相手ボールのスローインになる（ロングより低い）
      if (fx < -CLR_CX) { const cy = (y > 0 ? 1 : -1) * (GOAL_HW + 6); consider(cb - CLR_C - LB_C * (1 - lobSafe(m, o0, x, y, -HL * dir - dir * 3, cy, aw)), 3, -1, -HL * dir - dir * 3, cy); } // 自分のゴールライン近く: ゴールラインの外（ポストの横）へ蹴り出す。相手のコーナーキックになる（v26）
    }
  };
  gen(1, false);
  let shAim = -1, shKd = 0; // E4-a: シュートの狙い（0〜5。-1=標準）と種類
  let lnOn = false; // 引いた線どおりに運ぶ（engine/line.js）
  if (cq) { // B29: エンジン自身の選択を覚える。peek（止めるかの判定）はここで戻る（状態は変えていない）。選択の入力があれば、その種類の最良に替える
    cq.ebt = bt; cq.ebj = bj; cq.sh[0] = press; cq.sh[1] = oE; cq.sh[2] = shtA; cq.sh[3] = F[F_B + 2] > 0.9 ? 1 : 0; cq.sh[4] = fin;
    if (peek) return null;
    const ce = choiceEnt(m, i), c = ce ? CHOICES.indexOf(ce.choice) : -1;
    if (ce && ce.line) { lnOn = sp === SP.NONE && !gk; if (lnOn) { const p = ce.line.path, n = p.length; bt = 4; bj = -1; bdx = p[n - 2] / 10; bdy = p[n - 1] / 10; bpc = 0.6; bdist = 0; bcr = false; } } // 線どおりに運ぶ（engine/line.js。目標と速さは followLine が毎 tick 決める）
    else if (c >= 0 && cq.w[c] > -1e9) {
      bt = cq.bt[c]; bj = cq.j[c]; bdx = cq.dx[c]; bdy = cq.dy[c]; bpc = cq.pc[c]; bdist = cq.dist[c]; bcr = cq.cr[c] === 1;
      if (ce.aim !== undefined || ce.kind !== undefined) { // E4-a: 狙い・種類の指定
        if (c === 1) { const n = choiceFindPass(cq.ps, ce); if (n >= 0) { const b = cq.ps; bt = b.bt[n]; bj = b.j[n]; bdx = b.dx[n]; bdy = b.dy[n]; bpc = b.pc[n]; bdist = b.dist[n]; bcr = b.cr[n] === 1; } }
        else if (c === 2) { const n = ce.aim; if (n !== undefined && cq.dr.w[n] > -1e9) { const b = cq.dr; bt = 4; bj = -1; bdx = b.dx[n]; bdy = b.dy[n]; bpc = b.pc[n]; bdist = b.dist[n]; bcr = false; } }
        else { shAim = ce.aim === undefined ? -1 : ce.aim; shKd = ce.kind === undefined ? 0 : SHOT_KINDS.indexOf(ce.kind); }
      }
    }
  }
  if (ot) { // ワンタッチ: 止める価値と、止めずに蹴る価値を比べる
    const nV = bt === 0 ? -0.05 : bV; // 止めたあとの最良の選択（選択肢が無ければ低い値）
    bV = -1e9; bt = 0; bj = -1; bdx = 0; bdy = 0; bpc = 0.5; bdist = 0; bcr = false;
    gen(oE, true);
    const vf = -(lw * xt(-fx, fy) + KEEP) * OT_LAM; // 止め損なったときの価値（失ったボールの価値 × 相手が持つ割合）
    if (bt === 0 || bV <= (1 - ot.pf) * (nV - OT_DL * press) + ot.pf * vf) return false;
    receiveBook(m, i); N[I.ST + k * ST_N + ST.OT]++;
  } else if (bt === 0 && gk) { // GK: 通せる味方がいなければ、空いた向きへ大きく蹴る。それも無ければ持ち直す（v52）
    const e = gkEscape(m, i, lng, pe);
    if (!e) { gkHoldBall(m, i); return true; }
    bt = 3; bj = -1; bdx = e[0]; bdy = e[1];
  } else if (bt === 0) { bt = 3; bj = -1; bdx = clamp(x + dir * 40, -HL + 3, HL - 3); bdy = clamp(y * 0.3, -25, 25); } // 選択肢が無いとき

  if (sp === SP.PEN) { bt = 1; bj = -1; } // ペナルティキック: 必ず撃つ
  // --- 実行 ---
  N[I.SETP] = SP.NONE; // 再開のプレーはこれで終わり
  if (m.cues) cuePlay(m, i, bt, bj, bdx, bdy, !!ot, bcr, sp, trI, inS, press, x, y, dir); // 演出キュー（吹き出し。結果には影響しない）
  if (bt === 4) { // 運ぶ: 進む先と速さを決めて、半分ほど進んだらまた考える
    m.tx[i] = bdx; m.ty[i] = bdy; m.pc[i] = bpc;
    m.tmr[i] = clamp(Math.round(11 * bdist / runCap(m.vmax[i], m.vmax0[i], m.lvB, bpc)), 8, 24);
    if (lnOn) startLine(m, i);
    N[I.ST + k * ST_N + ST.DRIB]++;
    return;
  }
  if (bt === 1) { // シュート: GKと反対側の隅を狙う
    const gyf = py[o0] * dir;
    const side = gyf > 0.3 ? -1 : gyf < -0.3 ? 1 : (normal4(seed, t, i, 30) > 0 ? 1 : -1);
    const sht = shtA;
    const cvAim = sp === SP.DFK && (trI & TRAIT_BIT.curve) && m.foot[i] !== 0 && Math.abs(HL - fx) >= CV_MIN_D ? CV_AIM : 1; // カーブ（特性）の直接FK: 散らばりが小さいので、隅をより深く狙う（E3-b2）
    let ay = side * (GOAL_HW - Math.max(0.35 * cvAim, (1.7 - 0.08 * sht) * cvAim)) * dir, ax = HL * dir;
    let D = Math.sqrt((ax - x) * (ax - x) + (ay - y) * (ay - y));
    if (shAim < 0 && shKd > 0) shAim = (side > 0 ? 0 : 2); // 種類だけの指定: 標準の狙いの側の下の隅
    let vz = 0;
    if (shAim >= 0) { // E4-a: 狙い付き（choiceEval と同じ aimPlan）
      const ap2 = aimPlan({ x, y, dir, sht, fin, press, oE, hi: F[F_B + 2] > 0.9, kr: m.kr, wd: m.wdD ? m.wdD[dir > 0 ? 1 : 0] : null }, shAim, shKd);
      vz = ap2.vz + normal4(seed, t, i, 34) * ap2.sdz; if (vz < 0) vz = 0;
      D = ap2.D; ay = ap2.ay;
      kick(m, i, ap2.ax, ap2.ay, ap2.v0, vz, ap2.sigA, ap2.sigS, 36, 0);
    } else {
    const fv = sp === SP.DFK ? DFK_VA + (DFK_VB - DFK_VA) * clamp((D - DFK_D0) / DFK_DW, 0, 1) : 0; // 直接FK: 近いほど山なりで遅く（壁を越す）・遠いほど速く（v41）
    const v0 = clamp(16 + SHT_V + sht + fv, 18 + SHT_V, 32 + SHT_V + fv) + (sp === SP.DFK ? 0 : SHT_VF * clamp((D - SHT_VD0) / SHT_VDW, 0, 1)), te = D / (v0 * 0.9);
    vz = clamp((0.9 + 4.9 * te * te - BALL_R) / te, 0.5, 9);
    const wz = sp === SP.DFK ? 0 : clamp((D - SHT_ZD0) / SHT_ZDW, 0, 1); // 直接FK は v41 で合わせた弾道のまま
    if (wz > 0) vz += wz * (solveVz(D, v0, 0.5, 12, SHT_ZT, m.kr, m.wdD ? m.wdD[dir > 0 ? 1 : 0] : null) - vz);
    vz += normal4(seed, t, i, 34) * (F[F_B + 2] > 0.9 ? SHT_HVZ : 1.8) * (sp === SP.DFK || sp === SP.PEN ? 1 : 1 - SHT_FREEZ * clamp(1 - press / 0.35, 0, 1)); // 頭・胸の高さからのシュート（ヘディング・ボレー）は上下の誤差を小さく（バーを越える・地面に叩きつけるのが多すぎた）
    if (vz < 0) vz = 0;
    kick(m, i, ax, ay, v0, vz, SHT_SG * Math.max(0.045, 0.45 - 0.018 * (sht + fin)) * (1 + 0.35 * press) * (1 - SHT_FREE * clamp(1 - press / 0.35, 0, 1)) * clamp(D / 18, 0.6, 1.4) * oE, 0.06, 36, sp === SP.DFK ? sht : 0);
    }
    N[I.SHOTS + k]++; N[I.SHOTK] = k; N[I.SHOTT] = t; N[I.SHOTD] = sp === SP.DFK ? 0 : D; // 直接FK は v41 で別に合わせてある（GKB の対象外）
    if (sp === SP.NONE || sp === SP.FK || sp === SP.DFK) setOffsideMask(m, i, k); // v45: シュートも対象（こぼれ球をオフサイドの位置の味方が触れたら反則）
    { // 試合の記録: シュートごとの xG（v40）。位置・圧力・コースの相手・シュート能力を織り込んだ、エンジンの得点の見込み（PK は一定）。x,y はピッチの座標・種類 0=プレー中 1=直接FK 2=PK
      const raw = sp === SP.PEN ? XG_PEN : clamp(shotQ(m, k, dir, fx, fy, aw ? pressureAt(m, x, y, k, aw) : press, 0.4 + 0.06 * (shtA + fin), aw) * (ot ? otSq : 1), 0, 0.95);
      m.log.push([t, EV.SHOT, k, i, Math.round((sp === SP.PEN ? raw : xgCal(raw)) * 1000) / 1000, Math.round(x * 10) / 10, Math.round(y * 10) / 10, sp === SP.PEN ? 2 : sp === SP.DFK ? 1 : 0, Math.round(raw * 1000) / 1000]);
    }
    const vxb = F[F_B + 3], vyb = F[F_B + 4]; // 枠内かどうか（直進で見積もる。統計用）
    if (vxb * dir > 1) {
      const tc = (HL * dir - F[F_B]) / vxb, yc = F[F_B + 1] + vyb * tc, zc = BALL_R + vz * tc - 4.9 * tc * tc;
      if (Math.abs(yc) < GOAL_HW && zc > 0 && zc < GOAL_H) { N[I.ST + k * ST_N + ST.SOT]++; if (m.stats) statsShot(m, i, true); }
    }
    return true;
  }
  if (bt === 2) { const kk = passKick(m, x, y, bdx, bdy, false, pas, pe * (bj >= 0 ? swE(bdy) * deepPe(fx) : 1)); kick(m, i, bdx, bdy, kk[0], kk[1], kk[2], kk[3], 30); }
  else {
    const kk = passKick(m, x, y, bdx, bdy, true, bcr || (sp === SP.CORNER && bj >= 0) ? crsQ : lng, pe * (bcr || bj < 0 ? 1 : swE(bdy))); // サイドチェンジ（B90 2回目）: evalPass と同じ散らばり（クリア・クロスは対象外）
    N[I.ST + k * ST_N + (bj >= 0 ? ST.LOB : ST.CLR)]++;
    if (bcr) N[I.ST + k * ST_N + ST.CRS]++;
    if (bj < 0) { N[I.POSST] = -1; if (m.stats) statsClear(m, i); } // クリアで保持の連なりは終わり（拾えば、そこから数え直す）
    kick(m, i, bdx, bdy, kk[0], kk[1], kk[2], kk[3], 30, bcr || (sp === SP.CORNER && bj >= 0) ? crsQ : 0, kk[4] || 0);
    if (sp === SP.CORNER && st !== 1) { N[I.CKF] = t; N[I.CKX] = Math.round(bdx * 100); N[I.CKY] = Math.round(bdy * 100); } // コーナーの浮き球（v73。誰かが触るまで、ゴール前の位置を保つ。brain.js ckHold）
  }
  if (bj < 0 && bt !== 2 && (sp === SP.NONE || sp === SP.FK || sp === SP.DFK)) setOffsideMask(m, i, k); // v45: クリア・目標のない浮き球も対象
  if (bj >= 0) {
    N[I.RECV] = bj; N[I.PASSK] = k; F[F_PASS] = bdx; F[F_PASS + 1] = bdy;
    if (sp === SP.NONE || sp === SP.FK || sp === SP.DFK) setOffsideMask(m, i, k); // 再開（スローイン・ゴールキック・コーナー）から直接はオフサイドにならない
    N[I.ST + k * ST_N + ST.PASS]++;
    if (m.stats) statsPass(m, i, bdx, bdy, x, y, dir, !!bcr); // 試合の統計
    const r = role[i];
    if (r === ROLE.S || r >= ROLE.M) { m.act[i] = ACT.FOLLOW; m.tmr[i] = 40; } // 出したあとも前へ関わる
  } else { N[I.RECV] = -1; N[I.PASSK] = -1; }
  return true;
}

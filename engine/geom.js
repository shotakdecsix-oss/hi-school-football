// 幾何と「価値」の関数（純粋関数）。fx, fy は攻める向きを +x に揃えた座標。
import { HL, HW, GOAL_HW, BALL_R } from './consts.js';
import { atan2, log, exp, cos, sin } from './core/math.js';

const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// ファーストタッチの出来の目安（大きいほど良い。σ=2.5 のばらつきが乗って、負ならタッチが乱れる）。
// brain.js の onTouch（実際の接触）と decide.js のパスの見積もりが、同じ式を使う。
// 圧力が強いほど指数的に悪化する（圧力1.5で 10*1.5+3*2.25=21.8 → 密集の中でのパスはほぼ止められない）。
export const TOUCH_P1 = 10, TOUCH_P2 = 3;
// pass=false はこぼれ球（パスではない自由なボール）。奪い合いなので、圧力の影響は小さい（ボールを弾き合い続けない）。
export const touchMean = (trp, cmp, vb, press, pass = true, pq = 0, lt = 0) => 3 - K_TB - lt + 0.8 * trp + 0.2 * cmp - 0.3 * vb + pq - (pass ? TOUCH_P1 * press + TOUCH_P2 * press * press : 5 * press); // pq: 蹴った人のパスの質（足元へ・止めやすい強さと回転。PAS・LNG が基準より高いほど +）
export const K_PQ = 0.5, K_LQ = 0.4; // パスの質の効き（1点あたり）: 地面のパス（PAS）・浮き球（LNG。GK は GKD）
// 統率（LDR。v30）: 近く（LD_R m 以内）にいる味方の「いちばん声の大きい」統率（基準 10 からの差。離れるほど弱い。自分は LD_S 倍）が、その選手に効く。
// 声かけ: 相手を見失いにくい（K_LD_V。lagOf）・ボールを持つ選手が背後の相手に気づく（K_LD_B。blindOf）／ライン統率: 最終ライン（GK含む）の統率が高いほど、ラインの前後の揃いが強まる（K_LD_L。低いと乱れる）／
// 士気: チーム全体の統率（平均と最大の半々）が、負けているとき（1点差で 1、2点差以上で 2）の走りの強さを変える（K_LD_M。高いほど崩れず、低いほど落ち込む）。基準（10）では全部 従来と同じ
// オフサイドトラップ（v46）: 相手の保持者が自由（圧力 TRAP_P 未満）なとき、守備の最終ライン（CB・SB・守備的MF）が TRAP_UP m そろって上がる。そろい方は統率（ラインの最大の統率 d）で決まり、
// 選手ごとに約1.6秒ごとの確率 TRAP_FAIL−K_TRAP_L×d で上がり損ねる（1人だけ残るとオフサイドが取れない・裏を突かれる）。TRAP_J=上がる量のばらつき(m)。
export const TRAP_UP = 6, TRAP_P = 0.5, TRAP_FAIL = 0.12, K_TRAP_L = 0.02, TRAP_J = 1.2;
export const LD_R = 20, LD_S = 0.6, K_LD_V = 0.15, K_LD_B = 0.2, K_LD_L = 0.15, K_LD_M = 0.06;
// 戦術浸透（v38。選手ごと 0〜1。1 = 十分に身についている = 従来と同じ）: 浸透していない度合い u=1−fam が、ボールを持たない動きの走りの強さ（-K_FM_W×u）・立ち位置のずれ（K_FM_P m×u）・相手を見失う遅れ（+K_FM_L×u）・プレスの走り（-K_FM_PR×u）に効く
export const K_FM_W = 0.12, K_FM_P = 3.0, K_FM_L = 1.0, K_FM_PR = 0.10;
// 連携（v38。2人の組ごと -1〜+1。0 = 従来と同じ）: パスの質（touchMean の pq に +K_LK_Q×連携）・受け手が離れて受ける（圧力 ×(1−K_LK_S×連携)）・近くの味方との連携の平均が守備の見失いを減らす（×(1−K_LK_D×平均)）
export const K_LK_Q = 0.6, K_LK_S = 0.25, K_LK_D = 0.3;
// 個人指示・特性（v38 の入力。0・なし = 従来と同じ）: 上がる/残る（持ち場の奥行 m）・シュート/パス優先（撃つ価値の倍率 / パスの加点）・自由/位置を守る（領域の外へ出てよい余白 m）・特性の効き
export const K_IN_STAY = 6, K_IN_SH = 0.5, K_IN_PB = 0.0015, K_IN_FREE = 6;
// v69 裏へ走る（SHO 2026-12-28「走れるチームが強くあるべき」）。FW(役割F)は最終ラインの K_RUN_START m 以上手前から走り出し、ラインの K_RUN_DEEP m 奥へ。
// 線に着いてもパスが来なければ戻り、K_RUN_REST tick 休む。K_RUN_DEEP=0 で助走つきの走りを外す。K_SUP_F = サポートに降りる FW の同時の上限。
// K_TRIG = 走り出しの条件。2=保持者の視野だけ（採用。SHO 2026-12-28）／1=保持者の圧力・裏の広さ・視野／0=条件なし。
export const K_RUN_START = 2.5, K_RUN_DEEP = 8, K_RUN_REST = 80, K_RUN_OVER = 0.4, K_SUP_F = 1, K_TRIG = 2;
// 動き出し（OFF）＝走り出しのタイミング・判断（v70 B282）。q = clamp((OFF−10)/OFF_Q, -1, 1)。q=0（OFF 10）と定数 0 は v69 と同じ。
// 判断 K_OFF_JD: 高い選手は、コースが空いていて（laneSafe ≥ OFF_LANE×q）保持者に寄せが無い（√q×3m）ときに走り始める。
//   低い選手は、確率 −q×K_OFF_JD で保持者の視野の外でも走り出し（無駄走り）、同じ確率の半分で出せる瞬間を逃す。
// 駆け引き K_OFF_LN（FW）: 高い選手は、保持者が出せない間（視野の正面でない・寄せられている）は奥へ行かず肩で待つ（奥行き×(1−q×K_OFF_LN)）・次の走り出しが早い。
//   低い選手は、ラインの先に残りがちで戻りが遅い（−q×K_OFF_LN×OFF_OVER m。オフサイドの位置なのでパスが来ない）。
export const K_OFF_JD = +(globalThis.process?.env?.OFFJD ?? 0.8), K_OFF_LN = +(globalThis.process?.env?.OFFLN ?? 0.8), OFF_Q = 6, OFF_LANE = 0.5, OFF_OVER = 4;
export const offQ = (off) => Math.max(-1, Math.min(1, (off - 10) / OFF_Q));
// 消耗の影響（v38。0 で v37 と同じ）: d=1−体力 に比例して、技術・判断の実効値を引く。K_FT_S=速さの落ち（最高速度 1−K_FT_S×d^1.5）・K_FT_C=加速の落ち（1−K_FT_C×d）・K_FT_J=判断・視野（DEC・VIS）・K_FT_A=パス・シュートなどの精度（PAS・LNG・TRP・SHT・CRS）・K_FT_D=守備の対応（AGI・TCK・MRK）・K_FT_F=かわされたときのファウルの増え（pf×(1+K_FT_F×d)）
export const K_FT_S = 0.45, K_FT_C = 0.45, K_FT_J = 3.5, K_FT_A = 2.5, K_FT_D = 2.5, K_FT_F = 0.25;
export const K_MD = 1.5, K_MD_INS = 0.6, K_MD_BIG = 0.35, MD_MAX = 1.5, MD_LATE = 0.25; // 気質（v38）: 能力の実効値への上乗せ(md=1 で+K_MD)・鼓舞の大きさ・上限・終盤の窓（前半の長さに対する割合）
export const K_TR_LS = 0.004, K_TR_OT = 0.002, K_TR_HB = 0.004, K_TR_CI = 0.005, K_TR_LF = 3, K_TR_FK = 4, K_TR_PK = 4, K_TR_RB = 0.12, K_TR_BB = 0.3;
// B90（v60。0 で従来と同じ）: キラーパス＝裏・前方へのパスの加点 K_TR_PM（成功見込み×前進の度合い×裏への度合い）／仕上げ役＝ゴールまで TR_FN0 m 以内で SHT の精度 +K_TR_FN 点（TR_FN1 m で 0。シュートの散らばり・撃つ見込み・パスの行き先の価値が同じ値）／
// プレス耐性＝ファーストタッチの圧力 ×(1−K_TR_PR)（onTouch とパスの見込みが同じ式）／こぼれ球狙い＝こぼれ球（誰も持たず、パス・シュートが飛んでいない球）への反応の遅れ −K_TR_SB 秒（brain.js predictBall）
export const K_TR_PM = 0.009, K_TR_FN = 2, TR_FN0 = 11, TR_FN1 = 20, K_TR_PR = 0.12, K_TR_SB = 0.08;
// B90 2回目（v61。0 で従来と同じ）: つなぎ役＝サポートの位置選びで、相手の中盤と最終ラインの間（ライン間）の空いた所に +K_TR_LU×open（指示「幅」の btwK と同じ加点。brain.js supportSpot）・中盤（|x|<LU_F）で受ける時のファーストタッチの圧力 ×(1−K_TR_LP)（prK）・ワンタッチの誤差 ×0.97（one_touch と同じ）／
// ポストプレー＝敵陣（ボールの位置）で空中の競り合いの点数 +K_TR_TM（aerialDuel と aerialP が同じ tmA）・ファーストタッチの圧力 ×(1−K_TR_TP)（onTouch とパスの見込みが同じ prK）／
// オーバーラップ＝SB の追い越しを、ボールが TR_OV_F m（敵陣側の x）から始め、届く距離 TR_OV_D m・ボールより K_TR_OV m 先まで走る（brain.js assignAttack）／
// サイドチェンジ＝横に SW0 m 以上動かすパス（SW0+SWW m で満点）の散らばり ×(1−K_TR_SWA)（見込み evalPass と実行 passKick が同じ）と、加点 K_TR_SW×成功見込み×受ける所の空き
export const K_TR_LU = 0.3, K_TR_LP = 0.1, LU_F = 20, K_TR_TM = 0.25, K_TR_TP = 0.1, K_TR_OV = 2, TR_OV_F = 0, TR_OV_D = 44, K_TR_SW = 0.01, K_TR_SWA = 0.25, SW0 = 20, SWW = 12;
export const finNear = (fx, fy) => { const d = Math.sqrt((HL - fx) * (HL - fx) + fy * fy); return d <= TR_FN0 ? 1 : d >= TR_FN1 ? 0 : (TR_FN1 - d) / (TR_FN1 - TR_FN0); }; // 攻める向きの座標 (fx, fy) のゴールへの近さ 0〜1
// WRK の体力（v63）: 運動量（wrkK）が上乗せした分の速さは、体力の減りの強度に数えない（WRK が速さを上げた動きだけ。全力の追う・受ける動きや、ほかの理由の速さは従来どおり数える）。
//   強度 x を 1 + K_WRK_ST×(wrkX−1) で割る（wrkX＝その tick に WRK が掛かって速くなった倍率。上乗せが無ければ 1）。0 で v62 と同じ（WRK を上げるほど疲れて負ける逆向き。docs/design/ability-use.md §3-2）
export const K_WRK_ST = 0.5;
export const K_RD = 0.1, K_MKL = 0.06, K_OFL = 0.08, K_WRK = 0.05, K_SEP = 0.08, K_CT = 0.4, K_CS = 0.03; // 動き出し（OFF）1点あたりの、パスを受けるときの圧力の減り・集中力（CON）1点あたりのファーストタッチの加点とパスの誤差の減り（疲れているほど効く） // 読み（POS・MRK）1点あたりのボールに届く範囲の増え・マークの見失いの減り・相手の動き出し（OFF）1点あたりの見失いの増え・運動量（WRK）1点あたりの寄せる走りの強さ
// 空中の競り合い（v19）。ボールが Z_AIR m より高いところで、通り道の R_AIR m 以内に相手と味方が来ると、点数の高い選手が先に触る。
// 点数 = JMP・HED・STR（実効値）の重み付き + ボールへの近さ + 乱数（σ=SG_AIR）。GKは手が使えるので K_GB だけ有利で、点数は JMP・GKH から。
// brain.js の aerialDuel（実際の接触）と decide.js の aerialP（パスの見込み）が、同じ式を使う。
export const Z_AIR = 0.9, R_AIR = 1.8, SG_AIR = 1.0;
export const K_AJ = 0.5, K_AH = 0.35, K_AS = 0.15, K_AC = 0.8, K_GB = 1.5, K_AGH = 0.4, K_AM = 1.0;
// 段2（能力を効かせる 案A。docs/design/ability-use.md）: 単独の効きがほぼ 0 の STR・BAL・AGG・JMP・HED の上乗せ。すべて 0 で v63 と同じ
export const K_AS2 = 0;   // 空中の点数の STR の上乗せ（K_AS に足す）
export const K_TK_SA = 0; // タックル: 寄せる側の STR（いまは無い。体を当てて奪う）
export const K_TK_SD = 0; // タックル: 持つ側の STR の上乗せ（背負って守る。いまは 0.15）
export const K_TK_BD = 0; // タックル: 持つ側の BAL の上乗せ（いまは 0.25）
export const K_TK_AG = 0; // タックル: 寄せる側の AGG の上乗せ（反則の重みは変えない。いまは 0.3）
export const K_TH_B = 0;
// 段3（能力を効かせる 案B・v64。docs/design/ability-use.md §8）: 体どうしの当たり。K_BC_S・K_BC_B・K_BC_A・K_BC_V がすべて 0 なら当たりの処理を呼ばない（v63 と同じ）
export const K_BC_S = 0.15;   // STR の差（当たり勝ち）
export const K_BC_B = 0.2;   // BAL の差
export const K_BC_A = 0.2;   // 仕掛ける側の AGG（10 を基準）
export const K_BC_V = 0;   // ボールへ向かう速さ／寄せる速さの差（m/s）
export const K_BC_SIG = 1.5;  // 当たりの散らばり（点数の標準偏差）
export const K_BC_R = 0.9;    // 当たりとなる距離（m。いまの重なりの判定 0.7m の少し外）
export const K_BC_CD = 30;    // 同じ相手との待ち（tick）
export const K_BC_SPILL = 1.5; // 保持者がこの差以上に負けるとボールがこぼれる
export const K_BC_SLOW = 0.6;  // よろけている間の最高速度の倍率
export const K_BC_ST = 25;     // よろけている長さ（tick）
export const K_BC_FOUL = 0.04; // 大きく負けた仕掛ける側の反則（押した）の確率の係数（差 1 あたり）
export const K_BC_AI = 0.04;      // AI の見込み（運ぶ先の進路の相手）に当たりの差を入れる重み。実行と同じ bodyScore を使う
export const BC_ON = K_BC_S !== 0 || K_BC_B !== 0 || K_BC_A !== 0 || K_BC_V !== 0;
// 当たりの点数（A が仕掛ける側 / 速く向かう側。B が持つ側）: 正なら A の勝ち。実行（brain.js bodyContacts）と見込み（decide.js 運ぶ先の進路）が同じ式
export const bodyScore = (strA, balA, aggA, strB, balB, cs) => K_BC_S * (strA - strB) + K_BC_B * (balA - balB) + K_BC_A * (aggA - 10) + K_BC_V * cs;  // 持つ間の失い（touchHazard）の BAL の上乗せ（いまは 0.005。実行と AI の見込みが同じ式）
export const airScore = (hed, jmp, str, d) => K_AJ * (jmp - 10) + K_AH * (hed - 10) + (K_AS + K_AS2) * (str - 10) + K_AC * (1 - d / R_AIR);
export const airScoreGK = (jmp, gkh, d, rr) => K_AJ * (jmp - 10) + K_AGH * (gkh - 13) + K_GB + K_AC * (1 - d / rr);
// ワンタッチ（v25）。止めずにそのまま蹴るときの、蹴りの誤差の倍率: 1 + OT_E×(ボールの速さ/9)×(1 − OT_EQ×(触る力−10)) + OT_EA×(高さ−0.3)×(1 − 0.04×(HED−10))。
// 触る力 = 0.8 TRP + 0.2 CMP。速いボール・高いボール（ヘディング・ボレー）ほど誤差が大きい。範囲 1.1〜3.5。decide.js が止める価値と比べる（brain.js の onTouch から呼ばれる）。
export const OT_E = 0.8, OT_EQ = 0.04, OT_EA = 0.8;
export const OT_HCAP = 1.2; // v48: 頭の高さ（ボール 0.9m 超）の蹴りの誤差の上限（3.5 で従来。速いクロスのヘディングが上限に張り付いて決定率 1.7% だった）
export const otErr = (trp, cmp, hed, vb, bz) => { const e = 1 + OT_E * (vb / 9) * (1 - OT_EQ * (0.8 * trp + 0.2 * cmp - 10)) + OT_EA * (bz > 0.3 ? bz - 0.3 : 0) * (1 - 0.04 * (hed - 10)); const cap = bz > 0.9 ? OT_HCAP : 3.5; return e < 1.1 ? 1.1 : e > cap ? cap : e; };
// ファーストタッチの失敗確率（平均 mean は touchMean の値。onTouch は σ=2.5 の乱数を足して、負なら失敗）
export const touchPf = (mean) => 1 - 1 / (1 + exp(-0.681 * mean));
// 試合の水準 G（abil.js levelOf。先発外野手の能力の平均）が基準 10 を上回る分の、両チーム共通の上乗せ（v65。0 で従来と同じ）。K_LV_V=最高速度 (m/s/点)・K_LV_A=加速度 (m/s²/点)。
// 実行（movePlayers）も AI の見込み（timeToCover など）も m.vmax・m.acc を読むので、同じ上乗せが見込みにも入る。差の効き（AB_GA）は変えない。
export const K_LV_V = 0.46, K_LV_A = 0;
// v65 攻めの難しさ（SHO 2026-12-20。docs/log/2026-12-20_…段A攻めの流れ診断.md）: K_TB=ファーストタッチ平均の一律の引き下げ（0 で従来）・K_PE=地面のパスの散らばりの倍率（1 で従来。passKick と evalPass が同じ式）。
// 水準連動（G>10 の分だけ。両チーム共通。m.lvT・m.lvE が match.js から）: K_LV_T=タッチ平均を G−10 あたり下げる・K_LV_E=パスの散らばりを G−10 あたり増やす割合（0 で無し）。
export const K_TB = 0.5, K_PE = 1.15, K_LV_T = 0.25, K_LV_E = 0;
// v65 速さの上乗せで増える得点を抑える水準連動（G>10 の分だけ。0 で無し）: K_LV_Q=エリア内の質の足切り SHOT_QB を G−10 あたり増やす割合（m.lvQ）・K_LV_G=GK の届く範囲 (m/点。match.js setPlayerAb の rgk)。
export const K_LV_Q = 0.12, K_LV_G = 0.08;
// 最高速度の上乗せは「全力のとき」だけ効かせる（持ち場の動き pc≈0.45〜0.65 まで速くすると巡航が走りすぎて、得点・シュートが膨らむ。測定は docs/design/試合のレベル感.md）。
// 上乗せ B = K_LV_V×(G−10)（疲れの倍率つき）は、走る強さ pc が LV_PC0 を超えた分だけ（pc=1 で全部）足す。B=0 なら vmax×pc と同じ。実行（movePlayers）と AI の見込み（運ぶ速さ）が同じ式を使う。
export const LV_PC0 = 0.95;
export const runCap = (vmax, vmax0, lvB, pc) => { if (lvB === 0) return vmax * pc; const b = lvB * vmax / vmax0; return (vmax - b) * pc + (pc > LV_PC0 ? b * (pc - LV_PC0) / (1 - LV_PC0) : 0); };
export const K_ROLL = 0.5; // ball.js の転がり抵抗と同じ
export const K_WIND = 1; // E3-f: 入力 wind（風 [x, y] m/s）の倍率。0 で風があっても従来と同じ（m.wd が null）
export const K_WET_ROLL = 0.15; // E3-e: 雨（入力 weather=1）の試合の転がり抵抗は K_ROLL×(1−この値)。0 で雨でも従来と同じ。m.kr に入り、実行（stepBall）も AI の見込みも同じ値を使う
export const K_LUNGE = 0.25; // v51: 相手のパスを追って取りに行っている（CHASE）守備の外野手が、足を伸ばして届く範囲の上乗せ (m)。0 で v50 と同じ
export const K_SBLK = 0.8; // v48: 相手のシュートに対して外野手の足・体が届く範囲の倍率（1 で従来。ブロックされる割合 36%→約25%）
export const R_CTRL = 0.8; // 足元のボールに触れられる距離 (m)
export const REACT_BASE = 0.4; // ボールの動きを見て動き出すまでの基本の遅れ (秒)。反応(ANT)が低いと +0.02秒/点

// 静止状態から距離 d を走りきる時間（加速度 acc、最高速度 vmax）
export function timeToCover(d, vmax, acc) {
  if (d <= 0) return 0;
  return d <= (vmax * vmax) / (2 * acc) ? Math.sqrt((2 * d) / acc) : d / vmax + vmax / (2 * acc);
}

// いま初速 v0（向かう向きの成分。0 以上）で走っている選手が、距離 d を走りきる時間。v0=0 なら timeToCover と同じ。走り込んでいる味方へ出すパスの「受け手が着く時間」に使う
export function timeToCoverV(d, v0, vmax, acc) {
  if (d <= 0) return 0;
  if (v0 >= vmax) return d / vmax;
  const dA = (vmax * vmax - v0 * v0) / (2 * acc);
  return d <= dA ? (Math.sqrt(v0 * v0 + 2 * acc * d) - v0) / acc : (vmax - v0) / acc + (d - dA) / vmax;
}

// ボールを持つ価値（その位置から最終的に得点に結びつく見込みの目安）。敵ゴールに近く、中央ほど高い。
// xtA は「前へ進んでいる」ぶんの価値（ゴール前の価値を除いたもの）。decide.js のゴール前の上限（zoneCap）と、撃つときに手放さずに済む価値（SHOT の cash）が使う
export function xtA(fx, fy) {
  const s = c01((fx + HL) / (2 * HL)), c = c01(1 - Math.abs(fy) / 30);
  return (0.004 + 0.045 * s * s) * (0.5 + 0.5 * c);
}
export function xt(fx, fy) {
  const s = c01((fx + HL) / (2 * HL)), s2 = s * s, s4 = s2 * s2;
  const c = c01(1 - Math.abs(fy) / 30);
  // ゴール前の高い価値は「ゴールが見える角度」に比例させる（中央=1、脇やゴールライン際は小さい）。
  // 角度の近似: D2/(D2+fy²)、D2 = ゴールまでの距離² + 12。ゴールライン際を運んで回っても価値が高いままだと、撃たずにパスや運びを選び続けてしまう。
  const dg = HL - fx, D2 = (dg > 0 ? dg * dg : 0) + 12;
  return (0.004 + 0.045 * s2) * (0.5 + 0.5 * c) + 0.35 * s4 * s4 * (D2 / (D2 + fy * fy));
}

// シュートが決まる見込み（プロの水準）。ゴールの両ポストを見込む角 θ から 0.28θ²。
// dx: ゴールラインまでの距離、dy: ゴール中央からの横ずれ
export function xgAt(dx, dy) {
  if (dx < 0.5) dx = 0.5;
  const th = Math.abs(atan2(GOAL_HW - dy, dx) - atan2(-GOAL_HW - dy, dx));
  return 0.28 * th * th;
}

// 地面のパス: 着く時の速さ vA を決めると、初速は vA + K・距離（転がり抵抗の分）。かかる時間は ln(v0/vA)/K。
const arrive = (D) => (D < 4 ? 8.5 : D > 32 ? 13 : 8.5 + 0.15 * D);
export function passV0(D, kr = K_ROLL) { return arrive(D) + kr * D; }
// 点 (x,y) から単位ベクトル (ux,uy) の向きに、ラインの0.5m内側までフィールド内を進める距離
export function rollRoom(x, y, ux, uy) {
  let s = 1e9, s2 = 1e9;
  if (ux > 1e-6) s = (HL - 0.5 - x) / ux; else if (ux < -1e-6) s = (-HL + 0.5 - x) / ux;
  if (uy > 1e-6) s2 = (HW - 0.5 - y) / uy; else if (uy < -1e-6) s2 = (-HW + 0.5 - y) / uy;
  if (s2 < s) s = s2;
  return s > 0 ? s : 0;
}
// room: 狙い点のさきでボールが転がれる距離。着く速さは「止まるまでにラインを割らない」強さ(K_ROLL×room)までに抑える（下限 2.5m/s）
export function groundPass(D, room = 1e9, kr = K_ROLL) {
  const vA = Math.min(arrive(D), Math.max(2.5, kr * room)), v0 = vA + kr * D;
  return { v0, vA, T: log(v0 / vA) / kr };
}

// 浮き球: 打ち出し角を固定して、狙いの距離 D に着地する初速を二分法で求める（空気抵抗つきの簡易シミュレーション）。
const CA = 0.8139, SA = 0.581; // 打ち出し角 約35.5°
let LT = 0;
function lobRange(v) {
  let x = 0, z = BALL_R, vx = v * CA, vz = v * SA, t = 0;
  const h = 0.05;
  for (let s = 0; s < 160; s++) {
    const k = 0.0135 * Math.sqrt(vx * vx + vz * vz);
    vx -= k * vx * h; vz -= (9.80665 + k * vz) * h;
    x += vx * h; z += vz * h; t += h;
    if (z <= BALL_R && vz < 0) break;
  }
  LT = t;
  return x;
}
// 風つき（E3-f）: 蹴る向きを x、その左を y として、風 (wa, wc)（m/s。向きに沿う成分・左向きの成分）を受ける 3 次元の飛び。空気抵抗は ball.js stepBall と同じ「球の速度 − 風」
let LAT = 0;
function lobRangeW(v, psi, wa, wc) {
  const c = cos(psi), s = sin(psi);
  let x = 0, y = 0, z = BALL_R, vx = v * CA * c, vy = v * CA * s, vz = v * SA, t = 0;
  const h = 0.05;
  for (let n = 0; n < 160; n++) {
    const rx = vx - wa, ry = vy - wc, k = 0.0135 * Math.sqrt(rx * rx + ry * ry + vz * vz);
    vx -= k * rx * h; vy -= k * ry * h; vz -= (9.80665 + k * vz) * h;
    x += vx * h; y += vy * h; z += vz * h; t += h;
    if (z <= BALL_R && vz < 0) break;
  }
  LT = t; LAT = y;
  return x;
}
const lobSolve = (D, psi, wa, wc) => { let lo = 8, hi = 45; for (let n = 0; n < 12; n++) { const mid = 0.5 * (lo + hi); if (lobRangeW(mid, psi, wa, wc) < D) lo = mid; else hi = mid; } return 0.5 * (lo + hi); };
// wa・wc: 蹴る向きに沿う風・左向きの風（m/s）。省略（0）は無風で従来と同じ。風があるときは、向かい風で強く・追い風で弱く蹴り、横風で流される分だけ狙いを風上へ回す（psi・rad。蹴る向きに足す）
export function lobPlan(D, wa = 0, wc = 0) {
  if (wa === 0 && wc === 0) {
    let lo = 8, hi = 45;
    for (let n = 0; n < 12; n++) { const mid = 0.5 * (lo + hi); if (lobRange(mid) < D) lo = mid; else hi = mid; }
    const v = 0.5 * (lo + hi);
    lobRange(v);
    return { vh: v * CA, vz: v * SA, T: LT, psi: 0 }; // vh = 水平方向の初速
  }
  let psi = 0;
  for (let it = 0; it < 3; it++) { const v = lobSolve(D, psi, wa, wc); lobRangeW(v, psi, wa, wc); psi -= LAT / D; if (psi > 0.5) psi = 0.5; else if (psi < -0.5) psi = -0.5; }
  const v = lobSolve(D, psi, wa, wc);
  lobRangeW(v, psi, wa, wc);
  return { vh: v * CA, vz: v * SA, T: LT, psi };
}

// 終盤の戦い方（v50）。クロージング: 再開の待ちを延ばす tick・自陣ゴール前のブロックの届く範囲の増え。パワープレー: 前線へ上げる長身CBの人数・上がる距離（m）
export const CL_WAIT = 140, CL_BB = 1.0, CL_BZ = 24, PW_N = 2, PW_UP = 40;

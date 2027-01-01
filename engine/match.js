// 試合エンジン本体。画面に依存しない純粋なJS。Worker でも Node でも動く。
// 状態は2つの型付き配列（F=小数、N=整数）と出来事の記録（log）だけ。保存・復元・比較が簡単になる。
// 時間は固定刻み（20Hz）の整数 tick。乱数は (試合の種, tick, 選手, 用途) から作るので、状態を持たない。
import {
  ENGINE_VERSION, DT, TICK_HZ, NP, HL, HW, GOAL_HW, GOAL_H, BALL_R, PRED_N, PA_D, PA_HW, PEN_X,
  F_PX, F_PY, F_VX, F_VY, F_TX, F_TY, F_PC, F_B, F_R, F_STA, F_LEN, F_LEN_P, F_FACE, F_SCN,
  I, N_CD, N_ACT, N_TGT, N_TMR, N_LEN, N_LEN_P, N_LS, NEVER_SEEN, PHASE, NEXT, EV, ACT, SP, SP_WAIT, GOAL_WAIT, ST, ST_N, dirOf,
} from './consts.js';
import { FORMATIONS, ROLE } from '../data/formations.js';
import { formWithRoles, shapeFormWithRoles } from '../data/roles.js';
import { normRules } from '../data/rules.js';
import { hash4, f4 } from './core/rng.js';
import { AB, NAB, effVec, levelOf } from './abil.js';
import { stepBall, BALL_EV } from './ball.js';
import { think, movePlayers, carryBall, touches, takeControl, takerReady, standSpot, keepOut, GK_R0, GK_R1 } from './brain.js';
import { decide, choiceBuf, CHOICES, PASS_KINDS, SHOT_KINDS, aimPlan, arrZ, choiceFindPass, pressureAt } from './decide.js';
import { tacParams } from './tactic.js';
import { muOf } from './matchup.js';
import { pkOrder, startPK, stepPK } from './pk.js';
import { fatigue, tire, rest, drainK, recoverK } from './stamina.js';
import { setLook, initLook, look, refreshFace, seeAt, senseAt, memOf, fovOf, NEAR_T1 } from './percept.js';
export { staminaOf } from './stamina.js';
import { Digest } from './core/digest.js';
import { clamp, exp } from './core/math.js';
import { K_ROLL, K_WET_ROLL, K_WIND, CL_WAIT, K_CS, K_RD, K_MKL, K_OFL, K_WRK, K_SEP, K_FM_W, K_TR_LF, K_TR_FK, K_TR_PK, K_MD, K_MD_INS, K_MD_BIG, MD_MAX, MD_LATE, LD_R, K_FT_J, K_FT_A, K_FT_D, K_LV_V, K_LV_T, K_LV_E, K_LV_Q, K_LV_G, K_LV_A } from './geom.js';
import { TRAIT_BIT, MAX_TRAITS } from '../data/traits.js';
import { orderCheck, ORDER_DUR } from './order.js';
import { lineBad, followLine, lineEval } from './line.js';
import { statsTick } from './stats.js';
import { extremeTick } from './extreme.js';
import { cue, cueT, CUE, RESC } from './cue.js';
import { goalCredit } from './touchlog.js';
import { buildZones, roleZones } from './zones.js';
import { checkShape, shapeZones } from '../data/shape.js';

// input = { seed, teams: [ { formation, tactics, players: [ { id, ab } x11 ], bench: [ { id, ab } ... ] } x2 ], changes: [], rules }
// players の並びがスロット（0=GK）。ab は能力32個の配列（engine/abil.js の順）。数値なら全能力が同じ値。bench は控え（省略可）。
// tactics はチーム指示（data/tactics.js。各項目 -1〜+1、省略・0 = 標準）。
// rules は大会ごとの規定（data/rules.js。省略 = リーグ戦の90分）。
// changes = [ { t, k, type: 'sub', slot, bench } ... ]: t(tick)以降の最初の中断（ボールが出た・ゴールのあと）かハーフタイムで、
// チームkのスロット slot の選手を bench 番目の控えに替える。規定の人数・回数を超える交代、出場済みの控えは実行されない（記録の最後が 0）。
//   { t, k, type: 'instr', slot, instr }: t(tick)からチームkのスロット slot の個人指示を instr（players[s].instr と同じ形。省略・null = 指示なし）に替える。setInstr が足す。交代で入った選手は、その控えの instr から始まる。
//   { t, k, type: 'tac', tactics }: t(tick)からチームkのチーム指示を tactics に替える（試合中の指示変更）。setTactics が、いまの tick で m.input.changes に足す。
// teams[k].zones = { att: [3局面][10人の升], def: [...] }: そのチームの領域の表を、陣形の表（data/zones.js）の代わりに使う（ゾーン編集用。省略 = 陣形の表）。入力 zones: 0 は従来の持ち場の式。
// teams[k].shape = [[奥行, 横] × 11]（自由なフォーメーション 段1）: 陣形の代わりのベースポジション（GK は [0.03, 0] で固定。data/shape.js の checkShape）。クラスと領域の表は位置から作る（既存の陣形と同じ位置ならその陣形のクラスと手書きの表）。
//   zones があれば表だけ差し替える（位置とクラスは shape から）。省略 = 従来どおり formation。
//   roles・zones10 の roles・試合中の役割の変更（roles・abs）も使える（番号は shape の順番。B2′: 役割はクラスだけを変え、持ち場・表は位置のまま。data/roles.js の shapeFormWithRoles）。
// teams[k].zones10 = { 持ち場番号: {att, zones と同じ形} }（v34）: その持ち場の選手が退場して10人になったときの領域の表（省略 = 陣形の表を、近い味方2人が引き継ぐ形に自動で組み替える）
// 入力は createMatch で複製する（呼び出し側があとで書き換えても、この試合には影響しない）。試合の記録 = 最初の入力 + m.input.changes（指示変更が足されていく）。
// teams[k].setp = { ck, fk, pk: キッカーの持ち場番号（1〜10。省略・0=自動）, ckStyle: 'auto'|'short'|'cross', fkStyle: 'auto'|'short'|'cross'|'shoot' }（v34。セットプレーの設定。省略 = 自動）
// 種類 type の変更を、t の順（同じ t は入力の順）に並べる
function sortedChanges(changes, type, type2 = type) {
  return changes.filter((c) => c.type === type || c.type === type2).map((c, n) => [c, n]).sort((a, b) => a[0].t - b[0].t || a[1] - b[1]).map((a) => a[0]);
}

// 入力の複製（配列・数値配列・オブジェクト。あとから呼び出し側が書き換えても、復元で能力が変わったりしないように）
const CK_STYLES = ['auto', 'short', 'cross'], FK_STYLES = ['auto', 'short', 'cross', 'shoot'];
function setpInput(sp) { // セットプレーの設定を数値にする。不正な値は例外
  const o = [0, 0, 0, 0, 0];
  if (sp === undefined || sp === null) return o;
  const key = ['ck', 'fk', 'pk'];
  for (let q = 0; q < 3; q++) {
    const v = sp[key[q]] === undefined ? 0 : sp[key[q]];
    if (!Number.isInteger(v) || v < 0 || v > 10) throw new Error('setp.' + key[q] + ' は 0（自動）〜10（持ち場番号）');
    o[q] = v;
  }
  const c = CK_STYLES.indexOf(sp.ckStyle === undefined ? 'auto' : sp.ckStyle), f = FK_STYLES.indexOf(sp.fkStyle === undefined ? 'auto' : sp.fkStyle);
  if (c < 0 || f < 0) throw new Error('setp.ckStyle は ' + CK_STYLES.join('/') + '・fkStyle は ' + FK_STYLES.join('/'));
  o[3] = c; o[4] = f;
  return o;
}
function cloneInput(v) {
  if (Array.isArray(v)) return v.map(cloneInput);
  if (ArrayBuffer.isView(v)) return Array.from(v);
  if (v !== null && typeof v === 'object') { const o = {}; for (const key of Object.keys(v)) o[key] = cloneInput(v[key]); return o; }
  return v;
}

const WIND_MAX = 20; // 入力 wind の各成分の上限（m/s）
function windVec(w, sgn) { return w === undefined || K_WIND === 0 || (w[0] === 0 && w[1] === 0) ? null : new Float64Array([sgn * w[0] * K_WIND, sgn * w[1] * K_WIND]); }
export function createMatch(inp) {
  const input = cloneInput(inp);
  if (!input.changes) input.changes = [];
  const pOn = input.percept === undefined || input.percept ? 1 : 0; // 認知（向き・視野・気づき。engine/percept.js）。既定はあり。input.percept = 0 のときだけ、全員が全部見えている従来の動き
  const otOn = input.oneTouch === undefined || input.oneTouch ? 1 : 0; // ワンタッチ（v25。止めずに蹴る）。input.oneTouch = 0 のときだけ外す（比較用）
  const F = new Float64Array(pOn ? F_LEN_P : F_LEN), N = new Int32Array(pOn ? N_LEN_P : N_LEN);
  if (pOn) N.fill(NEVER_SEEN, N_LS);
  const sub = (a, o) => a.subarray(o, o + NP);
  const rules = normRules(input.rules), h = rules.half * 60 * TICK_HZ, e = rules.et * 60 * TICK_HZ;
  const m = {
    input, seed: input.seed | 0, t: 0, log: [], F, N, pOn, otOn, lv: levelOf(input), lvB: K_LV_V * Math.max(0, levelOf(input) - 10), lvT: K_LV_T * Math.max(0, levelOf(input) - 10), lvE: 1 + K_LV_E * Math.max(0, levelOf(input) - 10), lvQ: 1 + K_LV_Q * Math.max(0, levelOf(input) - 10), // lv: 試合の水準 G（入力から決まる値。v65）
    rules, pEnd: [h, 2 * h, 2 * h + e, 2 * h + 2 * e], // 規定と、各区間（前半・後半・延長前半・延長後半）が終わる tick（入力から決まる値）
    px: sub(F, F_PX), py: sub(F, F_PY), vx: sub(F, F_VX), vy: sub(F, F_VY), tx: sub(F, F_TX), ty: sub(F, F_TY), pc: sub(F, F_PC),
    cd: sub(N, N_CD), act: sub(N, N_ACT), tgt: sub(N, N_TGT), tmr: sub(N, N_TMR),
    // 入力から決まる値（状態ではない）
    team: new Uint8Array(NP), slot: new Uint8Array(NP), role: new Uint8Array(NP),
    fd: new Float64Array(NP), fl: new Float64Array(NP), // 持ち場（奥行・横）
    ab: new Float64Array(NP * NAB), vmax: new Float64Array(NP), acc: new Float64Array(NP), rgk: new Float64Array(NP),
    vmax0: new Float64Array(NP), acc0: new Float64Array(NP), sdr: new Float64Array(NP), srec: new Float64Array(NP), // 能力から決まる本来の最高速度・加速度と、スタミナの消耗・回復の倍率（vmax・acc は、そこから疲れ分を引いた今の値）
    cues: null, cueG: null, cueP: null, // 演出キュー（engine/cue.js。状態ではない・既定オフ）
    stats: null, // 試合の統計（engine/stats.js。状態ではない・既定オフ）
    xt: null, // 連携の認定（engine/extreme.js。状態ではない・既定オフ）
    ab0: new Float64Array(NP * NAB), md: new Float64Array(NP), mdOn: false, // 気質（v38）: 能力の元の値・今の気分（毎tick作り直す作業用）・気質の特性を持つ選手がいるか
    trt: new Int32Array(NP), ins: new Float64Array(NP * 4), imp: 0, // 特性のビット・個人指示（stay・shoot・free・mark）・試合の重さ（入力から決まる値。v38）
    foot: new Int8Array(NP), weakF: new Float64Array(NP).fill(1), // 利き足（-1 左・+1 右・0 指定なし）・逆足の精度（入力から決まる値。E3-a）
    inj: new Float64Array(NP).fill(50), injOn: !!rules.injury, // 怪我のしやすさ（選手ごと 0〜100。入力から決まる値。v40）・試合中の怪我を起こすか（rules.injury）
    fam: new Float64Array(NP).fill(1), lk: new Float64Array(NP * NP), lkN: new Float64Array(NP), // 戦術浸透（選手ごと 0〜1。1=従来と同じ）・連携（2人の組ごと -1〜+1。0=従来と同じ）・近くの味方との連携の平均（入力と出場者から決まる値。v38）
    zc: [new Map(), new Map()], zn10: [{}, {}], // 退場者がいるときの領域の表（v34。入力から決まる値）: zc=作った表のしまい場所（退場した持ち場のビットごと）・zn10=入力 zones10 の表（1人退場のとき）
    spk: new Int8Array(10), // セットプレーの設定（v34。チームごとに [コーナーのキッカー, FKのキッカー, PKのキッカー, コーナーのやり方, FKのやり方]。キッカーは持ち場番号 1〜10・0=自動。入力 teams[k].setp から決まる値）
    cx0: new Float64Array(2), ldv: new Float64Array(NP), ldm: new Float64Array(2), // 統率（毎tick作り直す作業用）
     kick: new Uint8Array(2),
    cIn: new Float64Array(NP), cOut: new Float64Array(NP), cInH: new Float64Array(NP), cOutH: new Float64Array(NP), wTurn: new Float64Array(NP), tLag: new Float64Array(NP), sepK: new Float64Array(NP), rdK: new Float64Array(NP), mkL: new Float64Array(NP), ofL: new Float64Array(NP), wrkK: new Float64Array(NP), wrkX: new Float64Array(NP).fill(1), rScan: new Float64Array(NP), fov: new Float64Array(NP), // 認知: 視野の内側・外側の cos、向きを変える速さ、気づくまでの遅れ、気づきの上がる速さ、視野の半角（rad）（能力から決まる）
    fcx: new Float64Array(NP), fcy: new Float64Array(NP), aw: new Float64Array(NP), // 認知: 向きの cos/sin（毎tick作り直す）、判断のたびに作る見えている度合い（作業用）
    tac: [tacParams(input.teams[0].tactics), tacParams(input.teams[1].tactics)], // チーム指示から作った数値（engine/tactic.js）
    mu: [muOf(input.teams[0].tactics, input.teams[1].tactics), muOf(input.teams[1].tactics, input.teams[0].tactics)], // 戦術の相性（matchup.js。指示から決まる値）
    changes: sortedChanges(input.changes, 'sub', 'swap'), // 交代と入れ替え（E2。t の順。入力から決まる値。入れ替えは持ち場の2人が入れ替わるだけで交代の枠は使わない）
    wd: windVec(input.wind, 1), wdD: input.wind === undefined || windVec(input.wind, 1) === null ? null : [windVec(input.wind, -1), windVec(input.wind, 1)], // 風（E3-f。入力 wind=[x, y] m/s × K_WIND。単位と向きは docs/design/weather-input.md。無風・省略は null＝従来と同じ。wdD は攻める向き -1/+1 ごとの、その向きを x とした風）
    weather: input.weather === undefined ? 0 : input.weather | 0, kr: K_ROLL * (1 - (input.weather === 1 ? K_WET_ROLL : 0)), // 天候（E3-e。0 晴れ・1 雨。雨は転がり抵抗が K_WET_ROLL だけ弱い。省略・0 は従来と同じ。kr は実行も見込みも使う転がり抵抗の係数＝入力から決まる値）
    post: input.post === undefined ? 1 : input.post | 0, bh: new Int32Array(2), // ゴールの枠（ポスト・バー）の跳ね返り（v55 B8。入力 post: 0 で従来＝枠は無いものとして扱う、2 は測定用＝当たりを数えるだけ）・当たった数 [ポスト, バー]（計測用。状態ではない）
    abx: new Array(NP).fill(null), // 役割を変えた・入れ替えたときの能力の差し替え（E2。null = 出場者の入力の能力。入力と記録から毎回決まる値）
    tchg: sortedChanges(input.changes, 'tac'), // 試合中の指示変更（t の順。入力から決まる値）
    pchg: sortedChanges(input.changes, 'instr'), // 試合中の個人指示の変更（t の順。入力から決まる値。状態は持たず、m.t とログの交代から毎回決まる）
    ichg: sortedChanges(input.changes, 'injsub'), // 負傷交代の手動の決定（v41。t の順。入力から決まる値）
    zchg: [], // 試合中の領域の表の変更（v39。t の順に、作った表を持つ。入力から決まる値）
    nb: new Int8Array(NP * 3).fill(-1), nw: new Float64Array(NP * 3), // 陣形上の隣（持ち場が近い3人）とその重み
    ord: new Int16Array(NP), done: new Uint8Array(NP), // 追従の計算用（作業用）
    rest: new Int8Array(NP).fill(-1), // 攻撃中に後ろへ残す優先順（CB以外の外野手を持ち場の深い順に 0,1,2…。CB・GK は -1）。リスクの指示で、先頭から何人を残すかが決まる（入力から決まる値）
    // 毎tick作り直す作業用（状態ではない）
    hx: new Float64Array(NP), hy: new Float64Array(NP), icT: new Float64Array(NP), icX: new Float64Array(NP), icY: new Float64Array(NP),
    bpx: new Float64Array(PRED_N + 1), bpy: new Float64Array(PRED_N + 1), bpz: new Float64Array(PRED_N + 1), bpb: new Float64Array(10),
    zn: [null, null], zr: new Float64Array(NP * 4), zw: new Float64Array(3), // ゾーン配置（v21）: 陣形の領域の表（入力 zones が 0 でなく表があるときだけ）・毎tick作り直す各選手の領域（作業用）・局面の混ぜ具合（作業用）
    pa: new Uint8Array(NP), mpi: new Int16Array(128), mpo: new Int16Array(128), mpd: new Float64Array(128), usedO: new Uint8Array(NP),
  };
  for (let i = 0; i < NP; i++) F[F_STA + i] = 1; // 全員が万全で始まる
  for (let k = 0; k < 2; k++) {
    const T = input.teams[k];
    checkLink(T);
    if (T.shape !== undefined) { // 自由なフォーメーション（段1）
      checkShape(T.shape);
    }
    initZones(m, k);
    m.spk.set(setpInput(T.setp), k * 5);
    setupForm(m, k, T.roles);
    for (let s = 0; s < 11; s++) applyPlayerInput(m, k * 11 + s, T.players[s]);
  }
  m.pkOrder = pkOrder(m); // PK戦のキッカー順（出場者の能力から決まる値）
  N[I.SUBT] = N[I.SUBT + 1] = -1; N[I.PAUSET] = -1;
  for (let i = 0; i < NP; i++) N[I.OCC + i] = -1; // 全員が先発
  buildLinks(m);
  for (const t of input.teams) for (const pl of (t.players || []).concat(t.bench || [])) for (const id of (pl.traits || [])) if (MIND_BIT[id]) m.mdOn = true;
  if (input.wind !== undefined && !(Array.isArray(input.wind) && input.wind.length === 2 && input.wind.every((v) => typeof v === 'number' && isFinite(v) && Math.abs(v) <= WIND_MAX))) throw new Error('wind は [x, y]（m/s。各 ±' + WIND_MAX + ' 以内）');
  if (input.weather !== undefined && input.weather !== 0 && input.weather !== 1) throw new Error('weather は 0（晴れ）か 1（雨）');
  if (input.importance !== undefined) { if (!(input.importance >= 0 && input.importance <= 1)) throw new Error('importance（試合の重さ）は 0〜1'); m.imp = input.importance; } // 気質の特性（大舞台に弱い等）が使う予定の入力。いまは持つだけ
  N[I.LAST] = -1;
  N[I.CHGT] = NO_CHG; N[I.POSST] = -1;
  resetTouches(N);
  N[I.HALF] = 1;
  for (const c of m.ichg) if (!(c.k === 0 || c.k === 1) || !Number.isInteger(c.slot) || c.slot < 0 || c.slot > 10 || !Number.isInteger(c.bench) || c.bench < 0) throw new Error('injsub は { t, k, slot, bench }: ' + JSON.stringify(c));
  for (const c of m.pchg) { if (!(c.k === 0 || c.k === 1) || !Number.isInteger(c.slot) || c.slot < 0 || c.slot > 10) throw new Error('instr は { t, k, slot, instr }: ' + JSON.stringify(c)); instrInput(c.instr); }
  for (const c of m.changes) if (c.type === 'swap') swapCheck(c);
  m.zchg = sortedChanges(input.changes, 'zones').map((c) => zoneChange(m, c)); // 領域の表の変更（不正な入力はここで例外）
  m.cchg = sortedChanges(input.changes, 'choice'); // B29: 決定的場面の選択（t の順。入力から決まる値。無ければ decide は分岐に入らない）
  for (const c of m.cchg) choiceCheck(c);
  m.ochg = sortedChanges(input.changes, 'order'); // E4-b: オフザボールの指示（t の順。入力から決まる値。無ければ brain・decide は分岐に入らない）
  for (const c of m.ochg) orderCheck(c);
  m.chs = null; m.hold = null; m.cq = m.cchg.length ? choiceBuf() : null; // 止める設定・いま止まっている場面・種類別の最良（作業用。状態ではない。digest・snapshot の対象外）
  placeKickoff(m, 0);
  return m;
}

// 陣形と役割から決まる値（クラス・持ち場・攻撃中に後ろへ残す順・隣・キックオフで使う選手・外野手の持ち場の平均）をチーム k に作る（E2: 試合中の役割の変更でも呼ぶので、入力と changes から毎回決まる値だけを作る）。
// roles は teams[k].roles と同じ形（省略・標準のままなら陣形そのもの）。
function setupForm(m, k, roles) {
  const T = m.input.teams[k], form = T.shape !== undefined ? shapeFormWithRoles(T.shape, roles) : formWithRoles(T.formation, roles); // 自由なフォーメーション（shape。役割はクラスだけ）／役割の選択（teams[k].roles。省略・標準のままなら陣形・配置そのもの）
  let sx = 0, deepest = -1;
  for (let s = 0; s < 11; s++) {
    const i = k * 11 + s;
    m.team[i] = k; m.slot[i] = s; m.role[i] = form[s][2];
    m.fd[i] = form[s][0]; m.fl[i] = form[s][1];
    m.rest[i] = -1;
    if (s > 0) {
      sx += -HL + form[s][0] * 2 * HL;
      if (form[s][0] > deepest) { deepest = form[s][0]; m.kick[k] = s; } // キックオフで使う、最前線の選手
    }
  }
  m.cx0[k] = sx / 10; // 外野手の持ち場の平均（動的な陣形の基準）
  const back = [];
  for (let s = 1; s < 11; s++) if (form[s][2] !== ROLE.C) back.push(s);
  back.sort((a, b) => form[a][0] - form[b][0] || a - b);
  back.forEach((s, r) => { m.rest[k * 11 + s] = r; });
  for (let s = 1; s < 11; s++) { // 持ち場が近い3人を「隣」にする（近いほど強く影響し合う）
    const i = k * 11 + s, xi = form[s][0] * 2 * HL, yi = form[s][1] * HW * 0.9;
    let c0 = -1, c1 = -1, c2 = -1, d0 = 1e9, d1 = 1e9, d2 = 1e9;
    for (let q = 1; q < 11; q++) {
      if (q === s) continue;
      const dx = form[q][0] * 2 * HL - xi, dy = form[q][1] * HW * 0.9 - yi, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d0) { c2 = c1; d2 = d1; c1 = c0; d1 = d0; c0 = q; d0 = d; }
      else if (d < d1) { c2 = c1; d2 = d1; c1 = q; d1 = d; }
      else if (d < d2) { c2 = q; d2 = d; }
    }
    const cs = [c0, c1, c2], ds = [d0, d1, d2];
    for (let u = 0; u < 3; u++) { m.nb[i * 3 + u] = k * 11 + cs[u]; m.nw[i * 3 + u] = 1 / (1 + (ds[u] * ds[u]) / 196); }
  }
}

// 領域の表（v21・v34）を、入力の最初の状態にする。試合中の表の変更（v39 の changes type:'zones'）は、このあと applyZones が重ねる
function initZones(m, k) {
  const T = m.input.teams[k];
  m.zn[k] = m.input.zones === 0 ? null : buildZones(T.formation, T.zones || (T.shape !== undefined ? shapeZones(T.shape) : roleZones(T.formation, null, T.roles)) || undefined); // 自分の表が無く役割を変えたときは、標準の表＋役割の差分
  m.zn10[k] = {}; m.zc[k].clear();
  if (T.zones10 && m.zn[k]) for (const key of Object.keys(T.zones10)) { // 1人退場（持ち場 key の選手）のときの領域の表（teams[k].zones10 = { '5': {att, def}, ... }。形は zones と同じ。退場者の行は使われない）
    const r = Number(key);
    if (!Number.isInteger(r) || r < 1 || r > 10) throw new Error('zones10 のキーは退場する持ち場番号（1〜10）: ' + key);
    if (T.zones10[key] && T.zones10[key].roles !== undefined) (T.shape !== undefined ? shapeFormWithRoles(T.shape, T.zones10[key].roles) : formWithRoles(T.formation, T.zones10[key].roles)); // 退場したときの役割（E2。不正は例外）
    m.zn10[k][1 << r] = buildZones(T.formation, T.zones10[key]);
  }
}

// 試合中の領域の表の変更（v39）: { t, k, type: 'zones', zones: {att, def}, gone? }。t(tick)からチーム k の表を zones に替える。
// gone（退場した持ち場番号 1〜10）があれば、その選手が退場して10人のときの表（zones10 と同じ。退場者の行は使われない）、なければ11人のときの表。
// 画面側は、退場（EV.CARD の種類 2・3）が出たとき配置編集を開き、決まった表を setZones で渡す。setZones は入力（m.input.changes）に記録する。
function zoneChange(m, c) {
  if (!c || (c.k !== 0 && c.k !== 1)) throw new Error('zones の変更の k は 0 か 1');
  if (c.gone !== undefined && (!Number.isInteger(c.gone) || c.gone < 0 || c.gone > 10)) throw new Error('zones の変更の gone は 0（11人のとき）〜10（退場した持ち場番号）');
  const f = m.input.teams[c.k].formation, sh = m.input.teams[c.k].shape;
  let roles, abs;
  if (c.roles !== undefined && c.roles !== null) { if (sh !== undefined) shapeFormWithRoles(sh, c.roles); else formWithRoles(f, c.roles); roles = cloneInput(c.roles); } // 役割（変更後の全体 { スロット: 役割 }。省略 = そのまま）。不正は例外
  if (c.abs !== undefined && c.abs !== null) { // 新しい役割での能力 { スロット: [能力…] }（その枠の出場者の能力を替える）
    abs = {};
    for (const key of Object.keys(c.abs)) {
      const q = Number(key), a = c.abs[key];
      if (!Number.isInteger(q) || q < 1 || q > 10 || String(q) !== key || !Array.isArray(a) || a.length !== NAB) throw new Error('abs は { スロット番号(1〜10): 能力の配列(' + NAB + '個) }');
      abs[q] = Array.from(a);
    }
  }
  const tab = c.zones === undefined && sh !== undefined ? buildZones(f, shapeZones(sh)) : c.zones === undefined && roles !== undefined ? buildZones(f, roleZones(f, null, roles) || undefined) : buildZones(f, c.zones); // 表を省いて役割だけのときは、標準の表＋役割の差分（不正な表は buildZones が例外にする）
  return { t: c.t, k: c.k, gone: c.gone | 0, tab, roles, abs };
}
export function setZones(m, k, zones, gone = 0, opt = null) { // opt = { roles, abs }（E2。試合中の役割の変更。zones を省く（undefined）と役割の差分の表）
  const ch = { t: m.t, k, type: 'zones', gone };
  if (zones !== undefined) ch.zones = cloneInput(zones);
  if (opt && opt.roles !== undefined) ch.roles = cloneInput(opt.roles);
  if (opt && opt.abs !== undefined) ch.abs = cloneInput(opt.abs);
  const z = zoneChange(m, ch);
  m.input.changes.push(ch);
  let p = m.N[I.ZCHI];
  while (p < m.zchg.length && m.zchg[p].t <= m.t) p++;
  m.zchg.splice(p, 0, z);
  applyZones(m);
}
function applyZones(m) {
  const { N, zchg } = m;
  while (N[I.ZCHI] < zchg.length && zchg[N[I.ZCHI]].t <= m.t) {
    const c = zchg[N[I.ZCHI]++];
    if (c.roles !== undefined) setupForm(m, c.k, c.roles); // 役割を替える（クラス・持ち場・隣など）。領域の表を使わない試合（input.zones = 0）でも効く
    if (c.abs) for (const key of Object.keys(c.abs)) putAbx(m, c.k * 11 + Number(key), c.abs[key]);
    if (!m.zn[c.k]) continue; // 領域の表を使わない試合（input.zones = 0）では効かない
    if (c.gone) m.zn10[c.k][1 << c.gone] = c.tab; else m.zn[c.k] = c.tab;
    m.zc[c.k].clear();
  }
}
// 1人目の退場（持ち場 slot）のとき、入力 zones10[slot].roles があればその役割にする（E2）。表（zones10）と同じ「退場したとき」の入力で、試合中の編集（zones の変更）はこのあとに重なる
function redRoles(m, k, slot) {
  const z = (m.input.teams[k].zones10 || {})[slot];
  if (z && z.roles !== undefined) setupForm(m, k, z.roles);
}
function refreshZones(m) {
  for (let k = 0; k < 2; k++) { initZones(m, k); setupForm(m, k, m.input.teams[k].roles); }
  const n = m.N[I.ZCHI]; m.N[I.ZCHI] = 0;
  const reds = m.log.filter((e) => e[1] === EV.CARD && e[4] >= 2), cnt = [0, 0]; // 退場の記録（同じ tick では領域の表の変更が先）
  let r = 0;
  const redTo = (t) => { while (r < reds.length && reds[r][0] < t) { const e = reds[r++]; if (++cnt[e[2]] === 1) redRoles(m, e[2], e[3] % 11); } };
  while (m.N[I.ZCHI] < n) {
    const c = m.zchg[m.N[I.ZCHI]++]; redTo(c.t); // c.t より前の退場を先に
    if (c.roles !== undefined) setupForm(m, c.k, c.roles);
    if (!m.zn[c.k]) continue;
    if (c.gone) m.zn10[c.k][1 << c.gone] = c.tab; else m.zn[c.k] = c.tab;
  } // 能力（abs）は refreshOccupants が作り直す
  redTo(Infinity);
}
// チーム k の指示を、いまの tick から tactics に替える。入力（m.input.changes）に記録するので、記録を最初の入力と合わせれば再現できる。
// 同じ tick の指示変更は、足した順に効く。
export function setTactics(m, k, tactics) {
  const ch = { t: m.t, k, type: 'tac', tactics: cloneInput(tactics) };
  m.input.changes.push(ch);
  let p = m.N[I.TACI];
  while (p < m.tchg.length && m.tchg[p].t <= m.t) p++; // 入力の順で並べ直したときと同じ位置（同じ t の最後）
  m.tchg.splice(p, 0, ch);
  applyTactics(m);
}

// 時刻が来ている指示変更を効かせる（毎 tick の最初）
function applyTactics(m) {
  const { N, tchg } = m;
  let n = 0;
  while (N[I.TACI] < tchg.length && tchg[N[I.TACI]].t <= m.t) { const c = tchg[N[I.TACI]++]; m.tac[c.k] = tacParams(c.tactics); n++; }
  if (n) refreshMu(m);
}
// 戦術の相性（matchup.js）を、いまの両チームの指示から作り直す
function refreshMu(m) {
  m.mu[0] = muOf(m.tac[0].t, m.tac[1].t); m.mu[1] = muOf(m.tac[1].t, m.tac[0].t);
}

// 状態 N の指示変更の番号に合わせて、チーム指示の数値を作り直す（復元のあとに必要）
function refreshTactics(m) {
  const T = m.input.teams;
  m.tac[0] = tacParams(T[0].tactics); m.tac[1] = tacParams(T[1].tactics);
  for (let u = 0; u < m.N[I.TACI]; u++) m.tac[m.tchg[u].k] = tacParams(m.tchg[u].tactics);
  refreshMu(m);
}

// ボールに触れた選手の記録を空にする（キックオフのとき）
function resetTouches(N) {
  for (let k = 0; k < 2; k++) { N[I.T1 + k] = -1; N[I.T2 + k] = -1; N[I.T1T + k] = NO_CHG; N[I.T2T + k] = NO_CHG; }
}

// 選手 i（チーム内の位置は固定）に、能力 ab の選手を入れる（入力から決まる値を作り直す）
function setPlayerAb(m, i, ab, fam = 1) {
  const v = effVec(ab); // 実効値（能力の効きを寝かせたもの。abil.js）
  m.ab.set(v, i * NAB); m.ab0.set(v, i * NAB);
  m.vmax0[i] = 5.8 + 0.22 * v[AB.SPD] + K_LV_V * Math.max(0, m.lv - 10); // 最高速度 (m/s)。v65: 試合の水準 G が高いほど両チーム共通で速い
  m.acc0[i] = 4 + 0.2 * v[AB.ACC] + K_LV_A * Math.max(0, m.lv - 10); // 加速度 (m/s²)
  m.sdr[i] = drainK(v[AB.STM]); m.srec[i] = recoverK(v[AB.STM]);
  fatigue(m, i); // 疲れ分を引いた今の値（vmax・acc）
  m.rgk[i] = m.slot[i] === 0 ? 1.2 + 0.05 * v[AB.GKR] + K_LV_G * Math.max(0, m.lv - 10) : 0; // GKの届く範囲 (m)。v65: 水準の上乗せ K_LV_G
  m.rdK[i] = clamp(1 + K_RD * ((v[AB.POS] + v[AB.MRK]) / 2 - 10), 0.6, 1.8); // 守備の読み: 相手のパスに足が届く範囲の倍率（パスコースを読んで立つ）
  m.mkL[i] = clamp(1 - K_MKL * (v[AB.MRK] - 10), 0.5, 1.6); // マークの見失いやすさの倍率（マークが上手いほど小さい）
  m.ofL[i] = clamp(1 + K_OFL * (v[AB.OFF] - 10), 0.5, 1.8); // 動き出しが上手い相手ほど、守る側は見失いやすい
  m.fam[i] = fam; // 戦術浸透（v38）
  m.wrkK[i] = clamp(1 + K_WRK * (v[AB.WRK] - 10), 0.7, 1.3) * (1 - K_FM_W * (1 - fam)); // ボールを持たない動きの走りの強さ（運動量）。寄せる・戻る・支える・走り込む。浸透していない選手は弱い
  m.sepK[i] = clamp(1 - K_SEP * (v[AB.OFF] - 10), 0.5, 1.5); // 動き出し: パスを受けるとき、相手から離れて受けられる（圧力の倍率。小さいほど楽）
  if (m.pOn) setLook(m, i); // 視野・向きを変える速さなど（認知）
}

// 選手1人の入力（能力・戦術浸透・特性・個人指示）を作業用の値にする。出場者が替わるたびに呼ぶ（v38）
// players[s].traits = [特性id…]（data/traits.js。0〜4個）／.instr = { stay: 残る-1〜上がる+1, shoot: パス優先-1〜シュート優先+1, free: 位置を守る-1〜自由+1, mark: 相手の持ち場番号 1〜10（0・省略 = 指定なし） }
function applyPlayerInput(m, i, pl) {
  setPlayerAb(m, i, m.abx[i] || pl.ab, famOf(pl)); // abx: 試合中に役割を変えた・入れ替えた枠の能力（E2。無ければ出場者の入力のまま）
  let bits = 0;
  if (pl.traits !== undefined) {
    if (!Array.isArray(pl.traits) || pl.traits.length > MAX_TRAITS) throw new Error('traits は 特性id の配列（最大 ' + MAX_TRAITS + ' 個）');
    for (const id of pl.traits) { if (!TRAIT_BIT[id]) throw new Error('未知の特性: ' + id); bits |= TRAIT_BIT[id]; }
  }
  m.trt[i] = bits;
  if (pl.inj !== undefined && !(pl.inj >= 0 && pl.inj <= 100)) throw new Error('inj は 0〜100（怪我のしやすさ）: ' + pl.inj);
  m.inj[i] = pl.inj === undefined ? 50 : pl.inj;
  // 利き足（E3-a）: foot = -1 左・+1 右（省略・0 = 指定なし = 従来と同じ）。weak = 逆足の精度 0〜1（1 = 利き足と同じ。省略 = 1）。b 段階で蹴りのカーブの向きと精度に使う
  if (pl.foot !== undefined && pl.foot !== -1 && pl.foot !== 0 && pl.foot !== 1) throw new Error('foot は -1（左）・0（指定なし）・1（右）: ' + pl.foot);
  if (pl.weak !== undefined && !(pl.weak >= 0 && pl.weak <= 1)) throw new Error('weak（逆足の精度）は 0〜1: ' + pl.weak);
  m.foot[i] = pl.foot === undefined ? 0 : pl.foot; m.weakF[i] = pl.weak === undefined ? 1 : pl.weak;
  putInstr(m, i, pl.instr);
  const A = i * NAB; // 特性による能力の上乗せ（実効値に足す。判断の見込みと実行が同じ値を使う）
  // 元の値 ab0 にも足す（B106: 消耗・気質は毎tick ab0 から ab を作り直すので、ab だけに足すと LNG の上乗せが消えていた）
  const up = (q, d) => { m.ab[A + q] += d; m.ab0[A + q] += d; };
  if (bits & TRAIT_BIT.long_feed) { up(AB.LNG, K_TR_LF); if (m.slot[i] === 0) up(AB.GKD, K_TR_LF); }
  if (bits & TRAIT_BIT.free_kick) up(AB.SET, K_TR_FK);
}

// 個人指示 { stay, shoot, free, mark } を [stay, shoot, free, mark] の数値にする（省略・null = 0）。不正な値は例外
function instrInput(s) {
  const o = [0, 0, 0, 0];
  if (s === undefined || s === null) return o;
  const key = ['stay', 'shoot', 'free'];
  for (let u = 0; u < 3; u++) { const v = s[key[u]] === undefined ? 0 : s[key[u]]; if (!(v >= -1 && v <= 1)) throw new Error('instr.' + key[u] + ' は -1〜+1: ' + v); o[u] = v; }
  const mk = s.mark === undefined ? 0 : s.mark;
  if (!Number.isInteger(mk) || mk < 0 || mk > 10) throw new Error('instr.mark は 0（なし）〜10（相手の持ち場番号）: ' + mk);
  o[3] = mk;
  return o;
}
function putInstr(m, i, s) { const o = instrInput(s); for (let u = 0; u < 4; u++) m.ins[i * 4 + u] = o[u]; }

// チーム k のスロット slot の個人指示を、いまの tick から instr に替える（試合中の指示変更）。入力（m.input.changes）に記録する。
// 不正な値は例外（状態は変えない）。同じ tick の変更は、足した順に効く。交代で入った選手には引き継がれない。
export function setInstr(m, k, slot, instr) {
  if (!(k === 0 || k === 1) || !Number.isInteger(slot) || slot < 0 || slot > 10) throw new Error('instr のチーム・持ち場の指定が不正です');
  instrInput(instr); // 検査だけ（例外なら何も足さない）
  const ch = { t: m.t, k, type: 'instr', slot, instr: instr === undefined || instr === null ? null : cloneInput(instr) };
  m.input.changes.push(ch);
  let p = 0; while (p < m.pchg.length && m.pchg[p].t <= m.t) p++; // 入力の順で並べ直したときと同じ位置（同じ t の最後）
  m.pchg.splice(p, 0, ch);
  putInstr(m, k * 11 + slot, ch.instr);
}
// この tick が時刻の個人指示の変更を効かせる（毎 tick の最初。同じ値の入れ直しなので、setInstr で入れ済みでも同じ）。交代はこのあとの処理なので、同じ tick の交代が上書きする
function applyInstr(m) {
  const c = m.pchg; for (let u = 0; u < c.length; u++) if (c[u].t === m.t) putInstr(m, c[u].k * 11 + c[u].slot, c[u].instr);
}
// 復元のあとに、いまの tick までの個人指示の変更を作り直す。出場者の入力（refreshOccupants）の上に、その持ち場の最後の交代（ログ）より後の変更だけを順に重ねる
function refreshInstr(m) {
  if (!m.pchg.length) return;
  const last = new Int32Array(NP).fill(-1);
  for (const e of m.log) { if (e[1] === EV.SUB && e[5]) last[e[2] * 11 + e[3]] = e[0]; else if (e[1] === EV.SWAP && e[5]) last[e[2] * 11 + e[3]] = last[e[2] * 11 + e[4]] = e[0]; } // 交代・入れ替えで立つ選手が替わると、個人指示はその選手の入力に戻る
  for (const c of m.pchg) { const i = c.k * 11 + c.slot; if (c.t <= m.t && c.t > last[i]) putInstr(m, i, c.instr); }
}

// 戦術浸透（v38）: players[s].fam・bench[b].fam（0〜1。省略 = 1 = 身についている = 従来と同じ）
function famOf(p) {
  const f = p.fam === undefined ? 1 : p.fam;
  if (!(f >= 0 && f <= 1)) throw new Error('fam（戦術浸透）は 0〜1: ' + f);
  return f;
}
// 連携（v38）: teams[k].link = [[選手idA, 選手idB, 値], …]（値は -1〜+1、0 = 従来と同じ。id は players・bench の id。出ていない選手の組は、出ている間だけ効く）
function buildLinks(m) {
  m.lk.fill(0); m.lkN.fill(0);
  for (let k = 0; k < 2; k++) {
    const T = m.input.teams[k];
    if (!T.link || !T.link.length) continue;
    const idx = new Map();
    for (let s = 0; s < 11; s++) { const i = k * 11 + s, occ = m.N[I.OCC + i]; idx.set(occPlayer(T, s, occ).id, i); }
    for (const e of T.link) {
      const a = idx.get(e[0]), b = idx.get(e[1]);
      if (a === undefined || b === undefined || a === b) continue;
      m.lk[a * NP + b] = m.lk[b * NP + a] = e[2];
    }
    for (let s = 1; s < 11; s++) { const i = k * 11 + s; m.lkN[i] = (m.lk[i * NP + m.nb[i * 3]] + m.lk[i * NP + m.nb[i * 3 + 1]] + m.lk[i * NP + m.nb[i * 3 + 2]]) / 3; } // 持ち場が近い3人との連携の平均
  }
}
function checkLink(T) {
  if (T.link === undefined) return;
  const ids = new Set([...T.players, ...(T.bench || [])].map((p) => p.id));
  if (!Array.isArray(T.link)) throw new Error('link は [[idA, idB, 値], …]');
  for (const e of T.link) if (!Array.isArray(e) || e.length !== 3 || !ids.has(e[0]) || !ids.has(e[1]) || e[0] === e[1] || !(e[2] >= -1 && e[2] <= 1)) throw new Error('link の要素は [players・bench の id, 別の id, -1〜+1]: ' + JSON.stringify(e));
}

// 枠 i の能力を ab に替える（試合中の役割の変更・入れ替え。E2）。個人指示は出場者の入力で上書きされないよう、そのまま残す
function putAbx(m, i, ab) {
  m.abx[i] = ab;
  const T = m.input.teams[m.team[i]], occ = m.N[I.OCC + i], keep = m.ins.slice(i * 4, i * 4 + 4);
  applyPlayerInput(m, i, occPlayer(T, m.slot[i], occ));
  m.ins.set(keep, i * 4);
}
// 出場者の入力（OCC: -1 = 自分の持ち場の先発・0以上 = 控え・-2 以下 = 別の持ち場の先発 j（-2-j。入れ替えのあと。E2））
function occPlayer(T, s, occ) { return occ >= 0 ? T.bench[occ] : T.players[occ === -1 ? s : -2 - occ]; }
const occStarter = (occ, s) => occ >= 0 ? -1 : occ === -1 ? s : -2 - occ; // 先発の持ち場番号（控えは -1）
const occOf = (j, s) => j === s ? -1 : -2 - j; // 持ち場 s に立つ先発 j の符号
// 復元のあとに、能力の差し替え（abx）を作り直す。差し替えは「zones の変更の abs」と「入れ替えの ab」で入り、その枠の次の交代・入れ替えで消える。
// 出来事の順（同じ tick では zones の変更が先）に重ねる。変更の数は m.zchg の ZCHI 未満・m.changes の SUBI 未満（記録の SUB・SWAP と1対1）
function rebuildAbx(m) {
  m.abx.fill(null);
  const ev = [];
  for (let u = 0; u < m.N[I.ZCHI]; u++) { const c = m.zchg[u]; if (c.abs) for (const key of Object.keys(c.abs)) ev.push([c.t, 0, c.k * 11 + Number(key), c.abs[key]]); }
  let sw = 0; const swaps = []; for (let u = 0; u < m.N[I.SUBI]; u++) if (m.changes[u].type === 'swap') swaps.push(m.changes[u]);
  for (const e of m.log) {
    if (e[1] === EV.SUB && e[5]) ev.push([e[0], 1, e[2] * 11 + e[3], null]);
    else if (e[1] === EV.SWAP) { const c = swaps[sw++]; if (e[5]) { const ab = c.ab || []; ev.push([e[0], 1, e[2] * 11 + e[3], ab[0] ? Array.from(ab[0]) : null], [e[0], 1, e[2] * 11 + e[4], ab[1] ? Array.from(ab[1]) : null]); } }
  }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); // 安定ソート（同じ時刻・同じ種類は入れた順）
  for (const e of ev) m.abx[e[2]] = e[3];
}

// 状態 N の出場者（OCC）に合わせて、能力などの入力から決まる値を作り直す（復元のあとに必要）
function refreshOccupants(m) {
  const T = m.input.teams;
  rebuildAbx(m);
  for (let i = 0; i < NP; i++) {
    const occ = m.N[I.OCC + i], k = m.team[i], s = m.slot[i];
    applyPlayerInput(m, i, occPlayer(T[k], s, occ));
  }
  buildLinks(m);
  m.pkOrder = pkOrder(m);
}

// 中断（ボールが出た・ゴールのあと）かハーフタイム（brk）に、時刻が来ている交代を実行する。
// 人数は規定の subs 人まで、機会は subTimes 回まで（中断ごとに1回と数える。ハーフタイム・延長前は数えない）。延長ではそれぞれ +1。
function applySubs(m, brk) {
  const { N, changes, rules } = m, inEt = N[I.HALF] >= 3;
  while (N[I.SUBI] < changes.length && changes[N[I.SUBI]].t <= m.t) {
    const ch = changes[N[I.SUBI]++], k = ch.k, s = ch.slot, b = ch.bench, bench = (m.input.teams[k] || {}).bench;
    if (ch.type === 'swap') { m.log.push([m.t, EV.SWAP, k, ch.a, ch.b, swapPlayers(m, k, ch.a, ch.b, ch.ab) ? 1 : 0]); continue; } // 入れ替え（E2）: 交代の枠・機会は使わない
    let ok = 0;
    if ((k === 0 || k === 1) && bench && b >= 0 && b < bench.length && s >= 0 && s < 11 && !((N[I.BUSED + k] >> b) & 1) && N[I.CARD + k * 11 + s] !== 2) { // 退場した選手の席には入れない（v31）
      const newOcc = !brk && N[I.SUBT + k] !== N[I.PAUSET];
      if (N[I.SUBN + k] < rules.subs + (inEt ? 1 : 0) && (!newOcc || N[I.SUBO + k] < rules.subTimes + (inEt ? 1 : 0))) {
        ok = 1;
        N[I.SUBN + k]++;
        if (newOcc) { N[I.SUBO + k]++; N[I.SUBT + k] = N[I.PAUSET]; }
        putSub(m, k, s, b);
      }
    }
    m.log.push([m.t, EV.SUB, k, s, b, ok]);
  }
}

// 入れ替え（E2。changes の { t, k, type:'swap', a, b, ab? }。a・b は持ち場番号 1〜10）。持ち場（役割・領域・指示）はそのままで、立っている選手だけが入れ替わる。
// 中断（交代と同じ機会）に行う。できないとき（GK・同じ持ち場・退場者・離脱の怪我・倒れている）は 0 を返して何も変えない。
// 選手に付く状態（位置・速度・向き・気づき・体力・警告・怪我・倒れ・触れない待ち・視野の記憶）は選手について行く。入れ替わった2人は、いまの場所から新しい持ち場へ歩いて向かう。
// ab = [新しく a に立つ選手の能力, 新しく b に立つ選手の能力]（新しい役割での能力。省略 = その選手の入力のまま）
function swapPlayers(m, k, a, b, ab) {
  const { N, F } = m, ia = k * 11 + a, ib = k * 11 + b;
  if (!(a >= 1 && a <= 10 && b >= 1 && b <= 10 && a !== b)) return false;
  for (const i of [ia, ib]) if (N[I.CARD + i] === 2 || (N[I.HURT + i] & 3) >= 2 || N[I.DOWN + i] > m.t) return false;
  const T = m.input.teams[k], oa = N[I.OCC + ia], ob = N[I.OCC + ib], sa = occStarter(oa, a), sb = occStarter(ob, b);
  N[I.OCC + ia] = ob >= 0 ? ob : occOf(sb, a); N[I.OCC + ib] = oa >= 0 ? oa : occOf(sa, b);
  const fs = [F_PX, F_PY, F_VX, F_VY, F_STA]; if (m.pOn) fs.push(F_FACE, F_SCN);
  for (const o of fs) { const x = F[o + ia]; F[o + ia] = F[o + ib]; F[o + ib] = x; }
  for (const o of [I.CARD, I.HURT, I.DOWN, I.STUM, I.BCD, N_CD]) { const x = N[o + ia]; N[o + ia] = N[o + ib]; N[o + ib] = x; }
  const sw = (v) => v === ia ? ib : v === ib ? ia : v; // 人を指す値の付け替え
  N[I.LAST] = sw(N[I.LAST]); N[I.OWN] = sw(N[I.OWN]); N[I.RECV] = sw(N[I.RECV]); N[I.TAKER] = sw(N[I.TAKER]);
  for (let q = 0; q < 2; q++) { N[I.T1 + q] = sw(N[I.T1 + q]); N[I.T2 + q] = sw(N[I.T2 + q]); }
  if (m.pOn) { // 味方を最後に見た tick の記憶（行・列とも）
    for (let j = 0; j < NP; j++) { let o = N_LS + ia * NP + j, p = N_LS + ib * NP + j, x = N[o]; N[o] = N[p]; N[p] = x; }
    for (let j = 0; j < NP; j++) { let o = N_LS + j * NP + ia, p = N_LS + j * NP + ib, x = N[o]; N[o] = N[p]; N[p] = x; }
  }
  m.abx[ia] = ab && ab[0] ? Array.from(ab[0]) : null; m.abx[ib] = ab && ab[1] ? Array.from(ab[1]) : null;
  applyPlayerInput(m, ia, occPlayer(T, a, N[I.OCC + ia])); applyPlayerInput(m, ib, occPlayer(T, b, N[I.OCC + ib]));
  buildLinks(m); m.pkOrder = pkOrder(m);
  return true;
}
// 入れ替えの予約（試合中）。入力（m.input.changes）に記録する。実行は次の中断。ab は swapPlayers を見る
export function setSwap(m, k, a, b, ab) {
  const ch = { t: m.t, k, type: 'swap', a, b };
  if (ab !== undefined && ab !== null) ch.ab = cloneInput(ab);
  swapCheck(ch);
  m.input.changes.push(ch);
  let p = 0; while (p < m.changes.length && m.changes[p].t <= m.t) p++; // 入力の順で並べ直したときと同じ位置（同じ t の最後）
  m.changes.splice(p, 0, ch);
}
function swapCheck(c) {
  if (!(c.k === 0 || c.k === 1) || !Number.isInteger(c.a) || !Number.isInteger(c.b) || c.a < 0 || c.a > 10 || c.b < 0 || c.b > 10 || c.a === c.b) throw new Error('swap は { t, k, a, b }（持ち場 0〜10・a ≠ b）: ' + JSON.stringify(c));
  if (c.ab !== undefined && c.ab !== null && (!Array.isArray(c.ab) || c.ab.length !== 2 || c.ab.some((x) => x !== null && (!Array.isArray(x) || x.length !== NAB)))) throw new Error('swap の ab は [能力の配列 または null, 同] （' + NAB + '個）');
}

// 控え b を、チーム k の持ち場 s に入れる。入った選手は警告なし・万全・怪我なし（出場者が替わると、能力・特性・組の値も替わる）
function putSub(m, k, s, b) {
  const N = m.N, i = k * 11 + s;
  N[I.BUSED + k] |= 1 << b; N[I.OCC + i] = b; N[I.CARD + i] = 0; N[I.HURT + i] = 0; N[I.DOWN + i] = 0; N[I.STUM + i] = 0; N[I.BCD + i] = 0;
  m.F[F_STA + i] = 1; m.abx[i] = null;
  applyPlayerInput(m, i, m.input.teams[k].bench[b]);
  buildLinks(m);
}

// ---- 倒れている選手・試合中の怪我（v40） ----
// ファウルを受けた選手は FALL_T0 + FALL_TS×反則の重さ tick（約2.5〜5.7秒）倒れ、その間は動けず・蹴れない（再開は全員が立ち上がってから）。
// rules.injury のとき、怪我が起きる: ①ファウルを受けた選手（INJ_FOUL×怪我のしやすさ×疲れ×反則の重さ）②ボールが切れたとき、前の判定からの時間ぶん、全員に（疲れていて怪我のしやすい選手ほど）。
// 種類は 打撲（試合を続ける）・捻挫・肉離れ（離脱）。倒れる時間は 打撲 8〜14秒・離脱 20〜30秒。離脱は、倒れている時間が終わったら控えと交代（枠を1つ使う。同じ位置の控えを選ぶ・枠が尽きたら10人）。
const FALL_T0 = 50, FALL_TS = 16;
const INJ_FOUL = 0.009, INJ_FOUL_S = 0.5, INJ_FT = 1.5, INJ_RATE = 3.5e-8, INJ_FT2 = 4; // INJ_RATE: 1人1tickあたり（標準の怪我のしやすさ・疲れなし）
// 控え b を、チーム k の持ち場 s の負傷交代に使えるか（出場済み・予定の交代で使う控えは不可。GKの席はGK向きの控えだけ・外野手の席は外野手向きの控えだけ）
function benchFits(m, k, s, b) {
  const N = m.N, ab = m.input.teams[k].bench[b].ab;
  if ((N[I.BUSED + k] >> b) & 1) return false;
  for (let q = N[I.SUBI]; q < m.changes.length; q++) if (m.changes[q].k === k && m.changes[q].bench === b) return false; // 予定の交代で使う控えは避ける
  let mean = 0; for (let a = 0; a <= AB.BAL; a++) mean += ab[a]; mean /= AB.BAL + 1;
  return (s === 0) === (ab[AB.GKR] > mean); // GK向きの控え
}
function pickInjSub(m, k, s) {
  const N = m.N, T = m.input.teams[k], bench = T.bench, inEt = N[I.HALF] >= 3;
  if (!bench || N[I.SUBN + k] >= m.rules.subs + (inEt ? 1 : 0)) return -1;
  const occ = N[I.OCC + k * 11 + s], cur = occPlayer(T, s, occ).ab;
  let best = -1, bs = 1e18;
  for (let b = 0; b < bench.length; b++) {
    if (!benchFits(m, k, s, b)) continue;
    const ab = bench[b].ab;
    let sc = 0;
    if (s === 0) sc = -(ab[AB.GKR] + ab[AB.GKH]); else for (let a = 0; a <= AB.BAL; a++) sc += Math.abs(ab[a] - cur[a]);
    if (sc < bs) { bs = sc; best = b; }
  }
  return best;
}
// 選手 i に怪我が起きた。kind 1=打撲 2=捻挫 3=肉離れ（2・3 は離脱。交代できる控え（GKはGKの控え）がいないGKは打撲どまり）
function hurt(m, i, kind) {
  const { N, t, seed } = m, k = m.team[i], s = m.slot[i];
  if (kind >= 2 && s === 0 && pickInjSub(m, k, 0) < 0) kind = 1;
  const out = kind >= 2 ? 1 : 0, dur = out ? 400 + ((hash4(seed, t, i, 849) >>> 0) % 200) : 160 + ((hash4(seed, t, i, 849) >>> 0) % 120);
  N[I.HURT + i] = kind; N[I.DOWN + i] = t + dur;
  if (N[I.PHASE] === PHASE.PAUSE && N[I.TIMER] < dur + 20) N[I.TIMER] = dur + 20;
  m.log.push([t, EV.INJURY, k, i, kind, out]);
}
const injKind = (m, i, sev) => { const u = f4(m.seed, m.t, i, 848); return u < 0.70 - 0.06 * sev ? 1 : u < 0.94 - 0.03 * sev ? 2 : 3; };
const canHurt = (m, i) => m.N[I.HURT + i] === 0 && m.N[I.CARD + i] !== 2;
// ボールが切れたとき（pause）: 前の判定からの時間ぶん、全員に怪我の判定
function injuryCheck(m) {
  const { N, t, seed } = m, dt = t - N[I.INJT];
  N[I.INJT] = t;
  if (dt <= 0) return;
  for (let i = 0; i < NP; i++) {
    if (!canHurt(m, i)) continue;
    const d = 1 - m.F[F_STA + i], p = INJ_RATE * dt * (0.5 + m.inj[i] / 100) * (1 + INJ_FT2 * d * d);
    if (f4(seed, t, i, 847) < p) hurt(m, i, injKind(m, i, 0));
  }
}
// 倒れている間の処理（pause の間、毎tick）: 離脱する選手は、倒れている時間が終わったら控えと交代（なければ10人）
function injuryTick(m) {
  const { N, t } = m;
  for (let i = 0; i < NP; i++) {
    const h0 = N[I.HURT + i], h = h0 & 7;
    if (h < 2 || h > 3 || N[I.DOWN + i] > t) continue;
    const k = m.team[i], s = m.slot[i], cb = (h0 >> 3) - 1; // cb: 手動で決めた控え（なければ -1。決めた控えが使えなくなっていたら自動）
    const b = cb >= 0 && injSubMsg(m, k, s, cb) === '' ? cb : pickInjSub(m, k, s);
    if (b >= 0) { N[I.SUBN + k]++; putSub(m, k, s, b); m.log.push([t, EV.SUB, k, s, b, 1, 1]); }
    else { N[I.HURT + i] = h + 4; N[I.CARD + i] = 2; m.log.push([t, EV.INJURY, k, i, h, 2]); } // 10人で戦う（退場と同じ扱い）
    const sp = N[I.SETP];
    if (sp !== SP.NONE && N[I.TAKER] === i) N[I.TAKER] = pickTaker(m, sp, N[I.RTEAM], m.F[F_R], m.F[F_R + 1]); // 蹴る人が替わった
  }
}
// ---- 負傷離脱の交代を手動で決める（v41） ----
// 離脱が決まって倒れている間（交代が確定する前）に、入れる控えを外から決められる。何も決めなければ従来どおり自動（pickInjSub）。
// 選んだ控えは N[I.HURT+選手] の上位ビット（(控え+1)<<3）に持つ（状態の大きさは変えない）。交代そのものは倒れている時間が終わってから、自動のときと同じ処理（枠を1つ使う・記録も同じ）。
// 入力の記録は changes の { t, k, type:'injsub', slot, bench }。t の tick の最初に効く（通しの再生・保存→復元でも同じ）。そのときに使えない指定は無視する（記録は検査を通ったものだけ）。
function injSubMsg(m, k, s, b) { // 使えなければ理由、使えれば ''
  const N = m.N, bench = (m.input.teams[k] || {}).bench, inEt = N[I.HALF] >= 3;
  if (!bench || !Number.isInteger(b) || b < 0 || b >= bench.length) return '控えの指定が不正です';
  if (N[I.SUBN + k] >= m.rules.subs + (inEt ? 1 : 0)) return '交代の人数の枠がありません';
  if ((N[I.BUSED + k] >> b) & 1) return 'その控えは出場済みです';
  if (!benchFits(m, k, s, b)) return s === 0 ? '予定の交代で使う控え、またはGK向きでない控えです' : '予定の交代で使う控え、またはGK向きの控えです';
  return '';
}
export function injurySubCheck(m, k, slot, bench) {
  if (!(k === 0 || k === 1) || !Number.isInteger(slot) || slot < 0 || slot > 10) return 'チームか持ち場の指定が不正です';
  const i = k * 11 + slot, h = m.N[I.HURT + i] & 7;
  if (!(h === 2 || h === 3) || m.N[I.DOWN + i] <= m.t) return 'その選手は負傷離脱の交代待ちではありません';
  return injSubMsg(m, k, slot, bench);
}
function applyInjSub(m, c) {
  if (injurySubCheck(m, c.k, c.slot, c.bench) !== '') return;
  const i = c.k * 11 + c.slot; m.N[I.HURT + i] = (m.N[I.HURT + i] & 7) | ((c.bench + 1) << 3);
}
// いまの tick に、負傷離脱で倒れているチーム k の持ち場 slot の選手の交代を、控え bench に決める。使えなければ例外（状態は変えない）。決め直しは最後のものが効く。
export function setInjurySub(m, k, slot, bench) {
  const msg = injurySubCheck(m, k, slot, bench);
  if (msg) throw new Error(msg);
  const ch = { t: m.t, k, slot, bench, type: 'injsub' };
  m.input.changes.push(ch);
  let p = 0; while (p < m.ichg.length && m.ichg[p].t <= m.t) p++;
  m.ichg.splice(p, 0, ch);
  applyInjSub(m, ch);
}
const anyDown = (m) => { for (let i = 0; i < NP; i++) if (m.N[I.DOWN + i] > m.t) return true; return false; };

const NO_CHG = -1000000; // 切り替えの窓がない（直近に奪い合いがない）印

function placeKickoff(m, kteam) {
  const { F, N, px, py, vx, vy, tx, ty, pc, team, fd, fl, cd, act, tgt, tmr } = m;
  resetTouches(N);
  for (let i = 0; i < NP; i++) {
    const dir = dirOf(N, team[i]), d = Math.min(fd[i], 0.47);
    px[i] = tx[i] = dir * (d * 2 * HL - HL);
    py[i] = ty[i] = fl[i] * HW * 0.9 * dir;
    vx[i] = vy[i] = 0; cd[i] = 0; act[i] = ACT.HOME; tgt[i] = -1; tmr[i] = 0; pc[i] = 0.6;
  }
  const f = kteam * 11 + m.kick[kteam], dk = dirOf(N, kteam); // キックオフ側の最前線の選手をボールの後ろに置く
  px[f] = tx[f] = -dk * 0.5;
  py[f] = ty[f] = 0;
  F[F_B] = F[F_B + 1] = F[F_B + 3] = F[F_B + 4] = F[F_B + 5] = F[F_B + 6] = F[F_B + 7] = F[F_B + 8] = F[F_B + 9] = 0;
  F[F_B + 2] = BALL_R;
  N[I.LOCK] = 40; N[I.LOCKT] = kteam; N[I.PHASE] = PHASE.LIVE;
  N[I.OWN] = -1; N[I.RECV] = -1; N[I.PASSK] = -1; N[I.SHOTK] = -1; N[I.POSS] = kteam; N[I.KICKT] = m.t; N[I.SETP] = SP.NONE; N[I.CHGT] = NO_CHG; N[I.POSST] = -1;
  if (m.pOn) initLook(m); // 全員がボールのほうを向く
}

function pause(m, ticks, next, rteam) {
  const N = m.N;
  N[I.PHASE] = PHASE.PAUSE; N[I.TIMER] = ticks; N[I.NEXT] = next; N[I.RTEAM] = rteam;
  N[I.OWN] = -1; N[I.RECV] = -1; N[I.PASSK] = -1; N[I.SHOTK] = -1; N[I.POSS] = rteam; N[I.SETP] = SP.NONE;
  if (next === NEXT.RESTART && rteam >= 0 && m.tac[rteam].late === 1) { N[I.TIMER] += CL_WAIT; N[I.WASTE] += CL_WAIT; if (N[I.STOPT] > 0) N[I.STOPT] += CL_WAIT; } // クロージング: 再開を遅らせる（時間稼ぎ。延びた分は追加時間へ）
  N[I.PAUSET] = m.t; N[I.CHGT] = NO_CHG; N[I.POSST] = -1; N[I.OFFM] = 0; N[I.OFFP] = 0; N[I.FOULP] = 0; N[I.FOULV] = 0;
  applySubs(m, false);
  if (m.injOn) injuryCheck(m);
}

function resume(m) {
  const { F, N } = m;
  if (N[I.NEXT] === NEXT.KICKOFF) { placeKickoff(m, N[I.RTEAM]); return; }
  F[F_B] = F[F_B + 6] = F[F_R];
  F[F_B + 1] = F[F_B + 7] = F[F_R + 1];
  F[F_B + 2] = BALL_R;
  F[F_B + 3] = F[F_B + 4] = F[F_B + 5] = F[F_B + 8] = F[F_B + 9] = 0;
  N[I.LOCK] = 30; N[I.LOCKT] = N[I.RTEAM]; N[I.PHASE] = PHASE.LIVE; N[I.KICKT] = m.t;
  const sp = N[I.SETP];
  if (sp > 0) { // 再開: 相手を規定の距離の外へ出し、蹴る選手がボールを持つ（蹴るまでボールは動かない）
    const { px, py, vx, vy, team } = m, tk = N[I.TAKER], rx = F[F_R], ry = F[F_R + 1];
    const gkD = (1 - team[tk]) * 11;
    for (let i = 0; i < NP; i++) {
      if (sp === SP.PEN ? (i === tk || i === gkD) : team[i] === team[tk]) continue; // ペナルティは、蹴る人と守るGK以外の全員が離れる
      const o = keepOut(sp, px[i], py[i], rx, ry);
      if (o) { px[i] = o[0]; py[i] = o[1]; vx[i] = vy[i] = 0; }
    }
    if (!takerReady(m)) { const st = standSpot(sp, rx, ry, dirOf(N, team[tk])); px[tk] = st[0]; py[tk] = st[1]; vx[tk] = vy[tk] = 0; }
    m.log.push([m.t, EV.RESTART, sp, tk]);
    takeControl(m, tk);
  }
}

// 再開で蹴る選手: ゴールキックはGK、コーナーは蹴る能力（クロス・セットプレー）が高くて近い選手、スローインは一番近い選手
function pickTaker(m, type, rteam, rx, ry) {
  const { px, py, ab } = m, j0 = rteam * 11;
  if (type === SP.GKICK) return j0;
  const pre = m.spk[rteam * 5 + (type === SP.CORNER ? 0 : type === SP.PEN ? 2 : 1)]; // 設定したキッカー（v34。コーナー・PK・フリーキック〔直接・間接〕。スローインは対象外）
  if (pre > 0 && type !== SP.THROW && m.N[I.CARD + j0 + pre] !== 2) return j0 + pre; // 退場した選手なら自動
  let best = j0 + 1, bs = -1e9;
  for (let s = 1; s < 11; s++) {
    const i = j0 + s, dx = px[i] - rx, dy = py[i] - ry, d = Math.sqrt(dx * dx + dy * dy);
    if (m.N[I.CARD + i] === 2) continue; // 退場した選手は蹴れない（v31）
    const A = i * NAB;
    const sc = type === SP.CORNER ? ab[A + AB.CRS] + 0.5 * ab[A + AB.SET] - 0.08 * d
      : type === SP.DFK ? ab[A + AB.SET] + 0.5 * ab[A + AB.SHT] + 0.3 * ab[A + AB.PAS] - 0.04 * d // 直接フリーキック: セットプレー・シュート・パスの能力が高い選手（遠すぎない）
      : type === SP.PEN ? ab[A + AB.SHT] + 0.3 * ab[A + AB.SET] + 0.2 * ab[A + AB.CMP] + ((m.trt[i] & TRAIT_BIT.pk_master) ? K_TR_PK : 0) // ペナルティ: 決める力（PK職人は優先）
      : (type === SP.THROW && (m.trt[i] & TRAIT_BIT.long_throw) && d < 45 && rx * dirOf(m.N, rteam) > HL - 38) ? 1e3 - d // ロングスロー: 敵陣では、この特性の選手が投げる
      : -d;
    if (sc > bs) { bs = sc; best = i; }
  }
  return best;
}

// オフサイドの反則（v28）: 蹴られた瞬間にオフサイドの位置にいた選手が最初に触れた。相手の間接フリーキックを、その選手がいた場所から
function callOffside(m) {
  const { N, F } = m, p = N[I.OFFP] - 1, k = m.team[p], rteam = 1 - k;
  N[I.OFFP] = 0;
  const rx = clamp(N[I.OFFX + p] / 100, -HL + 0.3, HL - 0.3), ry = clamp(N[I.OFFY + p] / 100, -HW + 0.3, HW - 0.3);
  m.log.push([m.t, EV.OFFSIDE, k, p, Math.round(rx * 10) / 10, Math.round(ry * 10) / 10]);
  F[F_R] = rx; F[F_R + 1] = ry;
  pause(m, SP_WAIT[SP.FK], NEXT.RESTART, rteam);
  N[I.SETP] = SP.FK; N[I.TAKER] = pickTaker(m, SP.FK, rteam, rx, ry);
  N[I.ST + k * ST_N + ST.OFFS]++; N[I.ST + rteam * ST_N + ST.FK]++;
}

// ファウル（v29）: 奪いに行った選手が相手を倒した。相手の直接フリーキック（受けた選手の位置から）。守るゴール前なら ペナルティキック
function callFoul(m) {
  const { N, F, px, py } = m, j = N[I.FOULP] - 1, o = N[I.FOULV] - 1, kj = m.team[j], rteam = 1 - kj, dr = dirOf(N, rteam);
  N[I.FOULP] = 0; N[I.FOULV] = 0;
  let rx = clamp(px[o], -HL + 0.3, HL - 0.3), ry = clamp(py[o], -HW + 0.3, HW - 0.3), type = SP.DFK;
  const pk = rx * dr > HL - PA_D && Math.abs(ry) < PA_HW;
  if (pk) { type = SP.PEN; rx = dr * (HL - PEN_X); ry = 0; }
  m.log.push([m.t, EV.FOUL, kj, j, o, Math.round(rx * 10) / 10, Math.round(ry * 10) / 10, pk ? 1 : 0]);
  F[F_R] = rx; F[F_R + 1] = ry;
  pause(m, SP_WAIT[type], NEXT.RESTART, rteam);
  N[I.SETP] = type; N[I.TAKER] = pickTaker(m, type, rteam, rx, ry);
  N[I.ST + kj * ST_N + ST.FOUL]++; N[I.ST + rteam * ST_N + ST.FK]++;
  if (pk) N[I.ST + rteam * ST_N + ST.PEN]++;
  giveCard(m, j, o, kj, pk);
  const sev = N[I.FOULS] / 100; // 倒れる（受けた選手は数秒動けない）。怪我が起きることがある
  const dn = FALL_T0 + Math.round(FALL_TS * sev);
  if (N[I.CARD + o] !== 2 && N[I.DOWN + o] < m.t + dn) N[I.DOWN + o] = m.t + dn;
  if (m.injOn && canHurt(m, o) && f4(m.seed, m.t, o, 846) < INJ_FOUL * (0.5 + m.inj[o] / 100) * (1 + INJ_FOUL_S * sev) * (1 + INJ_FT * (1 - m.F[F_STA + o]))) hurt(m, o, injKind(m, o, sev));
}

// カード（v31）。反則のあとに審判が決める: 決定機の阻止（DOGSO。相手ゴールまで 32m 以内で、ゴール側に守備の外野手がいない）は退場になりやすい（ペナルティエリア内は、ボールを狙っていたことが多く警告）。
// そのほかは、かわされた幅（反則の重さ）・荒さ（AGG）・カウンターを止めた反則で警告。2枚目の警告は退場。ゴールキーパーは退場にしない（代わりのGKがいないため。警告まで）。
// 退場した選手は N[I.CARD+i]=2。stepMatch の最後に parkGone が場外へ置き続け、判断の候補・交代・PK戦のキッカーから外れる（10人で戦う）
const CARD_Y0 = 0.04, CARD_YS = 0.04, CARD_YA = 0.02, CARD_YC = 0.04, CARD_RS = 0.0004, CARD_DOGSO = 0.05, CARD_DOGSO_PK = 0.03, CARD_Y2 = 0.5, CARD_DZ = 26, CARD_DY = 22, CARD_DS = 2.5;
function giveCard(m, j, o, kj, pk) {
  const { N, px, py, ab, seed, t } = m, da = dirOf(N, 1 - kj), sev = N[I.FOULS] / 100, j0 = kj * 11;
  const agg = ab[j * NAB + AB.AGG] - 10, ox = px[o] * da, oy = py[o];
  let n = 0; // ゴール側にいる守備の外野手（反則者を除く）
  for (let q = 1; q < 11; q++) { const d = j0 + q; if (d !== j && N[I.CARD + d] !== 2 && px[d] * da > ox && Math.abs(py[d] - oy) < 15) n++; }
  const dogso = HL - ox < CARD_DZ && Math.abs(oy) < CARD_DY && n === 0 && sev >= CARD_DS; // 決定機: ゴールに近く・中央寄りで、かわされて（反則者が遅れた）、ゴール側に守備の外野手がいない
  const counter = ox < -5 ? 0 : 1; // 自陣深くで止めたのではない（カウンターや前進を止めた）
  let red = f4(seed, t, j, 94) < (dogso ? (pk ? CARD_DOGSO_PK : CARD_DOGSO) : CARD_RS * (1 + sev));
  const st = N[I.CARD + j];
  if (st === 2) return;
  // 2枚目の警告は審判がためらう（CARD_Y2）
  const yel = dogso || f4(seed, t, j, 95) < clamp(CARD_Y0 + CARD_YS * sev + CARD_YA * agg + CARD_YC * counter * (sev > 0 ? 1 : 0), 0, 0.9) * (st === 1 ? CARD_Y2 : 1);
  let type = 0; // 1=警告 2=一発退場 3=2枚目の警告で退場
  if (red && j !== j0) type = 2;
  else if (yel) type = st === 1 ? (j !== j0 ? 3 : 0) : 1;
  if (type === 0) return;
  N[I.CARD + j] = type === 1 ? 1 : 2;
  N[I.ST + kj * ST_N + (type === 1 ? ST.YEL : ST.RED)]++;
  m.log.push([m.t, EV.CARD, kj, j, type]);
  if (type >= 2) { let ng = 0; for (let q = 0; q < 11; q++) if (N[I.CARD + kj * 11 + q] === 2) ng++; if (ng === 1) redRoles(m, kj, j % 11); } // 1人目の退場: 入力 zones10 の役割（E2）
}

// 退場した選手は、攻める向きのずっと先（相手ゴールの後ろ・タッチラインの外）に置いておく（相手の最終ライン・距離の計算に入らない。位置は毎tick作り直す＝状態ではない）
function parkGone(m) {
  const { N, px, py, vx, vy, tx, ty } = m;
  for (let i = 0; i < NP; i++) {
    if (N[I.CARD + i] !== 2) continue;
    const dr = dirOf(N, m.team[i]);
    px[i] = dr * (HL + 8); py[i] = (m.slot[i] & 1 ? 1 : -1) * (HW + 12);
    vx[i] = 0; vy[i] = 0; tx[i] = px[i]; ty[i] = py[i];
  }
}

const MISS_T = 120; // シュートが「飛んでいる」とみなす最大の tick（6秒）
// ボールがゴールラインやタッチラインを越えた
function onBallEvent(m, ev) {
  const { F, N } = m;
  if (ev === BALL_EV.GOAL_PX || ev === BALL_EV.GOAL_NX) {
    const k = dirOf(N, 0) === (ev === BALL_EV.GOAL_PX ? 1 : -1) ? 0 : 1; // その向きに攻めているチームの得点
    N[I.SCORE + k]++;
    const gc = goalCredit(m, k, m.t);
    m.log.push([m.t, EV.GOAL, k, ...gc]); // 得点したチーム、得点者、アシスト、オウンゴール
    if (m.cues && gc[0] >= 0 && !gc[2]) cue(m, CUE.RESULT, gc[0], RESC.GOAL);
    pause(m, GOAL_WAIT, NEXT.KICKOFF, 1 - k);
    return;
  }
  const lk = N[I.LAST] >= 0 ? m.team[N[I.LAST]] : 0; // 最後に触ったチーム
  if (N[I.SHOTK] >= 0 && m.t - N[I.SHOTT] < MISS_T) { const lp = N[I.LAST]; m.log.push([m.t, EV.MISS, N[I.SHOTK], lp >= 0 && m.team[lp] === N[I.SHOTK] ? lp : -1]); } // 飛んでいるシュートが場外へ出た（外れた）。記録 [t, EV.MISS, 撃ったチーム, 撃った選手（分からなければ -1）]
  let rteam, rx, ry, type;
  if (ev === BALL_EV.OUT_PX || ev === BALL_EV.OUT_NX) {
    const sx = ev === BALL_EV.OUT_PX ? 1 : -1;
    const def = dirOf(N, 0) === -sx ? 0 : 1; // そのゴールを守るチーム
    if (lk === def) { rteam = 1 - def; rx = sx * (HL - 0.3); ry = F[F_B + 1] > 0 ? HW - 0.3 : -(HW - 0.3); type = SP.CORNER; } // コーナーキック
    else { rteam = def; rx = sx * (HL - 5.5); ry = 0; type = SP.GKICK; } // ゴールキック
  } else {
    rteam = 1 - lk; rx = clamp(F[F_B], -HL + 1, HL - 1); ry = ev === BALL_EV.OUT_PY ? HW - 0.2 : -(HW - 0.2); type = SP.THROW; // スローイン
  }
  m.log.push([m.t, EV.OUT, ev, rteam]);
  F[F_R] = rx; F[F_R + 1] = ry;
  pause(m, SP_WAIT[type], NEXT.RESTART, rteam);
  N[I.SETP] = type; N[I.TAKER] = pickTaker(m, type, rteam, rx, ry);
  N[I.ST + rteam * ST_N + (type === SP.THROW ? ST.THROW : type === SP.GKICK ? ST.GKICK : ST.CORNER)]++;
}

// 1 tick 進める。終了済みなら false。
// 気質の特性（v38）: 選手ごとの「気分」md を、状況（得点差・終盤・試合の重さ・鼓舞する味方）から毎tick作り、
// 技術・判断の能力の実効値（m.ab）を 元の値 m.ab0 + K_MD×md にする。気質の特性を持つ選手がいない試合では何もしない（従来と同じ）。
// 状態ではなく入力と F・N から毎回決まる（restore しても同じ。stepMatch の最初で呼ぶ）。
const MIND_IDS = ['clutch', 'late_hero', 'big_stage', 'big_stage_weak', 'inspire'], MIND_BIT = Object.fromEntries(MIND_IDS.map((id) => [id, TRAIT_BIT[id]]));
const MD_AB = [AB.PAS, AB.LNG, AB.TRP, AB.DRI, AB.SHT, AB.CRS, AB.TCK, AB.MRK, AB.DEC, AB.VIS, AB.CMP, AB.CON];
const FT_ON = K_FT_J > 0 || K_FT_A > 0 || K_FT_D > 0;
const FT_AB = [[AB.DEC, AB.VIS], [AB.PAS, AB.LNG, AB.TRP, AB.SHT, AB.CRS], [AB.AGI, AB.TCK, AB.MRK]], FT_K = [K_FT_J, K_FT_A, K_FT_D];
// 消耗（v38）: 体力が減った選手の実効値を引く（元の値 m.ab0 から毎tick作る＝状態ではない）。気質と同じ関数で、足し合わせる
function applyCond(m) {
  const { N, trt, md, ab, ab0, px, py, F } = m, half = N[I.HALF], mood = m.mdOn;
  const big = K_MD_BIG * clamp((m.imp - 0.5) / 0.5, 0, 1);
  let late = 0;
  if ((half === 2 || half === 4) && m.pEnd[0] > 0) late = clamp(1 - (m.pEnd[half - 1] + N[I.SHIFT] - m.t) / (MD_LATE * m.pEnd[0]), 0, 1);
  for (let k = 0; k < 2; k++) {
    const a = k * 11, def = N[I.SCORE + 1 - k] - N[I.SCORE + k], trail = def >= 2 ? 1 : def === 1 ? 0.7 : 0;
    for (let i = a; i < a + 11; i++) {
      const o = i * NAB, dF = 1 - F[F_STA + i];
      if (mood) for (let q = 0; q < MD_AB.length; q++) ab[o + MD_AB[q]] = ab0[o + MD_AB[q]];
      if (FT_ON) for (let g = 0; g < 3; g++) { const c = FT_K[g] * dF, L = FT_AB[g]; for (let q = 0; q < L.length; q++) ab[o + L[q]] = ab0[o + L[q]] - c; }
      if (!mood) continue;
      const b = trt[i]; let v = 0;
      if (b & MIND_BIT.clutch) v += trail;
      if (b & MIND_BIT.late_hero) v += late;
      if (b & MIND_BIT.big_stage) v += big;
      if (b & MIND_BIT.big_stage_weak) v -= big;
      let ins = 0;
      for (let j = a; j < a + 11; j++) {
        if (j === i || !(trt[j] & MIND_BIT.inspire) || N[I.CARD + j] === 2) continue;
        const dx = px[j] - px[i], dy = py[j] - py[i], d2 = dx * dx + dy * dy;
        if (d2 < LD_R * LD_R) { const u = 1 - Math.sqrt(d2) / LD_R; if (u > ins) ins = u; }
      }
      v += K_MD_INS / K_MD * ins * (0.4 + 0.6 * trail);
      v = clamp(v, -MD_MAX, MD_MAX); md[i] = v;
      if (m.cues && b) { // 演出キュー: 気質が効いているとき（間隔は長め）
        if ((b & MIND_BIT.clutch) && trail > 0) cueT(m, i, 'clutch', 0, 1800); if ((b & MIND_BIT.late_hero) && late > 0.5) cueT(m, i, 'late_hero', 0, 2400);
        if ((b & MIND_BIT.big_stage) && big > 0.15) cueT(m, i, 'big_stage', 0, 99999); if ((b & MIND_BIT.big_stage_weak) && big > 0.15) cueT(m, i, 'big_stage_weak', 0, 99999);
        if ((b & MIND_BIT.inspire) && (trail > 0 || late > 0.5)) cueT(m, i, 'inspire', 0, 1800);
      }
      const d = K_MD * v;
      for (let q = 0; q < MD_AB.length; q++) ab[o + MD_AB[q]] += d;
    }
  }
}

// --- B29: 決定的場面で止めて、選択（シュート・パス・ドリブル）を注入する（仕様 docs/design/b29-choice-api.md）---
// 止まるのは tick の途中（保持者の判断の直前）。m.hold が場面の情報。次の stepMatch が、その判断から tick を続ける（止めない試合と同じ結果）。
// 選択は changes の { t, k, type:'choice', slot, choice }（choice = 'shot'|'pass'|'dribble'|'auto'）。decide がその tick・その選手のときだけ、選んだ種類の最良を実行する。
const CH_DEF = { max: 3, dist: 30, xg: 0.06, passP: 0.55, fwd: 5, gap: 100 }; // 止める設定の既定: 上限回数・相手ゴールまでの距離(m)・シュートの xG・前に出せるパスの成功率と前進(m)・前の選択からの間(tick。100=5秒)
function choiceCheck(c, hx, hy) { // hx,hy: 主人公の位置（止まっている場面だけ。線の起点の検査）
  if (!(c.k === 0 || c.k === 1) || !Number.isInteger(c.slot) || c.slot < 1 || c.slot > 10 || !Number.isInteger(c.t) || c.t < 0 || !(CHOICES.includes(c.choice) || c.choice === 'auto')) throw new Error("choice は { t, k, type:'choice', slot(1〜10), choice: 'shot'|'pass'|'dribble'|'auto', aim?, kind?, line? }: " + JSON.stringify(c));
  const bad = (why) => { throw new Error('choice の ' + why + ': ' + JSON.stringify(c)); };
  if (c.push !== undefined && c.push !== 1) bad('push は 1 だけ');
  if (c.line !== undefined) { // 線（engine/line.js）。aim・kind と同時には付けない
    if (c.aim !== undefined || c.kind !== undefined) bad('line と aim・kind は同時に付けられない');
    const e = lineBad(c.choice, c.line, hx, hy); if (e) bad(e);
    return;
  }
  if (c.aim === undefined && c.kind === undefined) return;
  if (c.choice === 'auto') bad("'auto' に aim・kind は付けられない");
  if (c.aim !== undefined && !Number.isInteger(c.aim)) bad('aim は整数');
  if (c.choice === 'shot') {
    if (c.aim !== undefined && (c.aim < 0 || c.aim > 5)) bad('シュートの aim は 0〜5（行×3+列。行 0=下 1=上・列 0=左 1=中 2=右）');
    if (c.kind !== undefined && !SHOT_KINDS.includes(c.kind)) bad(c.kind === 'curve' ? 'カーブは選べない（E4 の範囲外。S-c）' : "シュートの kind は 'normal'|'power'|'place'");
  } else if (c.choice === 'pass') {
    if (c.aim !== undefined && (c.aim < 0 || c.aim > 10)) bad('パスの aim は受け手の持ち場 0〜10');
    if (c.kind !== undefined && !PASS_KINDS.includes(c.kind)) bad("パスの kind は 'foot'|'space'|'lob'");
  } else {
    if (c.aim !== undefined && (c.aim < 0 || c.aim > 6)) bad('ドリブルの aim は向き 0〜6（前・前左・前右・左・右・後左・後右）');
    if (c.kind !== undefined) bad('ドリブルに kind は無い');
  }
}
// 主人公（チーム k の持ち場 slot）が決定的場面で判断するとき、試合を止める。opt = { k, slot, max, dist, xg, passP, fwd, gap }（k・slot 以外は省略で CH_DEF）。null で止めない。
// 結果には影響しない（止めても止めなくても、選ばなければ同じ試合）。入力・記録には入らない（再生には要らない）。
export function setChoiceStops(m, opt) { // opt.next=true なら、そのあと主人公が次に判断するとき、距離・xG・上限・間に関わらず一度だけ止める（E4-a。「プレーしたい」ボタン。印 push=1 で記録され、max・gap の数には入らない）
  if (opt === null || opt === undefined) { m.chs = null; return; }
  if (!(opt.k === 0 || opt.k === 1) || !Number.isInteger(opt.slot) || opt.slot < 1 || opt.slot > 10) throw new Error('setChoiceStops: k は 0/1・slot は 1〜10（GK は対象外）');
  const c = Object.assign({}, CH_DEF);
  for (const key of Object.keys(CH_DEF)) if (opt[key] !== undefined) { if (!(typeof opt[key] === 'number' && opt[key] >= 0)) throw new Error('setChoiceStops: ' + key + ' は 0 以上の数'); c[key] = opt[key]; }
  if (opt.next !== undefined && typeof opt.next !== 'boolean') throw new Error('setChoiceStops: next は true/false');
  c.k = opt.k; c.slot = opt.slot; c.next = opt.next === true;
  m.chs = c; if (!m.cq) m.cq = choiceBuf();
}
// いま止まっている場面（止まっていなければ null）
export function choiceHold(m) { return m.hold; }
// E4-b: オフザボールの指示を、いまの tick から記録する（tick の間で呼ぶ。止まっている場面〔m.hold〕の間は呼べない）。
// act: 'run'（x,y へ走り込む）・'behind'（j=0左/1中/2右 の裏へ）・'request'（下がって受ける・ボールを要求）・'press'（寄せる）・'mark'（相手の持ち場 j につく）・'back'（自陣へ戻る）。dur は tick（省略 80=約4秒）。
// 不正な値は例外（状態は変えない）。入力（m.input.changes）に記録するので、記録の再生・snapshot/restore でも同じ試合になる。
export function setOrder(m, k, slot, act, o = {}) {
  if (m.hold) throw new Error('setOrder: 決定的場面で止まっている間は呼べない（setChoice のあと1つ進めてから）');
  const ch = { t: m.t, k, type: 'order', slot, act, dur: o.dur === undefined ? ORDER_DUR : o.dur };
  if (o.x !== undefined) ch.x = o.x; if (o.y !== undefined) ch.y = o.y; if (o.j !== undefined) ch.j = o.j;
  orderCheck(ch);
  m.input.changes.push(ch);
  let p = 0; while (p < m.ochg.length && m.ochg[p].t <= m.t) p++; // 入力の順で並べ直したときと同じ位置（同じ t の最後）
  m.ochg.splice(p, 0, ch);
}

// 止まっている場面の選択を記録する（choice = 'shot'|'pass'|'dribble'|'auto'＝おまかせ）。入力（m.input.changes）に足す。次の stepMatch / run で、その判断から続く
export function setChoice(m, choice) { // choice は文字列、または { act, aim, kind }（E4-a。狙い付き）。パス: aim=受け手の持ち場・kind='foot'|'space'|'lob'。シュート: aim=0〜5・kind='normal'|'power'|'place'。ドリブル: aim=向き 0〜6
  const h = m.hold;
  if (!h) throw new Error('setChoice: 止まっていない（choiceHold(m) が null）');
  const o = typeof choice === 'string' ? { act: choice } : choice;
  if (!o || typeof o !== 'object') throw new Error('setChoice: 文字列か { act, aim, kind }');
  const ch = { t: m.t, k: h.k, type: 'choice', slot: h.slot, choice: o.act };
  if (o.aim !== undefined) ch.aim = o.aim;
  if (o.kind !== undefined) ch.kind = o.kind;
  if (o.line !== undefined) ch.line = cloneInput(o.line);
  if (h.push) ch.push = 1;
  choiceCheck(ch, m.px[h.i], m.py[h.i]);
  if (ch.choice !== 'auto' && !ch.line && !h.cands[ch.choice]) throw new Error('setChoice: この場面に ' + ch.choice + ' の候補は無い');
  if (ch.aim !== undefined || ch.kind !== undefined) {
    if (ch.choice === 'pass' && choiceFindPass(m.cq.ps, ch) < 0) throw new Error('setChoice: この場面にその受け手・種類のパスの候補は無い（h.all.passes を見る）');
    if (ch.choice === 'dribble' && !(m.cq.dr.w[ch.aim] > -1e9)) throw new Error('setChoice: この場面にその向きの運ぶ候補は無い（h.all.dribbles を見る）');
  }
  for (const c of m.cchg) if (c.t === m.t && c.k === h.k && c.slot === h.slot) throw new Error('setChoice: この場面はもう選んである');
  m.input.changes.push(ch);
  let p = 0; while (p < m.cchg.length && m.cchg[p].t <= m.t) p++; // 入力の順で並べ直したときと同じ位置
  m.cchg.splice(p, 0, ch);
}
// 保持者 o の判断の直前: 止める場面なら場面の情報を返す（状態は変えない）
function choiceStop(m, o) {
  const c = m.chs, { N } = m, k = m.team[o], nx = c.next === true; // nx: 「次の判断で止める」（E4-a）
  if (k !== c.k || m.slot[o] !== c.slot || N[I.SETP] !== SP.NONE) return null;
  const dir = dirOf(N, k), fx = m.px[o] * dir, fy = m.py[o] * dir, dg = Math.sqrt((HL - fx) * (HL - fx) + fy * fy);
  if (!nx && dg > c.dist) return null;
  let n = 0, last = -1e9;
  for (const ch of m.cchg) {
    if (ch.k !== k || ch.slot !== c.slot) continue;
    if (ch.t === m.t) return null; // もう選んである（再生・止めたあとの続き）
    if (ch.t < m.t && !ch.push) { n++; if (ch.t > last) last = ch.t; } // 押して止めた分（push）は上限・間に数えない
  }
  if (!nx && (n >= c.max || m.t - last < c.gap)) return null; // 上限・続けて止めない（運ぶ途中の再判断）
  decide(m, o, undefined, true);
  const q = m.cq, shot = q.w[0] > -1e9 && q.p[0] >= c.xg, pass = q.w[1] > -1e9 && q.p[1] >= c.passP && q.dx[1] * dir - fx >= c.fwd;
  if (!nx && !shot && !pass) return null;
  if (nx && !(q.w[0] > -1e9 || q.w[1] > -1e9 || q.w[2] > -1e9)) return null; // 選べるものが何も無いときは止めない（次の判断まで持ち越す）
  const r2 = (v) => Math.round(v * 100) / 100, cands = { shot: null, pass: null, dribble: null };
  if (q.w[0] > -1e9) cands.shot = { xg: r2(q.p[0]) };
  if (q.w[1] > -1e9) { const j = q.j[1]; cands.pass = { p: r2(q.p[1]), to: m.slot[j], x: r2(q.dx[1]), y: r2(q.dy[1]), lob: q.bt[1] === 3, cross: q.cr[1] === 1, through: q.sp[1] === 1 }; }
  if (q.w[2] > -1e9) cands.dribble = { x: r2(q.dx[2]), y: r2(q.dy[2]), dist: r2(q.dist[2]) };
  const passes = [], dribbles = [], ps = q.ps, dr = q.dr; // E4-a: 狙いを選べる全候補（パス=受け手×種類・運ぶ=向き）
  for (let u = 0; u < 33; u++) if (ps.w[u] > -1e9) passes.push({ to: u / 3 | 0, kind: PASS_KINDS[u % 3], p: r2(ps.p[u]), x: r2(ps.dx[u]), y: r2(ps.dy[u]), lob: ps.bt[u] === 3, cross: ps.cr[u] === 1, through: ps.sp[u] === 1 });
  for (let u = 0; u < 7; u++) if (dr.w[u] > -1e9) dribbles.push({ aim: u, x: r2(dr.dx[u]), y: r2(dr.dy[u]), dist: r2(dr.dist[u]), keep: r2(dr.p[u]) });
  const auto = q.ebt === 1 ? 'shot' : q.ebj >= 0 ? 'pass' : q.ebt === 4 ? 'dribble' : 'other';
  const h = { t: m.t, k, slot: c.slot, i: o, x: r2(m.px[o]), y: r2(m.py[o]), dist: r2(dg), n: nx ? n : n + 1, max: c.max, auto, cands, all: { passes, dribbles } };
  if (nx) { h.push = 1; c.next = false; } // 一度だけ
  return h;
}

// E4-a: 止まっている場面で、候補の見込みを返す（実行と同じ式。選ぶ前に画面に出す・テストで実行と突き合わせる）。cand は choice と同じ { act, aim, kind }（文字列も可）。状態は変えない
const Phi = (z) => { const a = Math.abs(z) / 1.4142135623730951, t = 1 / (1 + 0.3275911 * a), e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a); return z < 0 ? 0.5 * (1 - e) : 0.5 * (1 + e); };
export function choiceEval(m, cand) {
  const h = m.hold, q = m.cq;
  if (!h || !q) throw new Error('choiceEval: 止まっていない（choiceHold(m) が null）');
  const o = typeof cand === 'string' ? { act: cand } : cand;
  const ch = { t: m.t, k: h.k, type: 'choice', slot: h.slot, choice: o.act };
  if (o.aim !== undefined) ch.aim = o.aim;
  if (o.kind !== undefined) ch.kind = o.kind;
  if (o.line !== undefined) ch.line = o.line;
  choiceCheck(ch, m.px[h.i], m.py[h.i]);
  const i = h.i, k = h.k, dir = dirOf(m.N, k), r4 = (v) => Math.round(v * 10000) / 10000;
  if (ch.choice === 'pass') {
    const u = choiceFindPass(q.ps, ch);
    if (u < 0) return null;
    const b = q.ps;
    return { act: 'pass', aim: u / 3 | 0, kind: PASS_KINDS[u % 3], p: r4(b.p[u]), v: r4(b.w[u]), x: b.dx[u], y: b.dy[u], lob: b.bt[u] === 3, cross: b.cr[u] === 1, through: b.sp[u] === 1 };
  }
  if (ch.line) { // 引いた線（engine/line.js）
    const e = lineEval(m, i, ch.line.path, pressureAt(m, m.px[i], m.py[i], k));
    return { act: 'dribble', line: 1, keep: r4(e.keep), x: r4(e.x), y: r4(e.y), dist: r4(e.dist), sec: r4(e.sec), dev: r4(e.dev) };
  }
  if (ch.choice === 'dribble') {
    const u = ch.aim === undefined ? -1 : ch.aim;
    if (u < 0 ? !(q.w[2] > -1e9) : !(q.dr.w[u] > -1e9)) return null;
    const b = q.dr;
    return u < 0 ? { act: 'dribble', aim: null, v: r4(q.w[2]), x: q.dx[2], y: q.dy[2], dist: q.dist[2] } : { act: 'dribble', aim: u, keep: r4(b.p[u]), v: r4(b.w[u]), x: b.dx[u], y: b.dy[u], dist: b.dist[u] };
  }
  if (ch.choice !== 'shot' || !(q.w[0] > -1e9)) return null;
  const A = i * NAB, sh = q.sh, x = m.px[i], y = m.py[i];
  let aim = ch.aim, kd = ch.kind === undefined ? 0 : SHOT_KINDS.indexOf(ch.kind), approx = false;
  if (aim === undefined) { // 標準の狙い: GK と反対側の下の隅に近い升で見積もる（実行は標準の弾道。近似）
    const gyf = m.py[(1 - k) * 11] * dir; aim = gyf > 0.3 ? 2 : gyf < -0.3 ? 0 : 0; approx = true;
  }
  const wdS = m.wdD ? m.wdD[dir > 0 ? 1 : 0] : null;
  const pl = aimPlan({ x, y, dir, sht: sh[2], fin: sh[4], press: sh[0], oE: sh[1], hi: sh[3] === 1, kr: m.kr, wd: m.wdD ? m.wdD[dir > 0 ? 1 : 0] : null }, aim, kd);
  const cs = clamp(1 - K_CS * (m.ab[A + AB.CON] - 10) * (1 + 2 * (1 - m.F[F_STA + i])), 0.5, 1.5);
  const sdLat = pl.D * pl.sigA * cs, z0 = arrZ(pl.D, pl.v0, pl.vz, m.kr, wdS); // 横: 角度の誤差 → ゴールラインでの広がり（正規）
  const lat = [GOAL_HW, GOAL_HW / 3, -GOAL_HW / 3, -GOAL_HW], mu = (aim % 3 === 0 ? 1 : aim % 3 === 2 ? -1 : 0) * 2.44, pc = []; // 列 0=左（fy>0）
  for (let c = 0; c < 3; c++) pc.push(Phi((lat[c] - mu) / sdLat) - Phi((lat[c + 1] - mu) / sdLat));
  // 高さ: 上向きの速さの誤差（正規）と初速の誤差を、実行と同じボールの物理（arrZ。弾みも含む）で数値積分する（高さは誤差に対して線形ではない）
  const pr = [0, 0], sdz = [], wz = [], ws = [];
  let ez = 0, ez2 = 0, wt = 0, pzf = 0;
  for (let a = -3; a <= 3.01; a += 0.5) { sdz.push(a); wz.push(exp(-0.5 * a * a)); }
  for (let b = -2; b <= 2.01; b += 1) ws.push(exp(-0.5 * b * b));
  let sw = 0; for (const w of wz) sw += w; let sw2 = 0; for (const w of ws) sw2 += w;
  for (let u = 0; u < sdz.length; u++) for (let v = 0; v < ws.length; v++) {
    const w = (wz[u] / sw) * (ws[v] / sw2), z = arrZ(pl.D, pl.v0 * (1 + pl.sigS * (v - 2)), Math.max(0, pl.vz + pl.sdz * sdz[u]), m.kr, wdS);
    ez += w * z; ez2 += w * z * z; wt += w;
    if (z < GOAL_H) pzf += w;
    if (z < GOAL_H / 2) pr[0] += w; else if (z < GOAL_H) pr[1] += w;
  }
  const sdZ = Math.sqrt(Math.max(0, ez2 / wt - (ez / wt) * (ez / wt)));
  const cells = []; for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) cells.push(r4(pr[r] * pc[c]));
  const g = (1 - k) * 11, gfy = m.py[g] * dir, afy = mu, te = pl.D / (pl.v0 * 0.9), react = (GK_R0 + GK_R1 * (20 - m.ab[g * NAB + AB.GKR])) * DT;
  const reach = m.vmax[g] * Math.max(0, te - react) * 0.8 + 1.0, gd = Math.abs(gfy - afy);
  return { act: 'shot', aim, kind: SHOT_KINDS[kd], approx, D: r4(pl.D), pFrame: r4((Phi((GOAL_HW - mu) / sdLat) - Phi((-GOAL_HW - mu) / sdLat)) * pzf), pCell: cells[aim], cells, sdLat: r4(sdLat), sdZ: r4(sdZ), zMean: r4(z0), gk: { dist: r4(gd), reach: r4(reach), margin: r4(reach - gd) } };
}

export function stepMatch(m) {
  const { F, N } = m, ph = N[I.PHASE];
  if (m.hold) { // B29: 止まっていた判断から tick を続ける（選んでいなければ「おまかせ」を記録して、上限・間の数え方をそろえる）
    const h = m.hold; m.hold = null;
    let got = false; for (const c of m.cchg) if (c.t === m.t && c.k === h.k && c.slot === h.slot) got = true;
    if (!got) { m.hold = h; setChoice(m, 'auto'); m.hold = null; }
    decide(m, h.i);
    endTick(m, m.holdPh);
    return true;
  }
  if (ph === PHASE.END) return false;
  if (m.mdOn || FT_ON) applyCond(m);
  if (ph === PHASE.PK) { stepPK(m); parkGone(m); m.t++; return true; }
  applyTactics(m); applyZones(m); applyInstr(m);
  if (m.ichg.length) for (const c of m.ichg) if (c.t === m.t) applyInjSub(m, c); // 負傷交代の手動の決定（v41）
  think(m);
  if (m.cchg.length && N[I.OWN] >= 0) followLine(m, pressureAt(m, m.px[N[I.OWN]], m.py[N[I.OWN]], m.team[N[I.OWN]])); // 引いた線どおりに運ぶ（線の選択が無ければ何もしない）
  movePlayers(m);
  tire(m);
  if (m.pOn) look(m); // 向きと気づきを更新（認知）
  if (ph === PHASE.LIVE) {
    let ev;
    if (N[I.OWN] >= 0) ev = carryBall(m);
    else { F[F_B + 6] = F[F_B]; F[F_B + 7] = F[F_B + 1]; ev = stepBall(F, F_B, DT, false, m.post, m.bh, m.kr, m.wd); }
    if (ev !== BALL_EV.NONE) onBallEvent(m, ev); else { touches(m); if (N[I.OFFP]) callOffside(m); else if (N[I.FOULP]) callFoul(m); }
    for (let i = 0; i < NP; i++) {
      if (N[N_CD + i] > 0) N[N_CD + i]--;
      if (N[N_TMR + i] > 0) N[N_TMR + i]--;
    }
    if (N[I.LOCK] > 0) N[I.LOCK]--;
    const o = N[I.OWN];
    if (o >= 0 && N[N_TMR + o] <= 0) { // 保持者が次の行動を決める
      if (m.chs) { const h = choiceStop(m, o); if (h) { m.hold = h; m.holdPh = ph; return true; } } // B29: 決定的場面なら、判断の直前で止める（tick の残りは次の stepMatch）
      decide(m, o);
    }
  } else {
    const sp = N[I.SETP];
    if ((sp === SP.THROW || sp === SP.GKICK || sp === SP.CORNER) && (F[F_B + 3] !== 0 || F[F_B + 4] !== 0 || F[F_B + 5] !== 0 || F[F_B + 2] > BALL_R + 1e-9)) stepBall(F, F_B, DT, true, false, null, m.kr, m.wd); // 外へ出たボールは、ラインの上で止まらず外へ転がる（v39。ゴールのあと・ファウルの再開は従来どおり止まったまま）
    if (m.injOn) injuryTick(m);
    if (--N[I.TIMER] <= 0 && (N[I.SETP] === SP.NONE || N[I.TIMER] <= -240 || takerReady(m)) && (N[I.TIMER] <= -600 || !anyDown(m))) resume(m); // 再開は、蹴る選手がボールの脇に着くまで待つ（最大12秒）
  }
  endTick(m, ph);
  return true;
}
// tick の終わり（B29 で止まった tick も、ここから続ける）
function endTick(m, ph) {
  parkGone(m);
  if (m.stats) statsTick(m, ph); // 試合の統計（結果には影響しない）
  m.t++;
  periodClock(m);
  if (m.xt) extremeTick(m); // 連携の認定（結果には影響しない）
  return true;
}

// 区間の時計（v39 アディショナルタイム）。規定の時間（pEnd + これまでの延び SHIFT）に着いたら、その区間の追加時間を決めて記録し（EV.ADDED）、
// 追加時間が過ぎたあと、ボールが切れたところ（スローイン・ゴールキック・ゴールのあと。コーナー・フリーキック・PK は蹴らせる）で笛を吹く。
// 切れ目が来なくても STOP_HARD tick 過ぎたら終える。rules.stoppage が false なら、規定の時間ちょうどで終わる（従来どおり）。
const STOP_BASE = 20, STOP_GOAL = 35, STOP_SUB = 15, STOP_RED = 40, STOP_YEL = 15, STOP_JIT = 30; // 追加時間の素（秒）: 基本・ゴール1点・交代1人・退場1人・警告1枚・ばらつき（0〜）
const STOP_CALM = 60; // 自陣で同じチームが 3秒続けて持っているとき、攻めが一段落したとみなす（tick）
const STOP_HARD = 1800; // 追加時間が切れてから、切れ目を待つ最長（tick。90秒）
function addedMinutes(m, half) {
  let sec = STOP_BASE + ((hash4(m.seed, half, 0, 845) >>> 0) % STOP_JIT);
  for (let q = m.log.length - 1; q >= 0; q--) { // この区間の出来事を数える（区間の始まり＝前の EV.HALF・EV.ET まで）
    const e = m.log[q], ty = e[1];
    if (ty === EV.HALF || ty === EV.ET) break;
    if (ty === EV.GOAL) sec += STOP_GOAL;
    else if (ty === EV.SUB && e[5]) sec += STOP_SUB;
    else if (ty === EV.CARD) sec += e[4] === 1 ? STOP_YEL : STOP_RED;
    else if (ty === EV.INJURY && e[5] < 2) sec += e[5] ? 45 : 15; // 怪我（離脱は治療に時間がかかる）
  }
  sec += m.N[I.WASTE] / TICK_HZ; m.N[I.WASTE] = 0; // 時間稼ぎで延びた待ち
  return Math.min(Math.ceil(sec / 60), half >= 3 ? 1 : 6);
}
function periodClock(m) {
  const { N } = m, half = N[I.HALF];
  if (half < 1 || half > 4) return;
  const pe = m.pEnd[half - 1] + N[I.SHIFT];
  if (!m.rules.stoppage) { if (m.t === pe) endPeriod(m); return; }
  if (m.t < pe) return;
  if (!N[I.STOPT]) {
    const a = addedMinutes(m, half);
    N[I.STOPT] = m.t + a * 60 * TICK_HZ;
    m.log.push([m.t, EV.ADDED, half, a]);
  }
  if (m.t < N[I.STOPT]) return;
  const sp = N[I.SETP], o = N[I.OWN];
  let dead = N[I.PHASE] === PHASE.PAUSE && (N[I.NEXT] === NEXT.KICKOFF || sp === SP.THROW || sp === SP.GKICK);
  if (!dead && N[I.PHASE] === PHASE.LIVE && o >= 0 && N[I.SHOTK] < 0 && m.F[F_B] * dirOf(N, m.team[o]) < 0 && N[I.POSST] >= 0 && m.t - N[I.POSST] >= STOP_CALM) dead = true; // 攻めが一段落: 自陣でじっくり持っている（奪って間もない速攻ではない）
  if (dead || m.t >= N[I.STOPT] + STOP_HARD) endPeriod(m);
}

// 延長のキックオフをどちらが行うか（コイントス）。延長後半は逆のチーム
const tossTeam = (m) => hash4(m.seed, 0, 0, 800) & 1;

// 区間（前半・後半・延長前半・延長後半）が終わった。次の区間のキックオフか、試合終了。
// 前半→後半: チーム1のキックオフ。後半終了時にノックアウト戦で同点なら延長（なければPK戦）。延長後半終了時に同点ならPK戦。
function endPeriod(m) {
  const { N, rules } = m, p = N[I.HALF], s0 = N[I.SCORE], s1 = N[I.SCORE + 1], level = s0 === s1;
  N[I.SHIFT] = m.t - m.pEnd[p - 1]; N[I.STOPT] = 0; // 追加時間で延びた分は、次の区間の終わりにも持ち越す
  const go = (half, kteam) => { if (half === 2) rest(m); N[I.HALF] = half; placeKickoff(m, kteam); }; // ハーフタイム（前半→後半）だけ少し回復する。延長に入る前・延長前半→延長後半の間は回復しない（v53）
  const finish = () => { N[I.PHASE] = PHASE.END; m.log.push([m.t, EV.FULL, s0, s1]); };
  if (p === 1) { m.log.push([m.t, EV.HALF, s0, s1]); applySubs(m, true); go(2, 1); }
  else if (p === 2) {
    if (rules.ko && level && rules.et > 0) { m.log.push([m.t, EV.ET, s0, s1]); applySubs(m, true); go(3, tossTeam(m)); }
    else if (rules.ko && level && rules.pk) startPK(m);
    else finish();
  } else if (p === 3) { m.log.push([m.t, EV.HALF, s0, s1]); applySubs(m, true); go(4, 1 - tossTeam(m)); }
  else if (level && rules.pk) startPK(m);
  else finish();
}

// 試合の勝者（0 / 1）。同点（PK戦もなし）や終わっていなければ -1。PK戦まで行った試合は、PKの得点で決まる。
export function winner(m) {
  const N = m.N;
  if (N[I.PHASE] !== PHASE.END) return -1;
  const a = N[I.SCORE], b = N[I.SCORE + 1];
  if (a !== b) return a > b ? 0 : 1;
  const pa = N[I.PKG], pb = N[I.PKG + 1];
  return N[I.HALF] === 5 && pa !== pb ? (pa > pb ? 0 : 1) : -1;
}

// tick が until になるまで進める。stop = { [EV.GOAL]: true } のように渡すと、その出来事が起きた tick で止まり、
// その出来事 [t, 種類, a, b] を返す（止まらずに until / 終了まで進んだら null）。
export function run(m, until = Infinity, stop = null) {
  while (m.t < until && m.N[I.PHASE] !== PHASE.END) {
    const n0 = m.log.length;
    stepMatch(m);
    if (stop !== null) for (let j = n0; j < m.log.length; j++) if (stop[m.log[j][1]]) return m.log[j];
    if (m.hold) return m.hold; // B29: 決定的場面で止まった（setChoiceStops のときだけ）。場面の情報を返す（log の出来事ではない）
  }
  return null;
}

// 保存と復元（途中経過の保存、介入後の再計算の起点に使う）。入力(input)は含まない。
export function snapshot(m) {
  if (m.hold) throw new Error('snapshot: 決定的場面で止まっている間（tick の途中）は保存できない。setChoice のあと1つ進めるか、止まる前の snapshot を使う（復元して進めると同じ場面でまた止まる）');
  return { t: m.t, F: m.F.slice(), N: m.N.slice(), log: m.log.map((e) => e.slice()) };
}
export function restore(m, s) {
  m.hold = null; // B29: 止まっていた場面は捨てる（復元した位置から進めれば、同じ場面でまた止まる）
  m.t = s.t; m.F.set(s.F); m.N.set(s.N); m.log = s.log.map((e) => e.slice());
  refreshOccupants(m); // 交代があったあとの能力などを作り直す
  refreshTactics(m); // 指示変更があったあとのチーム指示の数値を作り直す
  refreshZones(m); // 領域の表の変更があったあとの表を作り直す
  refreshInstr(m); // 個人指示の変更があったあとの値を作り直す
  if (m.pOn) refreshFace(m);
}
export function snapshotToJSON(s) {
  return { t: s.t, F: Array.from(s.F), N: Array.from(s.N), log: s.log };
}

// 状態のチェック値
export function digestMatch(m) {
  const d = new Digest().int(ENGINE_VERSION).int(m.t).nums(m.F).ints(m.N).int(m.log.length);
  for (const e of m.log) d.ints(e);
  return d.hex();
}

// 描画用の画面1コマぶん。描画側はエンジンの内部を見ず、これだけを受け取る（Worker から転送もしやすい形）。
// xy = 22人の x,y を交互に並べたもの（0〜10がチーム0、11〜21がチーム1）、ball = x,y,z（メートル）、
// own = ボールを持っている選手（いなければ -1）、act = 22人の今の役割（ACT）
// 表示用の役割。持ち場にいて、隣に合わせて持ち場から 2m 以上ずれている選手は 10（追従）として返す
function roleView(m) {
  const a = Uint8Array.from(m.act);
  if (m.N[I.PHASE] === PHASE.PK) return a;
  for (let i = 0; i < NP; i++) {
    if (a[i] === ACT.HOME && i % 11 !== 0) {
      const dx = m.tx[i] - m.hx[i], dy = m.ty[i] - m.hy[i];
      if (dx * dx + dy * dy > 4) a[i] = 10;
    }
  }
  return a;
}

// vp: 見え方を調べる選手（省略 = ボールを持っている選手）。認知ありのとき、その選手から見た全員の見えている度合い（0〜1）を see に入れる（表示用）
export function frame(m, vp = -1) {
  const xy = new Float32Array(2 * NP);
  for (let i = 0; i < NP; i++) { xy[2 * i] = m.px[i]; xy[2 * i + 1] = m.py[i]; }
  const seeBy = m.pOn ? (vp >= 0 ? vp : m.N[I.OWN]) : -1;
  let see = null, vis = null; // see: その選手がどれだけ分かっているか（味方は視野か記憶、相手は視野か気づき） vis: いま視野に入っている度合い
  if (seeBy >= 0) {
    see = new Float32Array(NP); vis = new Float32Array(NP);
    const k = m.team[seeBy], full = m.N[I.SETP] !== SP.NONE;
    for (let j = 0; j < NP; j++) {
      if (j === seeBy) { see[j] = vis[j] = 1; continue; }
      const v = seeAt(m, seeBy, m.px[j], m.py[j], m.team[j] === k ? NEAR_T1 : undefined);
      vis[j] = v;
      if (m.team[j] !== k) see[j] = senseAt(m, seeBy, m.px[j], m.py[j]);
      else { const e = full ? 1 : memOf(m, seeBy, j); see[j] = v > e ? v : e; }
    }
  }
  return {
    t: m.t, xy, ball: new Float32Array([m.F[F_B], m.F[F_B + 1], m.F[F_B + 2]]),
    score: [m.N[I.SCORE], m.N[I.SCORE + 1]], phase: m.N[I.PHASE], half: m.N[I.HALF],
    pend: m.N[I.HALF] >= 1 && m.N[I.HALF] <= 4 ? m.pEnd[m.N[I.HALF] - 1] + m.N[I.SHIFT] : 0, added: m.N[I.STOPT] > 0 && m.N[I.HALF] <= 4 ? Math.round((m.N[I.STOPT] - m.pEnd[m.N[I.HALF] - 1] - m.N[I.SHIFT]) / (60 * TICK_HZ)) : 0, // 今の区間の規定の終わりの tick と、決まった追加時間（分。0 = まだ決まっていない・なし）
    pk: [m.N[I.PKG], m.N[I.PKG + 1]], pkr: m.N[I.PKR], // PK戦の得点と、直近のキックの結果（-1=まだ 0=外れ 1=ゴール 2=セーブ）
    dn: Uint8Array.from({ length: NP }, (_, i) => (m.N[I.DOWN + i] > m.t ? 1 : 0)), hurt: Uint8Array.from({ length: NP }, (_, i) => m.N[I.HURT + i] & 7), // 倒れている選手（1）・怪我（1打撲・2捻挫・3肉離れ。処理済みは +4）（v40）
    own: m.N[I.OWN], act: roleView(m), sta: Float32Array.from(m.F.subarray(F_STA, F_STA + NP)), // 22人の体力（1=万全。表示用の汗・疲れ）
    face: m.pOn ? Float32Array.from(m.F.subarray(F_FACE, F_FACE + NP)) : null, // 認知ありのとき、22人の体の向き（rad）
    fov: m.pOn ? Float32Array.from({ length: NP }, (_, i) => fovOf(m, i)) : null, scn: m.pOn ? Float32Array.from(m.F.subarray(F_SCN, F_SCN + NP)) : null, // 視野の半角（rad）・気づき（0〜1）
    seeBy, see, vis,
  };
}

// 3D表示などの細かいコマ用の軽い版（位置・ボール・向き・保持者だけ。frame() の見え方や役割は計算しない）
export function frameLite(m) {
  const xy = new Float32Array(2 * NP);
  for (let i = 0; i < NP; i++) { xy[2 * i] = m.px[i]; xy[2 * i + 1] = m.py[i]; }
  return {
    t: m.t, xy, ball: new Float32Array([m.F[F_B], m.F[F_B + 1], m.F[F_B + 2]]), own: m.N[I.OWN], dn: Uint8Array.from({ length: NP }, (_, i) => (m.N[I.DOWN + i] > m.t ? 1 : 0)), sta: Float32Array.from(m.F.subarray(F_STA, F_STA + NP)),
    face: m.pOn ? Float32Array.from(m.F.subarray(F_FACE, F_FACE + NP)) : null,
    scn: m.pOn ? Float32Array.from(m.F.subarray(F_SCN, F_SCN + NP)) : null, // 首を振った度合い（3Dの首振り用）
  };
}

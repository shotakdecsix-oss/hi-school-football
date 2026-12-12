// 試合の統計（v41 の入力なし。試合の結果には影響しない）。
// 試合の状態ではない: digest・snapshot の対象外で、既定はオフ（m.stats = null）。cue.js と同じ作り。
//   enableStats(m)        … 試合を作ったらすぐ（最初の stepMatch の前）に呼ぶ。途中から呼ぶとそこからの分だけ
//   getStats(m)           … いまの統計を、JSON にできる素のオブジェクトで返す（毎回新しく作る。試合の途中でも呼べる）
//   snapshotStats(m)      … 統計そのものの保存（JSON にできる）。restoreStats(m, s) で戻す（enableStats のあと）
// 「試合の保存→復元」（snapshot/restore）では統計は戻らない。復元した試合へ統計を続けたいときは snapshotStats を一緒に保存する。
// 記録を再生する（最初の入力 + changes）なら、同じ入力は同じ数字になる（決定性）ので、保存しなくてもよい。
// 選手は「出場者」ごと（先発 0〜10・控え 11+控えの番号）。席ではなく人に付く（交代で入った選手は別の行）。
import { NP, I, ST, ST_N, EV, SP, HL, HW, DT, PA_D, PA_HW, PHASE, dirOf } from './consts.js';

// ── 数字の定義 ──
// 走る速さの区分（m/s）。出典の定番の値: 高速走 ≥5.5 m/s（19.8 km/h）・スプリント ≥7.0 m/s（25.2 km/h）。
//   FIFA・Opta（スプリント 25 km/h）・プレミアリーグの研究（Allen 2024 ほか）が同じ区分。1秒以上続いた走りだけをスプリント1回と数える（Prozone/Mastercoach の定義 ">24 km/h for >1 s" と同じ考え方）。
export const HSR_V = 5.5, SPRINT_V = 7.0, SPRINT_T = 20; // 20 tick = 1 秒（TICK_HZ 20）
// 前進パス（FBref のプログレッシブパス。相手ゴールラインへ 10 ヤード＝9.144m 以上進む成功パス、または相手ペナルティエリアへの成功パス。自陣の守る 40% からのパスは除く）。
//   ※ 本家の「直近6本のパスの最も前から」ではなく、そのパスの出し手の位置からの前進量で簡略化している。
export const PROG_G = 9.144, PROG_OWN = 0.4 * 2 * HL; // 自陣から数えて 42m（守る 40%）より後ろから出したパスは数えない
// ヒートマップの格子: 攻める向きに 20 列（1列 5.25m）× 横に 13 行（1行 約5.23m）＝ほぼ正方形の 1 升 約 5.2m。
//   理由: スマホの縦持ち・横持ちとも、ピッチ全体を 1 升 14〜17px 前後で描け（20×13＝260升）、1人が 90 分で入る升の数と、升あたりの滞在時間（平均 約20秒）の
//   どちらも「濃淡が出る」大きさ。これより細かいと 1 升が数秒になって濃淡が荒れ、粗いと（Opta の 6×3 など）ゾーンの違いしか見えない。
export const HM_W = 20, HM_H = 13;
// 位置は「そのチームの攻める向き」の座標へ直して数える（前後半で攻める向きが入れ替わっても同じ向きで重なる）:
//   x' = x×向き、y' = y×向き（180°回す。左右の足もそのチームから見た左右のまま）。列 0 = 自陣ゴール側、列 19 = 相手ゴール側。行 0 = y' が最も小さい側。

const K = ['tick', 'dist', 'hsr', 'spr', 'nspr', 'top', 'tch', 'pas', 'pasOk', 'fwd', 'fwdOk', 'key', 'cross', 'shots', 'sot', 'xg', 'goals', 'ast', 'og',
  'tkl', 'tklW', 'disp', 'int', 'clr', 'air', 'airW', 'fouls', 'fouled', 'yel', 'red', 'offs', 'saves', 'ga', 'corners', 'bc', 'bcW'];
const KI = Object.fromEntries(K.map((n, q) => [n, q]));
const NK = K.length;
export const STAT_KEYS = K.slice();
const HM = HM_W * HM_H;

// 席 i にいま立っている出場者の番号（チームの中での番号: 先発 0〜10・控え 11+b）
const slotPerson = (m, i) => { const o = m.N[I.OCC + i]; return o >= 0 ? 11 + o : o === -1 ? m.slot[i] : -2 - o; }; // 入れ替えのあと（o ≤ -2）は、先発 -2-o

export function enableStats(m) {
  const off = [0, 0], n = [0, 0];
  for (let k = 0; k < 2; k++) { const T = m.input.teams[k]; n[k] = 11 + (T && T.bench ? T.bench.length : 0); }
  off[1] = n[0];
  const tot = n[0] + n[1];
  m.stats = {
    off, n, tot,
    c: new Float64Array(tot * NK), heat: new Int32Array(tot * HM),
    sx: new Int32Array(tot), sd: new Float64Array(tot), // いま続いているスプリント（tick 数・距離）
    tin: new Int32Array(tot).fill(-1), tout: new Int32Array(tot).fill(-1), // 最初・最後にピッチにいた tick
    lt: new Int32Array(NP).fill(-1e9), // 席ごとの、最後にボールに触れた tick（触った数の数え方）
    pos: new Float64Array(2), // ボールを持っている（最後に触れた）チームの tick 数
    lg: 0, psr: -1, pfw: 0, // 記録を読み終えた位置・飛んでいるパスの出し手（席）と前進パスか
  };
  return m;
}

const gOf = (m, i) => { const S = m.stats; return S.off[m.team[i]] + slotPerson(m, i); };
const add = (m, i, key, v = 1) => { const S = m.stats; S.c[gOf(m, i) * NK + KI[key]] += v; };

// ── 場面ごとの記録（エンジンの各所から呼ぶ。m.stats が無ければ呼ばれない） ──
export function statsTouch(m, p) { // markTouch の最初（直前に触れた選手 N[I.LAST] がまだ書き換わる前）。続けて触っても 1 回（同じ選手が 2秒以内に続けて触れたのは数えない）
  const S = m.stats;
  if (m.N[I.LAST] !== p || m.t - S.lt[p] > 40) add(m, p, 'tch');
  S.lt[p] = m.t;
}
export function statsPass(m, i, bdx, bdy, x, y, dir, cross) { // パスを蹴った（decide.js の実行。bj >= 0）
  const S = m.stats;
  add(m, i, 'pas'); if (cross) add(m, i, 'cross');
  const gain = (bdx - x) * dir, inPA = bdx * dir > HL - PA_D && Math.abs(bdy) < PA_HW, fromPA = x * dir > HL - PA_D && Math.abs(y) < PA_HW;
  const fw = x * dir + HL >= PROG_OWN && (gain >= PROG_G || (inPA && !fromPA)) ? 1 : 0;
  if (fw) add(m, i, 'fwd');
  S.psr = i; S.pfw = fw;
}
export function statsReceive(m, p, pk) { // パスを受けた・奪った（touchlog.js の receiveBook。PASSK を消す前）
  const S = m.stats, k = m.team[p];
  if (pk < 0) return;
  if (pk === k) { // 成功
    const r = S.psr;
    if (r >= 0 && m.team[r] === k) { add(m, r, 'pasOk'); if (S.pfw) add(m, r, 'fwdOk'); }
  } else add(m, p, 'int'); // 相手のパスを奪った
  S.psr = -1; S.pfw = 0;
}
export function statsShot(m, i, onTarget) { if (onTarget) add(m, i, 'sot'); } // 枠内（撃った瞬間の直進の見積もり。ST.SOT と同じ）
export function statsClear(m, i) { add(m, i, 'clr'); }
export function statsTackle(m, j, o, won) { // 守る側 j が保持者 o に足を出した（won = 取った・こぼした）
  if (!won) { add(m, j, 'tkl'); return; }
  add(m, j, 'tklW'); add(m, o, 'disp');
}
export function statsContact(m, w, l) { add(m, w, 'bc'); add(m, l, 'bc'); add(m, w, 'bcW'); } // 体どうしの当たり（w が勝った）
export function statsAir(m, i, won) { add(m, i, 'air'); if (won) add(m, i, 'airW'); } // 空中の競り合いに加わった・先に触った

// 記録（m.log）の読み込み: 前の続きから、増えた分だけ
function scanLog(m) {
  const S = m.stats, log = m.log, N = m.N;
  for (; S.lg < log.length; S.lg++) {
    const e = log[S.lg], ty = e[1];
    if (ty === EV.SHOT) { // [t,2,チーム,選手,xG,x,y,種類,見込み]
      add(m, e[3], 'shots'); add(m, e[3], 'xg', e[4]);
      if (e[7] === 0) { // プレー中のシュート: 直前のパスの出し手は「キーパス」（アシストと同じ条件）
        const k = e[2], a = N[I.T2 + k];
        if (N[I.T1 + k] === e[3] && a >= 0 && e[0] - N[I.T2T + k] <= 200) add(m, a, 'key');
      }
    } else if (ty === EV.GOAL) { // [t,1,得点側,得点者,アシスト,オウンゴール]
      if (e[5]) { if (e[3] >= 0) add(m, e[3], 'og'); } else { if (e[3] >= 0) add(m, e[3], 'goals'); if (e[4] >= 0) add(m, e[4], 'ast'); }
      add(m, (1 - e[2]) * 11, 'ga'); // 失点は、守る側のGK（席 0）につく
    } else if (ty === EV.SAVE) add(m, e[3], 'saves'); // [t,6,GKのチーム,GK]
    else if (ty === EV.FOUL) { add(m, e[3], 'fouls'); add(m, e[4], 'fouled'); } // [t,13,反則側,反則者,受けた選手,...]
    else if (ty === EV.CARD) { // [t,14,チーム,選手,種類(1警告・2一発退場・3 2枚目の警告で退場)]
      if (e[4] === 1 || e[4] === 3) add(m, e[3], 'yel');
      if (e[4] >= 2) add(m, e[3], 'red');
    } else if (ty === EV.OFFSIDE) add(m, e[3], 'offs'); // [t,12,チーム,選手,x,y]
    else if (ty === EV.RESTART && e[2] === SP.CORNER && e[3] >= 0) add(m, e[3], 'corners'); // [t,11,種類,蹴る選手]
  }
}

// 毎 tick（stepMatch の最後）。ph はその tick の最初の局面。走行・ヒートマップ・出場時間・ボール保持
export function statsTick(m, ph) {
  const S = m.stats, N = m.N, { vx, vy, px, py, team } = m;
  if (ph === PHASE.LIVE || ph === PHASE.PAUSE) {
    if (ph === PHASE.LIVE && N[I.POSS] >= 0) S.pos[N[I.POSS]]++;
    const d0 = dirOf(N, 0), d1 = -d0, t = m.t;
    for (let i = 0; i < NP; i++) {
      if (N[I.CARD + i] === 2) continue; // 退場した選手（場外へ置かれている）
      const g = S.off[team[i]] + slotPerson(m, i), b = g * NK, dir = team[i] === 0 ? d0 : d1;
      const sp = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]), dd = sp * DT;
      S.c[b + KI.tick]++; S.c[b + KI.dist] += dd;
      if (sp > S.c[b + KI.top]) S.c[b + KI.top] = sp;
      if (sp >= HSR_V) S.c[b + KI.hsr] += dd;
      if (sp >= SPRINT_V) { // 1秒以上続いた分だけスプリント
        S.sx[g]++; S.sd[g] += dd;
        if (S.sx[g] === SPRINT_T) { S.c[b + KI.nspr]++; S.c[b + KI.spr] += S.sd[g]; } else if (S.sx[g] > SPRINT_T) S.c[b + KI.spr] += dd;
      } else if (S.sx[g]) { S.sx[g] = 0; S.sd[g] = 0; }
      const xx = px[i] * dir, yy = py[i] * dir;
      let col = Math.floor((xx + HL) / (2 * HL) * HM_W), row = Math.floor((yy + HW) / (2 * HW) * HM_H);
      col = col < 0 ? 0 : col >= HM_W ? HM_W - 1 : col; row = row < 0 ? 0 : row >= HM_H ? HM_H - 1 : row;
      S.heat[g * HM + row * HM_W + col]++;
      if (S.tin[g] < 0) S.tin[g] = t;
      S.tout[g] = t + 1;
    }
  }
  scanLog(m);
}

// ── 取り出し ──
// 戻り値: { v, hz, grid:{w,h,cw,ch,note}, def:{...}, poss:[チーム0, チーム1 の保持率 0〜1], teams:[ {k, stats:{…チーム合計…}, heat:[…], players:[{id, ref, …}]} ×2 ] }
export function getStats(m) {
  const S = m.stats; scanLog(m);
  const teams = [], live = S.pos[0] + S.pos[1];
  for (let k = 0; k < 2; k++) {
    const T = m.input.teams[k], players = [], tot = {}, heat = new Array(HM).fill(0);
    for (const n of K) tot[n] = 0;
    for (let q = 0; q < S.n[k]; q++) {
      const g = S.off[k] + q, o = {}, base = g * NK;
      for (let a = 0; a < NK; a++) o[K[a]] = S.c[base + a];
      const ref = q < 11 ? { slot: q } : { bench: q - 11 }, src = q < 11 ? (T.players || [])[q] : (T.bench || [])[q - 11];
      const h = Array.from(S.heat.subarray(g * HM, (g + 1) * HM));
      o.id = src && src.id !== undefined ? src.id : null; o.ref = ref;
      o.sec = o.tick / 20; o.min = o.tick / 1200; delete o.tick; o.tin = S.tin[g]; o.tout = S.tout[g]; // 出場時間（分。ピッチにいた tick から。止まっている間も含む）・最初と最後の tick
      o.heat = h;
      players.push(o);
      for (let a = 0; a < NK; a++) { const n = K[a]; if (n === 'tick') continue; if (n === 'top') { if (o.top > tot.top) tot.top = o.top; } else tot[n] += o[n]; }
      for (let c = 0; c < HM; c++) heat[c] += h[c];
    }
    const st = m.N[I.ST + k * ST_N + ST.FK];
    teams.push({
      k, heat, players,
      stats: {
        poss: live > 0 ? S.pos[k] / live : 0, shots: tot.shots, sot: tot.sot, xg: tot.xg, goals: m.N[I.SCORE + k],
        passes: tot.pas, passOk: tot.pasOk, passPct: tot.pas > 0 ? tot.pasOk / tot.pas : 0, fwd: tot.fwd, fwdOk: tot.fwdOk, cross: tot.cross, key: tot.key,
        corners: tot.corners, fk: st, fouls: tot.fouls, offs: tot.offs, yel: tot.yel, red: tot.red,
        dist: tot.dist, hsr: tot.hsr, spr: tot.spr, nspr: tot.nspr, top: tot.top,
        tkl: tot.tkl, tklW: tot.tklW, int: tot.int, clr: tot.clr, air: tot.air, airW: tot.airW, saves: tot.saves, tch: tot.tch, bc: tot.bc, bcW: tot.bcW,
      },
    });
  }
  return {
    v: 1, hz: 1 / DT, poss: [teams[0].stats.poss, teams[1].stats.poss],
    grid: { w: HM_W, h: HM_H, cw: 2 * HL / HM_W, ch: 2 * HW / HM_H, note: 'heat は ticks（20/秒）。index = 行×w + 列。列 0 = 自陣ゴール側・列 w-1 = 相手ゴール側（そのチームの攻める向きへ直した座標。y も 180° 回す）。行 0 = y\' が最も小さい側' },
    def: { hsr: `速さ ≥${HSR_V} m/s の距離`, spr: `速さ ≥${SPRINT_V} m/s が ${SPRINT_T / 20} 秒以上続いた走りの距離`, nspr: 'そのスプリントの回数', fwd: 'FBref のプログレッシブパス（簡略版）の試行', tch: 'ボールに触れた回数（同じ選手が 2秒以内に続けて触れたものは 1 回）' },
    teams,
  };
}

// ── 統計そのものの保存・復元（JSON にできる） ──
export function snapshotStats(m) {
  const S = m.stats;
  return { v: 1, c: Array.from(S.c), heat: Array.from(S.heat), sx: Array.from(S.sx), sd: Array.from(S.sd), tin: Array.from(S.tin), tout: Array.from(S.tout), lt: Array.from(S.lt), pos: Array.from(S.pos), lg: S.lg, psr: S.psr, pfw: S.pfw };
}
export function restoreStats(m, s) {
  const S = m.stats;
  S.c.set(s.c); S.heat.set(s.heat); S.sx.set(s.sx); S.sd.set(s.sd); S.tin.set(s.tin); S.tout.set(s.tout); S.lt.set(s.lt); S.pos.set(s.pos);
  S.lg = s.lg; S.psr = s.psr; S.pfw = s.pfw;
  return m;
}

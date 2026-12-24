// エクストリームコンビネーションの認定（SHOの決定 2026-11-30。試合の動きと結果は変えない）。
// 起きた流れの中の崩しがシュートになった場面を、結果から認定する。読み取りだけで、乱数を使わない。
// 試合の状態ではない: digest・snapshot の対象外で、既定はオフ（m.xt = null）。stats.js と同じ作り。
//   enableExtreme(m, opt)    … 試合を作ったらすぐ呼ぶ。途中から呼ぶと、そこからの分だけ（回数も 0 から）
//   m.xt.events              … 認定した場面（下の形。JSON にできる）
//   snapshotExtreme(m)       … 認定の保存（JSON）。restoreExtreme(m, s) で戻す（enableExtreme のあと）
// 記録を再生する（最初の入力 + changes）なら、同じ入力は同じ認定になる。
// 場面 = { k, n, start, shot, kind: 'T'|'C'|'TC', tier, combos: [組id], players: [{ seat, id }], passes, oneTouch, beaten, adv, xg, goal }
//   start・shot は tick（m.t が start 以上 shot 以下の間が「発動中」。必ず shot のシュートで終わる）。goal はシュートから 5 秒以内の得点で true になる。
import { I, ST, ST_N, SP, PHASE, EV, NP, TICK_HZ, F_B, dirOf } from './consts.js';
import { TRAIT_BIT } from '../data/traits.js';
import { effVec, AB, NAB, GK_ANCHOR } from './abil.js';
import { COMBOS } from '../data/combos.js';

export const XT_WINDOW = 12 * TICK_HZ; // 崩しの長さの上限（tick）
export const XT_CAP = 3; // 1チーム1試合の回数の上限（早い順）。段階ごとの上限は XT_TIERS の cap
export const XT_MIN_PASS = 3, XT_MIN_OT = 1;
// 基準。T（連携 link の平均と能力の水準 abil。E1 SHOの決定 2026-12-11: 戦術理解は外した）の段階 tier が上がるほど、守備を外す数・xG がゆるくなる。
// base は T に届かないチーム（C だけで認定する）の基準。cap は、その段階のチームの回数の上限（省略は XT_CAP）。
export const XT_BASE = { beaten: 4, xg: 0.08 };
// 能力の水準の境目（lineupLevel。標準の強さ = 10）。E3（SHO 2026-12-11 A 案）: ゲーム内の2年目10月の実測（弱小 8.0・標準校 9.1・強豪 9.3。tools/xtlevel.js）から。
// 連携の境目（XT_TIERS の link）も同じ日に実測の分布（10月 約45%）から下げた（連携の育ち方は変えない）。経緯は docs/log/2026-12-11 の E3 の作業メモ
export const ABIL1 = 8.9, ABIL2 = 9.21, ABIL3 = 9.52; // v66: AB_C 1.03→0.9 に合わせて動かした（式 新 = 9.901 + (0.9/1.03)×(旧 − 9.901)）。v64: AB_C 1.16→1.03 に合わせて動かした（旧 8.6/9.0/9.4。式 新 = 9.901 + (1.03/1.16)×(旧 − 9.888)。9.888・9.901 は能力が全部10のチームの lineupLevel）
export const XT_TIERS = [
  { link: 0.40, abil: ABIL1, beaten: 4, xg: 0.08 },
  { link: 0.45, abil: ABIL2, beaten: 3, xg: 0.08 },
  { link: 0.55, abil: ABIL3, beaten: 2, xg: 0.03, cap: 5 }, // SHOの決定 2026-12-01
];
const GOAL_T = 5 * TICK_HZ, EPS = 1e-9;

// opt = { teams: [0, 1], unlockT: [true, true], cap, base, tiers, all }
//   unlockT … チーム0・1の順。false のチームは T と T+C を出さず、C だけ（基準・上限も T なしと同じ）。試合の入力ではないので、
//             再生・作り直しでも同じ値を渡すこと。省略は両チーム true。
//   cap を渡すと全段階の上限をその値にする（試験用）。all = true は測定用（認定せず、流れの中の崩し→シュートを全部 m.xt.seqs に残す）
export function enableExtreme(m, opt = {}) {
  const unlockT = opt.unlockT ?? [true, true];
  if (!Array.isArray(unlockT) || unlockT.length !== 2 || unlockT.some((v) => typeof v !== 'boolean')) throw new Error('unlockT は [チーム0, チーム1] の true/false');
  m.xt = {
    teams: opt.teams || [0, 1], unlockT: unlockT.slice(), cap: opt.cap ?? null, base: opt.base || XT_BASE, tiers: opt.tiers || XT_TIERS,
    events: [], hist: [[], []], seqs: opt.all ? [] : null,
  };
  return m;
}
export function snapshotExtreme(m) {
  const x = m.xt;
  return { events: structuredCloneJson(x.events), hist: structuredCloneJson(x.hist) };
}
export function restoreExtreme(m, s) {
  m.xt.events = structuredCloneJson(s.events); m.xt.hist = structuredCloneJson(s.hist);
}
function structuredCloneJson(v) { return JSON.parse(JSON.stringify(v)); }

// 能力の水準（E1）: 選手1人 = 実効値 effVec の平均。外野手は GK 専用5項目を除く27項目、GK（持ち場0）は GK 専用5項目を「基準 − 10」だけ下げた値
// （標準の選手・標準の GK = 10）。v は effVec の結果（32個）。入力の能力（調子・疲労・適性を含む試合の入力そのもの）から作り、特性の上乗せは入れない。
const GK_K = Object.keys(GK_ANCHOR).map((n) => AB[n]), GK_OFF = Object.values(GK_ANCHOR).reduce((a, b) => a + b - 10, 0);
export function playerLevel(v, gk) {
  let s = 0;
  if (gk) { for (const q of GK_K) s += v[q]; return (s - GK_OFF) / GK_K.length; }
  for (let q = 0; q < NAB; q++) if (!GK_K.includes(q)) s += v[q];
  return s / (NAB - GK_K.length);
}
// 11人の能力（入力の 32 個の配列か数値。枠 0 = GK）の水準の平均
export function lineupLevel(abs) { let s = 0; for (let n = 0; n < 11; n++) s += playerLevel(effVec(abs[n]), n === 0); return s / 11; }
// T の段階（0 = 届かない）。link = 11人の組の連携の平均（55組）、abil = lineupLevel。試合の判定（teamTier）とスタメンの見込み（sim）が同じこの式を使う
export function tierOf(link, abil, tiers = XT_TIERS) {
  let t = 0;
  while (t < tiers.length && link >= tiers[t].link - EPS && abil >= tiers[t].abil - EPS) t++;
  return t;
}
// 出場中の席 i の入力の能力（役割の変更・入れ替えの差し替え abx が優先。setPlayerAb と同じ）
const inputAb = (m, i) => { const o = m.N[I.OCC + i], T = m.input.teams[m.team[i]]; return m.abx?.[i] || (o >= 0 ? T.bench[o] : T.players[o === -1 ? m.slot[i] : -2 - o]).ab; };
// チーム k の T の段階（0 = 届かない）。退場などで11人そろわないときは 0
export function teamTier(m, k, tiers = XT_TIERS) {
  let link = 0;
  const abs = [];
  for (let s = 0; s < 11; s++) {
    const i = k * 11 + s;
    if (m.N[I.CARD + i] === 2) return 0;
    abs.push(inputAb(m, i));
    for (let u = s + 1; u < 11; u++) link += m.lk[i * NP + k * 11 + u];
  }
  return tierOf(link / 55, lineupLevel(abs), tiers);
}
// 触れた選手（席）の中で成立する組。2人が別々で、それぞれ組の片方の特性を持つ
export function combosAmong(m, seats) {
  const out = [];
  for (const c of COMBOS) {
    const a = TRAIT_BIT[c.a], b = TRAIT_BIT[c.b];
    if (seats.some((i) => (m.trt[i] & a) !== 0 && seats.some((j) => j !== i && (m.trt[j] & b) !== 0))) out.push(c.id);
  }
  return out;
}
const personId = (m, i) => { const o = m.N[I.OCC + i], T = m.input.teams[m.team[i]]; return (o >= 0 ? T.bench[o] : T.players[o === -1 ? m.slot[i] : -2 - o]).id; };

// stepMatch の最後（m.t が進んだあと）に呼ぶ
export function extremeTick(m) {
  const x = m.xt, now = m.t, N = m.N;
  while (x.events.length && x.events[x.events.length - 1].shot >= now - 1) x.events.pop(); // 巻き戻した試合を進め直すとき
  const shot = [null, null], goals = [];
  for (let q = m.log.length - 1; q >= 0 && m.log[q][0] >= now - 1; q--) {
    const e = m.log[q];
    if (e[1] === EV.SHOT && e[7] === 0) shot[e[2]] = e;
    else if (e[1] === EV.GOAL) goals.push(e);
  }
  // 指示・配置・負傷交代の指定が変わった tick より前は、数えない。表示中に「始まりから発動中」にできない場面を作らないため
  let changed = false;
  for (const c of m.input.changes) if (c.t === now - 1 && c.type !== 'sub') changed = true;
  for (const k of x.teams) {
    let hist = x.hist[k];
    if (changed || (hist.length && hist[hist.length - 1].t !== now - 1)) hist = x.hist[k] = [];
    const e = shot[k];
    const dead = N[I.PHASE] !== PHASE.LIVE || N[I.SETP] !== SP.NONE || N[I.POSS] !== k;
    if (dead && !e) { if (hist.length) x.hist[k] = []; continue; }
    const dir = dirOf(N, k), bx = m.F[F_B] * dir, o0 = (1 - k) * 11;
    let ahead = 0;
    for (let j = o0 + 1; j < o0 + 11; j++) if (N[I.CARD + j] !== 2 && m.px[j] * dir > bx) ahead++;
    const last = N[I.LAST];
    hist.push({ t: now, bx, ahead, pass: N[I.ST + k * ST_N + ST.PASSOK], ot: N[I.ST + k * ST_N + ST.OT], touch: last >= 0 && m.team[last] === k ? last : -1 });
    while (hist.length && hist[0].t < now - XT_WINDOW) hist.shift();
    if (!e) continue;
    judge(m, k, hist, e);
    x.hist[k] = [];
  }
  for (const g of goals) for (const ev of x.events) if (ev.k === g[2] && g[0] >= ev.shot && g[0] < ev.shot + GOAL_T) ev.goal = true;
}

function judge(m, k, hist, e) {
  const x = m.xt;
  // 始まり = 窓の中で最初にパスがつながる 2 秒前
  const first = hist.findIndex((h) => h.pass > hist[0].pass);
  let a = 0;
  if (first > 0) { const t0 = hist[first].t - 2 * TICK_HZ; while (hist[a].t < t0) a++; }
  const h0 = hist[a], h1 = hist[hist.length - 1], seats = [];
  for (let q = a; q < hist.length; q++) { const i = hist[q].touch; if (i >= 0 && !seats.includes(i)) seats.push(i); }
  const s = { start: h0.t, shot: e[0], passes: h1.pass - h0.pass, oneTouch: h1.ot - h0.ot, beaten: h0.ahead - h1.ahead, adv: Math.round(h1.bx - h0.bx) || 0 /* -0 を 0 に（JSON で -0 が 0 になり、記録の再生と比べて食い違うため） */, xg: e[4] };
  const tier = x.unlockT[k] ? teamTier(m, k, x.tiers) : 0;
  if (x.seqs) { x.seqs.push({ k, ...s, seats, tier }); return; }
  if (s.passes < XT_MIN_PASS || s.oneTouch < XT_MIN_OT) return;
  let n = 0;
  for (const ev of x.events) if (ev.k === k) n++;
  const th = tier ? x.tiers[tier - 1] : x.base;
  if (n >= (x.cap ?? (tier ? th.cap : undefined) ?? XT_CAP)) return; // 上限は、そのシュートの時点の段階のもの
  if (s.beaten < th.beaten || s.xg < th.xg) return;
  const combos = combosAmong(m, seats);
  if (!tier && !combos.length) return;
  x.events.push({ k, n: n + 1, ...s, kind: tier ? (combos.length ? 'TC' : 'T') : 'C', tier, combos, players: seats.map((i) => ({ seat: i, id: personId(m, i) })), goal: false });
}

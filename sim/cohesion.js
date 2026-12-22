// 戦術浸透と連携の育成（SHO の指示 2026-11-22。エンジンの入力 fam・link は v38 で用意済み）。
// state.club.cohesion = { fam: {スタイルid: {選手id: 0〜1}}, link: {'idA|idB': 0〜1（idA<idB）} }。無い（古いセーブ）ときは全部「身についている」＝従来と同じ。
// 浸透（SCHEMA 25〜。docs/design/cohesion-by-style.md）: 戦術画面の6つのスタイル（data/tacticStyles.js）ごとの選手の理解度。
//   いまのチーム指示（12項目）を6つへの重み w に分け（L1 距離の4乗の逆数。プリセットの上ならそのスタイルだけ）、習熟＝Σ w_i f_i。
//   練習・試合の伸びは重みで配り、重みの小さいスタイルは毎週少しずつ下がる。陣形・配置には関係しない。相手校は常に 1。
// 連携: 選手2人の息の合い方。練習を一緒にする・同じ試合に同時に出ると伸び（同学年は速い）、毎週少しずつ下がる。
import { TACTICS, normTactics } from '../data/tactics.js';
import { TACTIC_STYLES, TACTIC_STYLE_IDS } from '../data/tacticStyles.js';

export const FAM_START = .5, FAM_NEW = .5, LINK_MIN = .02; // SHO 2026-11-23: 初期50%・半年で75%・1年で90%・2年で100%に近づく（下の FAM_RATE で指数的に近づける）
export const FAM_RATE = .9; // 標準的な練習量（週に戦術練習3コマ＋試合1つ）で、残り(1-f)の約2.3%/週＝半年で50→約73%（G6-2 の実測）
export const K_FAM = { tactics: .0035, scrimmage: .0025, other: .0004, match: .015, decay: .004 }; // 1コマ・90分・1週あたりの増減
export const FAM_NONE = new Set(['physical', 'running']); // 体力系の練習: 戦術の浸透は伸びない（連携は伸びる。SHO 2026-12-22）
export const K_LINK = { tactics: .0012, scrimmage: .0012, other: .0004, match: .012, decay: .995, same: 1.5, mixed: .7 };
export const STYLE_POW = 4, STYLE_MIN_W = .01; // 重みの指数・これより小さい重みのスタイルへは伸びを配らない（保存を増やさない）
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000;
export const pairKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;

export const emptyCohesion = () => ({ fam: {}, link: {} });
// 使用中の戦術の陣形の名前（陣形を替えた日の記録・会話の話題に使う。浸透には使わない）
export const tacticKey = state => state.club.tactics.find(t => t.id === state.club.lineup.tactic)?.shape?.def || '4-4-2';
// 使用中の戦術のチーム指示
export const currentTactics = state => normTactics(state.club.tactics.find(t => t.id === state.club.lineup.tactic)?.team);
const here = (state, p) => p.school === state.ownSchool && p.status !== 'graduate';

const ON = TACTICS.filter(t => t.on).map(t => t.key);
const PRESETS = TACTIC_STYLES.map(s => normTactics(s.tac));
const dist = (a, b) => ON.reduce((sum, k) => sum + Math.abs(a[k] - b[k]), 0);
// チーム指示 → {スタイルid: 重み}（合計1）。プリセットちょうどならそのスタイルだけが 1。
export function styleWeights(tactics) {
  const t = normTactics(tactics), d = PRESETS.map(p => dist(t, p)), hit = d.indexOf(0);
  if (hit >= 0) return Object.fromEntries(TACTIC_STYLE_IDS.map((id, i) => [id, i === hit ? 1 : 0]));
  const w = d.map(x => 1 / x ** STYLE_POW), sum = w.reduce((a, b) => a + b, 0);
  return Object.fromEntries(TACTIC_STYLE_IDS.map((id, i) => [id, w[i] / sum]));
}
// 一番重いスタイルの id（表示・減衰の基準）
export const mainStyle = w => TACTIC_STYLE_IDS.reduce((a, b) => w[b] > w[a] ? b : a);
const weightsOf = x => x && typeof x === 'object' && TACTIC_STYLE_IDS.every(id => typeof x[id] === 'number') ? x : styleWeights(x);
// 選手の習熟。tactics はチーム指示（または styleWeights の結果）。省略はいまの戦術。
// 一番重いスタイルの値を基準に差を足す（全スタイルが同じ値なら丸めの誤差なくその値になる）。
export const famOf = (state, id, tactics) => {
  const c = state.club.cohesion; if (!c) return 1;
  const w = weightsOf(tactics === undefined ? currentTactics(state) : tactics), main = mainStyle(w);
  const f = s => c.fam[s]?.[id] ?? FAM_NEW, base = f(main);
  return clamp(TACTIC_STYLE_IDS.reduce((v, s) => s === main || !w[s] ? v : v + w[s] * (f(s) - base), base), 0, 1);
};
export const linkOf = (state, a, b) => state.club.cohesion?.link?.[pairKey(a, b)] || 0;
const mult = (state, a, b) => state.persons[a]?.grade === state.persons[b]?.grade ? K_LINK.same : K_LINK.mixed;
// 浸透を足す。direct=false（練習・試合）は残り(1-f)に比例して重みで配る。direct=true（会話）は重みのあるスタイルに d をそのまま足す。
export function addFam(state, id, tactics, d, direct = false) {
  const c = state.club.cohesion; if (!c || tactics === null) return;
  const w = weightsOf(tactics === undefined ? currentTactics(state) : tactics);
  for (const s of TACTIC_STYLE_IDS) {
    if (w[s] < STYLE_MIN_W) continue;
    const t = c.fam[s] ??= {}, f = t[id] ?? FAM_NEW;
    t[id] = r4(clamp(f + (direct ? d : d * w[s] * FAM_RATE * (1 - f)), 0, 1));
  }
}
export function addLink(state, a, b, d) {
  const c = state.club.cohesion; if (!c || a === b) return;
  const k = pairKey(a, b), v = r4(clamp((c.link[k] || 0) + d, 0, 1));
  if (v < .0005) delete c.link[k]; else c.link[k] = v;
}
// 練習1日。parts=その日の練習2コマ（{menu}。おすすめは選ばれた中身のメニュー）、ids=参加した（休み・離脱でない）選手。体力系のコマは、そのコマだけ浸透 0。
export function trainCohesion(state, parts, ids) {
  if (!state.club.cohesion) return;
  const kind = m => m === 'tactics' ? 'tactics' : m === 'scrimmage' ? 'scrimmage' : m === 'rest' || m === 'match' ? null : 'other';
  let f = 0, l = 0;
  for (const part of parts) { const k = kind(part.menu); if (k) { if (!FAM_NONE.has(part.menu)) f += K_FAM[k]; l += K_LINK[k]; } }
  if (!l) return;
  if (f) { const w = styleWeights(currentTactics(state)); for (const id of ids) addFam(state, id, w, f); }
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) addLink(state, ids[i], ids[j], l * mult(state, ids[i], ids[j]));
}
// 試合で使ったスタイルの重み（最初の指示と changes の type:'tac' を、使った時間で平均）。end=試合の最後の tick。
export function matchStyleWeights(input, end) {
  const segs = [[0, input.teams[0].tactics]];
  for (const c of input.changes || []) if (c.k === 0 && c.type === 'tac' && c.t < end) segs.push([Math.max(0, c.t), c.tactics]);
  segs.sort((a, b) => a[0] - b[0]);
  const out = Object.fromEntries(TACTIC_STYLE_IDS.map(id => [id, 0]));
  let total = 0;
  segs.forEach(([t, tac], i) => {
    const len = Math.max(0, (i + 1 < segs.length ? segs[i + 1][0] : end) - t); if (!len) return;
    const w = styleWeights(tac); total += len;
    for (const id of TACTIC_STYLE_IDS) out[id] += w[id] * len;
  });
  if (!total) return styleWeights(input.teams[0].tactics);
  for (const id of TACTIC_STYLE_IDS) out[id] /= total;
  return out;
}
// 試合1つ。appearances=Map(選手id → {ticks})（matchPlayerStats の結果）。weights=matchStyleWeights の結果（省略はいまの戦術）。
export function matchCohesion(state, appearances, weights) {
  if (!state.club.cohesion) return;
  const w = weights || styleWeights(currentTactics(state));
  const rows = [...appearances].filter(([id, s]) => s.ticks > 0 && state.persons[id]);
  for (const [id, s] of rows) addFam(state, id, w, K_FAM.match * Math.min(1, s.ticks / 108000));
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++)
    addLink(state, rows[i][0], rows[j][0], K_LINK.match * Math.min(1, Math.min(rows[i][1].ticks, rows[j][1].ticks) / 108000) * mult(state, rows[i][0], rows[j][0]));
}
// 毎週: 重みの小さいスタイルの浸透（0.004×(1−w/w_max)、下限 FAM_NEW）と連携が少し下がり、チームを離れた人の記録を消す。
export function decayCohesion(state) {
  const c = state.club.cohesion; if (!c) return;
  const there = id => { const p = state.persons[id]; return p && here(state, p); };
  const w = styleWeights(currentTactics(state)), top = w[mainStyle(w)];
  for (const [style, m] of Object.entries(c.fam)) {
    const dec = K_FAM.decay * (1 - (w[style] ?? 0) / top);
    for (const id of Object.keys(m)) {
      if (!there(id)) { delete m[id]; continue; }
      if (dec > 1e-9) m[id] = r3(Math.max(FAM_NEW, m[id] - dec));
    }
  }
  for (const [k, v] of Object.entries(c.link)) {
    const [a, b] = k.split('|'), nv = r4(v * K_LINK.decay);
    if (!there(a) || !there(b) || nv < .0005) delete c.link[k]; else c.link[k] = nv;
  }
}
// 試合の入力へ（prepareFriendly）。selection=スタメン11＋控え、tactics=その試合のチーム指示。1・無い値は入力に出さない。
export function cohesionInput(state, selection, tactics) {
  const c = state.club.cohesion; if (!c) return null;
  const w = styleWeights(tactics), fam = {}, link = [];
  for (const id of selection) { const v = famOf(state, id, w); if (v < .999) fam[id] = Math.round(v * 100) / 100; }
  for (let i = 0; i < selection.length; i++) for (let j = i + 1; j < selection.length; j++) {
    const v = linkOf(state, selection[i], selection[j]); if (v >= LINK_MIN) link.push([selection[i], selection[j], Math.round(v * 100) / 100]);
  }
  return { fam, link };
}
export function validCohesion(c) {
  const o = x => !!x && typeof x === 'object' && !Array.isArray(x), num = v => Number.isFinite(v) && v >= 0 && v <= 1;
  return c === undefined || o(c) && o(c.fam) && o(c.link) && Object.values(c.fam).every(m => o(m) && Object.values(m).every(num)) && Object.values(c.link).every(num) && Object.keys(c.link).every(k => /^[^|]+\|[^|]+$/.test(k));
}

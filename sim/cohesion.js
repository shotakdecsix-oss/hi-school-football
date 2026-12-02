// 戦術浸透と連携の育成（SHO の指示 2026-11-22。エンジンの入力 fam・link は v38 で用意済み）。
// state.club.cohesion = { fam: {戦術id: {選手id: 0〜1}}, link: {'idA|idB': 0〜1（idA<idB）} }。無い（古いセーブ）ときは全部「身についている」＝従来と同じ。
// 浸透: 使う陣形（'4-4-2' など。戦術の「型」）ごとの選手の理解度。練習（戦術練習・紅白戦が大きい）と、その陣形で出た試合で伸び、
//   使わない陣形は毎週少しずつ下がる。陣形を替える・新入生は低い値（FAM_NEW）から。最初の陣形は全員 FAM_START。相手校は常に 1。
// 連携: 選手2人の息の合い方。練習を一緒にする・同じ試合に同時に出ると伸び（同学年は速い）、毎週少しずつ下がる。
export const FAM_START = .5, FAM_NEW = .5, LINK_MIN = .02; // SHO 2026-11-23: 初期50%・半年で75%・1年で90%・2年で100%に近づく（下の FAM_RATE で指数的に近づける）
export const FAM_RATE = .9; // 標準的な練習量（週に戦術練習3コマ＋試合1つ）で、残り(1-f)の約2.6%/週＝半年で50→75%
export const K_FAM = { tactics: .0035, scrimmage: .0025, other: .0004, match: .015, decay: .004 }; // 1コマ・90分・1週あたりの増減
export const K_LINK = { tactics: .0012, scrimmage: .0012, other: .0004, match: .012, decay: .995, same: 1.5, mixed: .7 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000;
export const pairKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;

export const emptyCohesion = () => ({ fam: {}, link: {} });
export const tacticKey = state => state.club.tactics.find(t => t.id === state.club.lineup.tactic)?.shape?.def || '4-4-2';
const here = (state, p) => p.school === state.ownSchool && p.status !== 'graduate';
const defaultFam = c => Object.keys(c.fam).length === 0 ? FAM_START : FAM_NEW; // 最初に使う陣形だけ高い
export const famOf = (state, id, key) => {
  const c = state.club.cohesion;
  return !c || !key ? 1 : c.fam[key]?.[id] ?? defaultFam(c);
};
// 書き込みの前に呼ぶ: まだどの陣形も使っていなければ、いまの全員をその陣形で FAM_START にする。
function seed(state, key) {
  const c = state.club.cohesion;
  if (Object.keys(c.fam).length === 0) c.fam[key] = Object.fromEntries(Object.values(state.persons).filter(p => here(state, p)).map(p => [p.id, FAM_START]));
}
export const linkOf = (state, a, b) => state.club.cohesion?.link?.[pairKey(a, b)] || 0;
const mult = (state, a, b) => state.persons[a]?.grade === state.persons[b]?.grade ? K_LINK.same : K_LINK.mixed;
export function addFam(state, id, tactic, d, direct = false) {
  const c = state.club.cohesion; if (!c || !tactic) return;
  if (direct) seed(state, tactic);
  const t = c.fam[tactic] ??= {};
  const f = t[id] ?? FAM_NEW;
  t[id] = r4(clamp(f + (direct ? d : d * FAM_RATE * (1 - f)), 0, 1)); // 練習・試合では残りに比例して伸びる
}
export function addLink(state, a, b, d) {
  const c = state.club.cohesion; if (!c || a === b) return;
  const k = pairKey(a, b), v = r4(clamp((c.link[k] || 0) + d, 0, 1));
  if (v < .0005) delete c.link[k]; else c.link[k] = v;
}
// 練習1日。parts=その日の練習2コマ（{menu}）、ids=参加した（休み・離脱でない）選手。
export function trainCohesion(state, parts, ids) {
  if (!state.club.cohesion) return;
  const tactic = tacticKey(state), kind = m => m === 'tactics' ? 'tactics' : m === 'scrimmage' ? 'scrimmage' : m === 'rest' || m === 'match' ? null : 'other';
  let f = 0, l = 0;
  for (const part of parts) { const k = kind(part.menu); if (k) { f += K_FAM[k]; l += K_LINK[k]; } }
  if (!f) return;
  seed(state, tactic);
  for (const id of ids) addFam(state, id, tactic, f);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) addLink(state, ids[i], ids[j], l * mult(state, ids[i], ids[j]));
}
// 試合1つ。appearances=Map(選手id → {ticks})（matchPlayerStats の結果）。
export function matchCohesion(state, appearances, formation) {
  if (!state.club.cohesion) return;
  const tactic = formation || tacticKey(state);
  seed(state, tactic);
  const rows = [...appearances].filter(([id, s]) => s.ticks > 0 && state.persons[id]);
  for (const [id, s] of rows) addFam(state, id, tactic, K_FAM.match * Math.min(1, s.ticks / 108000));
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++)
    addLink(state, rows[i][0], rows[j][0], K_LINK.match * Math.min(1, Math.min(rows[i][1].ticks, rows[j][1].ticks) / 108000) * mult(state, rows[i][0], rows[j][0]));
}
// 毎週: 使っていない戦術の浸透と連携が少し下がり、チームを離れた人の記録を消す。
export function decayCohesion(state) {
  const c = state.club.cohesion; if (!c) return;
  const there = id => { const p = state.persons[id]; return p && here(state, p); };
  for (const [tactic, m] of Object.entries(c.fam)) for (const id of Object.keys(m)) {
    if (!there(id)) { delete m[id]; continue; }
    if (tactic !== tacticKey(state)) m[id] = r3(Math.max(FAM_NEW, m[id] - K_FAM.decay));
  }
  for (const [k, v] of Object.entries(c.link)) {
    const [a, b] = k.split('|'), nv = r4(v * K_LINK.decay);
    if (!there(a) || !there(b) || nv < .0005) delete c.link[k]; else c.link[k] = nv;
  }
}
// 試合の入力へ（prepareFriendly）。selection=スタメン11＋控え。1・無い値は入力に出さない。
export function cohesionInput(state, selection, formation) {
  const c = state.club.cohesion; if (!c) return null;
  const tactic = formation || tacticKey(state), fam = {}, link = [];
  for (const id of selection) { const v = famOf(state, id, tactic); if (v < .999) fam[id] = Math.round(v * 100) / 100; }
  for (let i = 0; i < selection.length; i++) for (let j = i + 1; j < selection.length; j++) {
    const v = linkOf(state, selection[i], selection[j]); if (v >= LINK_MIN) link.push([selection[i], selection[j], Math.round(v * 100) / 100]);
  }
  return { fam, link };
}
export function validCohesion(c) {
  const o = x => !!x && typeof x === 'object' && !Array.isArray(x), num = v => Number.isFinite(v) && v >= 0 && v <= 1;
  return c === undefined || o(c) && o(c.fam) && o(c.link) && Object.values(c.fam).every(m => o(m) && Object.values(m).every(num)) && Object.values(c.link).every(num) && Object.keys(c.link).every(k => /^[^|]+\|[^|]+$/.test(k));
}

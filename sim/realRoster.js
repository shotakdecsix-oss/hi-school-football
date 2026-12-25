// J1〜J3 の実名名簿（data/jleaguePlayers.js）から選手を作る。サクセスと Jリーグモードで共有。
// セーブの印 real = { data: 名簿の版, moves: { 選手の鍵: 移った先のクラブ名 | null } }。印の無いセーブ（この版より前に始めたもの）は架空の選手のまま。
// moves は移籍（第2段階）で動いた分だけの差分。今は空のまま。名簿そのものはセーブに持たない。
// 能力は名簿の値のまま。名簿に無い性格・逆足と、まだ届いていない顔・体重は生成値（顔・特性・体重は届いた分が data/ に入る）。
import { REAL_ID, REAL_SQUADS } from '../data/jleaguePlayers.js';
import { canonicalClub } from '../data/clubNames.js';
import { AB } from '../engine/abil.js';
import { POSITIONS, roleAbilityAverage } from './players.js';
import { squadStrength } from './national/roster.js';
import { dayFromDate } from './clock.js';
import { ageOn } from './success/born.js';
import { P, rand } from './success/rng.js';

export { REAL_ID };
export const newRealMark = () => ({ data: REAL_ID, moves: {} });
export const hasRealClub = (name) => Object.hasOwn(REAL_SQUADS, canonicalClub(name));
const keys = () => (keys.set ??= new Set(Object.values(REAL_SQUADS).flatMap((list) => list.map((r) => r[0]))));
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const validRealMark = (m) => m === undefined || obj(m) && m.data === REAL_ID && obj(m.moves) &&
  Object.entries(m.moves).every(([k, to]) => keys().has(k) && (to === null || hasRealClub(to)));

// クラブの名簿の行。mark の moves を反映する（抜けた選手を外し、入った選手を足す）
export function realRows(club, mark) {
  const name = canonicalClub(club), moves = mark?.moves ?? {};
  if (!Object.keys(moves).length) return REAL_SQUADS[name];
  const stay = REAL_SQUADS[name].filter((r) => !Object.hasOwn(moves, r[0]) || moves[r[0]] === name);
  const joined = Object.entries(REAL_SQUADS).flatMap(([from, list]) => (from === name ? [] : list.filter((r) => moves[r[0]] === name)));
  return [...stay, ...joined];
}
const hash = (text) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0; return h; };
function person(seed, row, no) {
  const [key, , first, rest, ymd, role, apt, ab, h, foot, , , traits, weight] = row, tid = `real:${key}`;
  const born = dayFromDate(Math.floor(ymd / 10000), Math.floor(ymd / 100) % 100, ymd % 100);
  const p = {
    id: key, name: [first, rest], kana: ['', ''], born,
    face: { seed: hash(key), inherit: null },
    pers: Object.fromEntries(['amb', 'coop', 'local', 'acad', 'work', 'clutch', 'stab', 'inj'].map((k, n) => [k, rand(seed, P.matePers, tid, n, 30, 70)])),
    pot: 0, growth: 'normal',
    play: {
      no, mainPosition: role, pos: Object.fromEntries(POSITIONS.map((pos, k) => [pos, apt[k]])), ab: [...ab], traits: [...traits],
      cond: { form: 0, fatigue: 0, morale: 50, injury: null },
      body: { h, w: weight || Math.round((h - 100) * 0.9), foot, weak: rand(seed, P.mateBody, tid, 2, 2, 8) },
      season: { apps: 0, min: 0, g: 0, a: 0 },
    },
  };
  p.pot = Math.round(Math.min(200, roleAbilityAverage(p.play.ab, role) + Math.max(0, 24 - ageOn(born, 0)) * 3));
  return p;
}
// 背番号が空欄（0）の選手は、クラブの空いている小さい番号
function numbers(rows) {
  const used = new Set(rows.map((r) => r[1]));
  return rows.map((r) => { if (r[1]) return r[1]; let n = 1; while (used.has(n)) n++; used.add(n); return n; });
}
export function realPlayers(seed, club, mark) {
  const rows = realRows(club, mark), no = numbers(rows);
  return rows.map((r, i) => person(seed, r, no[i]));
}
// クラブの強さ（移籍前の名簿で、GK1人＋総合力の高い10人の平均を整数に）
const strengths = new Map();
export function realStrength(club) {
  const name = canonicalClub(club);
  if (!strengths.has(name)) strengths.set(name, Math.round(squadStrength(realPlayers(0, name))));
  return strengths.get(name);
}
export const isStarter = (club, id) => realRows(club).some((r) => r[0] === id && r[11] === 1);
// 強さの変化分を一律に足し引きする（GK 専用の能力は外野手では動かさない）。0 なら名簿の値のまま
export function shiftPlayers(players, shift) {
  if (shift) for (const p of players) {
    p.play.ab = p.play.ab.map((v, i) => (i >= AB.GKR && p.play.mainPosition !== 'GK' ? v : Math.max(10, Math.min(200, v + shift))));
    p.pot = Math.max(0, Math.min(200, p.pot + shift));
  }
  return players;
}
// size 人を選ぶ: GK を2人 → 名簿の先発11 → quota（位置ごとの目安）に足りない位置から → 残りは総合力の順。
// have は先に決まっている人の位置ごとの数（卒業生）。
export function pickBalanced(club, players, size, quota, have = {}) {
  const starters = new Set(realRows(club).filter((r) => r[11] === 1).map((r) => r[0]));
  const ovr = (p) => roleAbilityAverage(p.play.ab, p.play.mainPosition);
  const rest = [...players].sort((a, b) => starters.has(b.id) - starters.has(a.id) || ovr(b) - ovr(a) || a.id.localeCompare(b.id));
  const out = [], count = (pos) => (have[pos] ?? 0) + out.filter((p) => p.play.mainPosition === pos).length;
  const take = (p) => { out.push(p); rest.splice(rest.indexOf(p), 1); };
  while (out.length < size && count('GK') < 2 && rest.some((p) => p.play.mainPosition === 'GK')) take(rest.find((p) => p.play.mainPosition === 'GK'));
  while (out.length < size && rest.some((p) => starters.has(p.id))) take(rest.find((p) => starters.has(p.id)));
  while (out.length < size && rest.length) {
    const short = POSITIONS.filter((pos) => (quota[pos] ?? 0) > count(pos) && rest.some((p) => p.play.mainPosition === pos))
      .sort((a, b) => (quota[b] - count(b)) - (quota[a] - count(a)));
    take(short.length ? rest.find((p) => p.play.mainPosition === short[0]) : rest[0]);
  }
  return out;
}

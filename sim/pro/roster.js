// 名簿づくり: 高校の卒業生の一覧・写し取りと、架空の選手での穴埋め。
// school は高校モードの状態（store.peek やファイルで読んだもの）。読むだけで、書き換えない（返すものはすべて複製）。
import { primaryPosition, roleScore } from '../players.js';
import { playerTraits } from '../friendly.js';
import { bornFor, ageOn } from '../success/born.js';
import { createClubPlayer, overall } from '../success/player.js';
import { entryOf, startPoint } from '../success/alumni.js';
import { DEPTH, squadStrength } from '../success/club.js';
import { AB } from '../../engine/abil.js';
import { THRESH, CLUB_CENTER } from '../success/consts.js';
import { QUOTA, SQUAD_SIZE, ALUMNI_MAX, START_LEVEL, PP } from './consts.js';
import { randomInt } from '../rng.js';
import { validKit } from '../../data/kits.js';
import { realPlayers, pickBalanced } from '../realRoster.js';

const FOOTBALL = ['professionalFootball', 'universityFootball', 'communityFootball'];
export const proId = (id) => `pro:${id}`;
export const schoolNameOf = (school) => school.schools[school.ownSchool]?.name ?? '';
export const schoolYear = (school) => 2026 + Math.floor(school.clock.day / 365.25);

// 卒業生の一覧（全員呼べる）。blank: サッカーを続けなかった・引退した（能力は記録のまま）
export function listGraduates(school) {
  return Object.entries(school.archive.alumni ?? {}).map(([id, a]) => {
    const p = school.persons[id];
    if (!p) return null;
    const blank = a.end !== undefined || !FOOTBALL.includes(a.grad.role);
    const age = a.end === undefined ? a.cur.age : Math.max(a.cur.age, ageOn(p.born, school.clock.day));
    return { id, name: [...p.name], face: structuredClone(p.face), position: primaryPosition(p), ovr: Math.round(roleScore(p)), age, year: a.grad.year, blank };
  }).filter(Boolean).sort((x, y) => y.ovr - x.ovr || x.id.localeCompare(y.id));
}
function copyGraduate(school, row, no) {
  const p = school.persons[row.id], ab = p.play.ab.map(Math.round), dev = p.play.development;
  return {
    id: proId(row.id), name: [...p.name], kana: [...(p.kana ?? ['', ''])], born: bornFor(p.born, row.age),
    face: structuredClone(p.face), pers: structuredClone(p.pers), pot: p.pot, growth: p.growth,
    play: {
      no, mainPosition: row.position, pos: { ...p.play.pos }, ab, traits: [...playerTraits(p)],
      cond: { form: 0, fatigue: 0, morale: 50, injury: null }, body: { ...p.play.body },
      season: { apps: 0, g: 0, a: 0 },
      ...(dev ? { development: structuredClone(dev) } : {}),
    },
    origin: { id: row.id, school: schoolNameOf(school), year: row.year, blank: row.blank, ...(validKit(school.schools[school.ownSchool]?.kit) ? { kit: structuredClone(school.schools[school.ownSchool].kit) } : {}) }, // kit は P5 の任意項目（出身校の色）
  };
}
// 強さ base（先発の平均）にそろえた架空の28人（ポジションごとの厚み順）。実際に使うのは足りない枠だけ。
function fictional(seed, used, base) {
  const out = [];
  let n = 0;
  for (const [role, count] of Object.entries(QUOTA)) for (let depth = 0; depth < count; depth++) {
    const id = proId(`f${++n}`), target = Math.round(base + DEPTH[Math.min(3, depth)] + randomInt(seed, PP.fill, id, 0, -4, 4));
    const age = 18 + randomInt(seed, PP.fill, id, 1, 0, 14);
    const p = createClubPlayer(seed, { key: 'pro', id, role, target, age, no: 1, usedNames: used });
    p.play.season = { apps: 0, g: 0, a: 0 };
    out.push({ role, depth, player: p });
  }
  // 相手クラブ（createTeammates）と同じく、28人そろいの先発の平均が base になるよう一律にずらす（GK専用の能力は外野手では動かさない）
  const shift = Math.round(base - squadStrength(out.map((f) => f.player)));
  for (const { player: p } of out) p.play.ab = p.play.ab.map((v, i) => (i >= AB.GKR && p.play.mainPosition !== 'GK' ? v : Math.max(10, Math.min(200, v + shift))));
  return out;
}
// 選んだ卒業生（最大25人）＋架空の選手で28人。背番号は GK→DF→MF→FW、同じ位置では総合力の順。
// real（{ club, mark }）があるときは、架空の代わりに実名の名簿から（先発11＋位置のバランス）。実名の選手の背番号は名簿のまま、卒業生は空いた番号。
export function buildRoster(seed, school, ids, level = START_LEVEL, base = THRESH[level] + CLUB_CENTER, real = null) {
  const rows = school ? listGraduates(school) : [];
  const chosen = ids.map((id) => rows.find((r) => r.id === id));
  if (chosen.some((r) => !r) || new Set(ids).size !== ids.length) throw new Error('卒業生の指定が不正です');
  if (chosen.length > ALUMNI_MAX) throw new Error(`卒業生は${ALUMNI_MAX}人までです`);
  const players = chosen.map((r) => copyGraduate(school, r, 1));
  const have = Object.fromEntries(Object.keys(QUOTA).map((role) => [role, players.filter((p) => p.play.mainPosition === role).length]));
  const order = Object.keys(QUOTA);
  const sorted = () => players.sort((a, b) => order.indexOf(a.play.mainPosition) - order.indexOf(b.play.mainPosition) || overall(b) - overall(a) || a.id.localeCompare(b.id));
  if (real) {
    const picked = pickBalanced(real.club, realPlayers(seed, real.club, real.mark), SQUAD_SIZE - players.length, QUOTA, have);
    for (const p of picked) p.id = proId(p.id);
    const used = new Set(picked.map((p) => p.play.no)), alumni = players.slice();
    let no = 1;
    for (const p of alumni) { while (used.has(no)) no++; p.play.no = no; used.add(no); }
    players.push(...picked);
    return sorted();
  }
  const pool = fictional(seed, new Set(players.map((p) => p.name.join('|'))), base);
  // 足りない位置の1人目から順に。GK は最低2人になるように最初に確保する
  const open = pool.filter((f) => f.depth < QUOTA[f.role] - have[f.role]);
  const rank = (f) => (f.role === 'GK' && have.GK + f.depth < 2 ? -1 : have[f.role] + f.depth);
  open.sort((a, b) => rank(a) - rank(b) || order.indexOf(a.role) - order.indexOf(b.role));
  players.push(...open.slice(0, SQUAD_SIZE - players.length).map((f) => f.player));
  sorted();
  players.forEach((p, i) => { p.play.no = i + 1; });
  return players;
}

// ── オフの獲得（B109 P2）: プロ入りした卒業生（高卒・大学経由）を、プロ入りしたときの年齢と能力で。記録が無い古いセーブは今の姿 ──
function proEntry(school, id) {
  const a = school.archive.alumni?.[id], p = school.persons[id];
  if (!a || !p || !entryOf(a)) return null;
  const point = startPoint(a, p);
  return point && { a, p, point };
}
function entryPlayer(school, id, pid) {
  const { a, p, point } = proEntry(school, id);
  const row = { id, position: primaryPosition(p), age: point.age, year: a.grad.year, blank: false };
  const player = copyGraduate(school, row, 1), ab = point.ab.map(Math.round);
  player.id = pid; player.play.ab = ab; player.origin.seed = school.meta.seed;
  if (player.play.development) player.play.development.ceiling = player.play.development.ceiling.map((v, i) => Math.max(v, ab[i]));
  return player;
}
// もう獲得できない卒業生（`高校のシード:元id`）。開始時の名簿と、これまでに獲得した人
export const takenKeys = (state) => new Set([...(state.signed ?? []),
  ...state.players.filter((p) => p.origin).map((p) => `${p.origin.seed ?? state.start?.seed}:${p.origin.id}`)]);
export function listProGraduates(school, state) {
  const taken = takenKeys(state);
  return Object.keys(school.archive.alumni ?? {}).filter((id) => proEntry(school, id) && !taken.has(`${school.meta.seed}:${id}`)).map((id) => {
    const p = entryPlayer(school, id, proId(id));
    return { id, name: [...p.name], face: p.face, position: p.play.mainPosition, age: ageOn(p.born, 0), ovr: Math.round(overall(p)), year: p.origin.year, blank: false };
  }).sort((x, y) => y.ovr - x.ovr || x.id.localeCompare(y.id));
}
export function signPlayer(school, id, season, used) {
  if (!proEntry(school, id)) throw new Error('プロ入りした卒業生ではありません');
  return entryPlayer(school, id, used.has(proId(id)) ? `pro:s${season}:${id}` : proId(id));
}

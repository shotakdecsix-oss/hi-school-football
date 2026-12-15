// 卒業生のキャリア（SHO の指示 2026-11-22）。進路は「年代全体（全国の同学年）での能力の順位」で決め、卒業後は毎年度末に追跡する。
// 段階 lv: 0 大学・社会人 → 1 J3 → 2 J2 → 3 J1 → 4 海外中堅 → 5 海外トップ → 6 世界のトップクラブ（日本代表は別に nt で持つ）。
// archive.alumni[id] = { grad: {year, score, rank, role, nr, ab?}, cur: {age, lv, nt, score, role, year}, log: [[年度, lv, nt, 総合力, 出来事], …], end?: 引退年度, pro?: {year, age, ab}, peak?: {year, age, score, ab} }
import { AB } from '../engine/abil.js';
import { randomInt, PURPOSE } from './rng.js';
import { roleScore, roleAbilityKeys, primaryPosition } from './players.js';
import { abilityCeiling } from './youthAbility.js';
import { highSchoolRank } from './playerPresentation.js';
import { addGenerationNotice } from './generation.js';
import { UNIVERSITIES, COMMUNITY, J1, J2, J3, OVERSEAS_MID, OVERSEAS_TOP, OVERSEAS_GIANT } from '../data/destinations.js';

export const LEVELS = ['大学・社会人', 'J3', 'J2', 'J1', '海外中堅リーグ', '海外トップリーグ', '世界のトップクラブ'];
export const EVENT_LABEL = { pro: 'プロ入り', gradpro: '卒業後プロ入り', up: 'ステップアップ', jump: '飛び級でステップアップ', down: 'カテゴリー降格', nt: '日本代表に選出', retire: '現役を引退', turnpro: '大学からプロ入り', work: '社会人・就職へ' };
// 経由組のプロ入り（turnpro）は卒業時の進路で呼び分ける（保存はしない）
export const eventLabel = (note, gradRole) => note === 'turnpro' && gradRole === 'communityFootball' ? '社会人からプロ入り' : EVENT_LABEL[note] || '';
// 全国の同学年（約5万人）での順位。総合力 → 順位の対応（高校レベル基準 S〜F の境目に合わせた）。点の間は順位の対数で直線に結ぶ。
const NR = [[140, 1], [105, 60], [92, 1000], [80, 5000], [68, 15000], [56, 30000], [44, 42000], [32, 48000], [20, 50000]];
export function nationalRank(score) {
  if (score >= NR[0][0]) return 1;
  for (let i = 1; i < NR.length; i++) if (score >= NR[i][0]) { const [s0, r0] = NR[i - 1], [s1, r1] = NR[i], t = (s0 - score) / (s0 - s1); return Math.round(Math.exp(Math.log(r0) + (Math.log(r1) - Math.log(r0)) * t)); }
  return 50000;
}
export const PRO_SLOTS = 60, UNIV_SLOTS = 12000, COMM_SLOTS = 24000; // 高校卒でプロへ進む人数・大学サッカー・社会人サッカーの順位の限度（全国の同学年）
const THRESH = [0, 84, 98, 112, 126, 140, 154]; // 各段階にいられる総合力の目安
export const NT_MIN = 122; // 日本代表の目安（J1 以上で）。サクセスの代表（sim/success/ntCall.js）も同じ値を使う
const r1 = x => Math.round(x * 10) / 10;
// 大学サッカー経由（B107。SHO 決定 2026-12-09）。GROWTH: プロ入り前（19〜22歳）の伸びの倍率。PRO: 22歳の [揺れを足した総合, プロ入りの確率%]（間は直線）。
export const UNIV = { GROWTH: .6, PRO: [[92, 0], [98, 3], [105, 10], [112, 30], [120, 65], [130, 90]] };
export function univProChance(noisy) {
  const t = UNIV.PRO;
  if (noisy < t[0][0]) return 0;
  for (let i = 1; i < t.length; i++) if (noisy < t[i][0]) { const [x0, y0] = t[i - 1], [x1, y1] = t[i]; return y0 + (y1 - y0) * (noisy - x0) / (x1 - x0); }
  return t.at(-1)[1];
}

// 一度でもプロ（J3 以上）に入った人（引退者も含む）。記録の段階から判定するので古いセーブでも使える。
export const isProAlumni = a => a.log.some(l => l[1] > 0);
// その日に届いた未読の卒業生報告から、プロ入りをまとめる（過去の日の報告は出さない）。
export const PRO_NOTES = ['gradpro', 'turnpro'];
export function proNews(state) {
  const notices = state.inbox.filter(e => e.kind === 'alumni' && !e.done && e.day === state.clock.day && e.params.items.some(i => PRO_NOTES.includes(i.note)));
  const rows = notices.flatMap(e => e.params.items.filter(i => PRO_NOTES.includes(i.note) && state.persons[i.id]).map(i => ({ ...i, year: e.params.year })));
  return rows.length ? { ids: notices.map(e => e.id), rows } : null;
}

// 卒業時の進路: 全国の同学年での順位（nr）＋志向（amb）・学力（acad）。
export function graduateRole(player) {
  const score = roleScore(player), nr = nationalRank(score), { amb, acad } = player.pers;
  const relevant = roleAbilityKeys(primaryPosition(player)), dev = player.play.development;
  const ceiling = dev ? relevant.reduce((sum, key) => sum + abilityCeiling(player, AB[key]), 0) / relevant.length : 0;
  let role;
  if (nr <= PRO_SLOTS && amb >= 50) role = 'professionalFootball';
  else if (nr <= UNIV_SLOTS || dev && nr <= UNIV_SLOTS * 1.6 && ceiling >= 110 && amb >= 55) role = 'universityFootball';
  else if (nr <= COMM_SLOTS && amb >= 55) role = 'communityFootball';
  else role = acad >= 57 ? 'university' : acad >= 44 ? 'vocational' : 'employment';
  return { role, nr, score };
}
const startLv = nr => nr <= 10 ? 3 : nr <= 30 ? 2 : 1; // プロで入る段階（J1・J2・J3）

export function startAlumni(state, p, year) {
  const alumni = state.archive.alumni ??= {}, { role, nr, score } = graduateRole(p);
  const football = ['professionalFootball', 'universityFootball', 'communityFootball'].includes(role);
  const lv = role === 'professionalFootball' ? startLv(nr) : 0;
  alumni[p.id] = { grad: { year, score: r1(score), rank: highSchoolRank(score), role, nr, ab: [...p.play.ab] }, cur: { age: 18, lv, nt: 0, score: r1(score), role, year },
    log: [[year, lv, 0, r1(score), role === 'professionalFootball' ? 'pro' : role === 'employment' || role === 'vocational' || role === 'university' ? 'work' : '']] };
  return role;
}

// 能力の年間の変化: 20代前半まで上限へ近づき（段階が高いほど速い）、29歳から身体能力が落ちる。
function growYear(state, p, age, lv, year, rate = 1) {
  const gap = age <= 19 ? .28 : age === 20 ? .22 : age === 21 ? .16 : age === 22 ? .12 : age <= 24 ? .06 : 0, boost = 1 + .06 * lv;
  for (let k = 0; k < p.play.ab.length; k++) {
    if (k >= AB.GKR && primaryPosition(p) !== 'GK') continue;
    const cap = Math.max(p.play.ab[k], abilityCeiling(p, k)), noise = randomInt(state.meta.seed, PURPOSE.careerGrow, p.id, year * 32 + k, -3, 3) / 10;
    let v = p.play.ab[k] + (cap - p.play.ab[k]) * Math.min(.6, gap * boost) * rate + noise;
    if (age >= 29 && ['SPD', 'ACC', 'AGI', 'STM'].some(n => AB[n] === k)) v -= (age - 28) * 1.2;
    p.play.ab[k] = Math.max(10, Math.min(200, Math.round(v)));
  }
}
// 年度末に、卒業済みの全員を1年進める。出来事は通知（alumni）にまとめる。
export function advanceAlumni(state, year) {
  const alumni = state.archive.alumni, events = [];
  if (!alumni) return events;
  for (const id of Object.keys(alumni).sort()) {
    const a = alumni[id], p = state.persons[id];
    if (!p || a.end !== undefined || a.grad.year >= year) continue;
    const football = ['professionalFootball', 'universityFootball', 'communityFootball'].includes(a.grad.role);
    const age = 18 + (year - a.grad.year), cur = a.cur;
    cur.age = age; cur.year = year;
    if (!football) continue; // 就職・進学（サッカーを続けない）は追跡しない
    const univ = a.grad.role === 'universityFootball' && cur.lv === 0 && cur.role !== 'professional' && age <= 22; // 大学にいる間（プロ入り前）
    growYear(state, p, age, cur.lv, year, univ ? UNIV.GROWTH : 1);
    const score = roleScore(p), noisy = score + randomInt(state.meta.seed, PURPOSE.careerStep, id, year, -6, 6), roll = randomInt(state.meta.seed, PURPOSE.careerStep, id, year * 4 + 1, 0, 99);
    let note = '', lv = cur.lv;
    if (a.grad.role !== 'professionalFootball' && cur.lv === 0 && cur.role !== 'professional') {
      // 大学・社会人から: 22歳（大学4年）でプロを目指す。大学は確率（UNIV.PRO）、外れたら社会人・就職
      if (age === 22 && a.grad.role === 'universityFootball') {
        if (randomInt(state.meta.seed, PURPOSE.careerUnivPro, id, year, 0, 9999) < univProChance(noisy) * 100) { lv = noisy >= THRESH[2] + 4 && roll < 25 ? 2 : 1; note = 'turnpro'; cur.role = 'professional'; }
        else { note = 'work'; cur.role = 'employment'; a.end = year; }
      } else if (age === 22 && a.grad.role === 'communityFootball' && noisy >= THRESH[1] + 4 && roll < 20) { lv = 1; note = 'turnpro'; cur.role = 'professional'; }
    } else {
      const next = lv < 6 ? THRESH[lv + 1] : Infinity, next2 = lv < 5 ? THRESH[lv + 2] : Infinity;
      if (noisy >= next2 + 6 && roll < 35) { lv += 2; note = 'jump'; }
      else if (noisy >= next && roll < 70) { lv += 1; note = 'up'; }
      else if (lv > 1 && noisy < THRESH[lv] - 14 && roll < 50) { lv -= 1; note = 'down'; }
      if (age >= 33 && randomInt(state.meta.seed, PURPOSE.careerStep, id, year * 4 + 2, 0, 99) < (age - 31) * 18 || age >= 38) { note = 'retire'; a.end = year; }
    }
    // 日本代表: J1 以上（海外含む）で水準に達していれば選出されることがある（毎年判定）
    let nt = cur.nt;
    if (a.end === undefined && lv >= 3 && score >= NT_MIN && randomInt(state.meta.seed, PURPOSE.careerStep, id, year * 4 + 3, 0, 99) < 30 + Math.min(40, score - NT_MIN)) { if (!nt) note = note || 'nt'; nt = 1; }
    else if (nt && (lv < 3 || score < NT_MIN - 8)) nt = 0;
    const was = cur.lv;
    cur.lv = lv; cur.nt = nt; cur.score = r1(score);
    a.log.push([year, lv, nt, r1(score), note]);
    if (nt && (!a.peak || r1(score) > a.peak.score)) a.peak = { year, age, score: r1(score), ab: [...p.play.ab] }; // 代表だった年で総合力が最も高い時点（B23 H-1。殿堂が読む）
    if (note === 'turnpro') a.pro = { year, age, ab: [...p.play.ab] }; // 大学・社会人経由のプロ入りの時点（B69）。高卒プロは grad.ab
    if (note || nt !== (a.log.at(-2)?.[2] ?? 0)) events.push({ id, note: note || (nt ? 'nt' : ''), from: was, to: lv, age });
    if (a.end !== undefined) cur.role = 'retired';
  }
  const items = events.filter(e => e.note);
  if (items.length) addGenerationNotice(state, 'alumni', { year, items: items.map(e => ({ id: e.id, note: e.note, from: e.from, to: e.to, age: e.age })) }, false);
  return events;
}
// 進路先の名前（実在。data/destinations.js）。保存しない: 選手・段階・その段階に入った年度から毎回決まる（同じ段階にいる間は同じ所属）。
// year=その年度の記録の年度（省略は最新）。戻り値は名前、サッカーを続けない・引退・就職のときは ''。
const POOLS = [null, J3, J2, J1, OVERSEAS_MID, OVERSEAS_TOP, OVERSEAS_GIANT];
export function destinationOf(state, id, year) {
  const a = state.archive.alumni?.[id];
  if (!a) return '';
  let i = year === undefined ? a.log.length - 1 : a.log.findIndex(l => l[0] === year);
  if (i < 0) return '';
  const lv = a.log[i][1], e = a.log[i];
  if (e[4] === 'retire' || e[4] === 'work') return '';
  const role = a.grad.role;
  if (lv === 0) {
    if (role === 'universityFootball') return UNIVERSITIES[Math.max(0, Math.min(UNIVERSITIES.length - 1, Math.floor(UNIVERSITIES.length * a.grad.nr / UNIV_SLOTS) + randomInt(state.meta.seed, PURPOSE.careerStep, id, 1000, -3, 3)))];
    if (role === 'communityFootball') return COMMUNITY[randomInt(state.meta.seed, PURPOSE.careerStep, id, 1001, 0, COMMUNITY.length - 1)];
    return '';
  }
  let j = i; while (j > 0 && a.log[j - 1][1] === lv) j--;
  const pool = POOLS[lv];
  return pool[randomInt(state.meta.seed, PURPOSE.careerStep, id, 2000 + a.log[j][0] * 10 + lv, 0, pool.length - 1)];
}
// grad.ab: 卒業時の能力、pro: 経由組のプロ入りの年（B69）。記録を足す前の人には無い。
const validAb = ab => Array.isArray(ab) && ab.length === 32 && ab.every(v => Number.isInteger(v) && v >= 10 && v <= 200);
const validPro = (pro, grad) => pro === undefined || !!pro && Number.isInteger(pro.year) && pro.year > grad.year && pro.age === 18 + pro.year - grad.year && validAb(pro.ab);
const validPeak = (peak, grad) => peak === undefined || !!peak && Number.isInteger(peak.year) && peak.year > grad.year && peak.age === 18 + peak.year - grad.year && Number.isFinite(peak.score) && validAb(peak.ab);
export function validAlumni(a, s) {
  return a === undefined || !!a && typeof a === 'object' && Object.entries(a).every(([id, r]) => s.persons[id] && Number.isInteger(r?.grad?.year) && Number.isFinite(r.grad.score) && (r.grad.ab === undefined || validAb(r.grad.ab)) && validPro(r.pro, r.grad) && validPeak(r.peak, r.grad) && Array.isArray(r.log) &&
    r.log.every(l => Array.isArray(l) && l.length === 5 && Number.isInteger(l[0]) && Number.isInteger(l[1]) && l[1] >= 0 && l[1] <= 6));
}

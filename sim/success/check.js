// 保存・読み込みの前の整合性チェック。
import { NAB } from '../../engine/abil.js';
import { POSITIONS } from '../players.js';
import { STYLES } from '../../data/styles.js';
import { validDevelopment } from '../youthAbility.js';
import { validMatchInput } from '../friendly.js';
import { validateInjury } from '../injuries.js';
import { validPlayerMood } from '../playerMood.js';
import { SUB_MATCH_MIN, CUPS, CUP_STAGES, TRANSFER, TRANSFER_KINDS } from './consts.js';
import { FORMAT, VERSION, PHASES, ROLES, REQUESTS, CLUBS, ROUNDS, DAYS_PER_WEEK, SQUAD_COUNT, FOCUS_WEEKS, GAUGE_MAX, LEARN_MAX, CAMP_WEEKS, CAMP_FOCUS, LV_MAX, LV_GAUGE } from './consts.js';
import { seasonStartDay, openingDay } from './days.js';
import { validGrowth } from './growth.js';
import { SCENES } from './scenes.js';
import { validPlan } from './practice.js';
import { validTalk } from './interview.js';
import { validHeroArc } from './arc.js';
import { validNt } from './nt.js';
import { validRealMark } from '../realRoster.js';

const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const player = (p) => obj(p) && typeof p.id === 'string' && Array.isArray(p.name) && p.name.length === 2 && obj(p.face) && obj(p.pers) && obj(p.play) &&
  POSITIONS.includes(p.play.mainPosition) && obj(p.play.pos) && POSITIONS.every((k) => int(p.play.pos[k], 0, 20)) &&
  Array.isArray(p.play.ab) && p.play.ab.length === NAB && p.play.ab.every((v) => int(v, 0, 200)) && obj(p.play.cond) && Array.isArray(p.play.traits) &&
  int(p.play.cond.form, -3, 3) && int(p.play.cond.fatigue, 0, 100) && validPlayerMood(p.play.cond) && validateInjury(p.play.cond.injury);
// 特性のレベルとレベルのゲージ（任意項目。無いセーブは全部 Lv1・0。B41 第2段）。キーは習得済みの特性
const levels = (h) => (h.traitLv === undefined || obj(h.traitLv) && Object.entries(h.traitLv).every(([id, lv]) => h.play.traits.includes(id) && int(lv, 2, LV_MAX))) &&
  (h.lvGauge === undefined || obj(h.lvGauge) && Object.entries(h.lvGauge).every(([id, n]) => {
    const lv = h.traitLv?.[id] ?? 1;
    return h.play.traits.includes(id) && lv < LV_MAX && int(n, 1, LV_GAUGE[lv - 1]);
  }));
const training = (h) => (h.focus === null || obj(h.focus) && Object.hasOwn(SCENES, h.focus.scene) && int(h.focus.weeks, 1, FOCUS_WEEKS)) &&
  obj(h.gauge) && Object.entries(h.gauge).every(([id, n]) => SCENES[id]?.kind === 'trait' && int(n, 1, GAUGE_MAX)) &&
  (h.traitDrills === undefined || int(h.traitDrills, 0, 100000)) && // 特性を練習した回数（任意項目。無いセーブは 0 回。B71）
  h.play.traits.length <= LEARN_MAX && h.play.traits.every((id) => SCENES[id]?.kind === 'trait') &&
  Array.isArray(h.bank) && h.bank.length === NAB && h.bank.every((n) => int(n, 0, 999999));

// 出身（卒業生で始めた主人公だけが持つ。B69）
const originOk = (o) => o === undefined || obj(o) && typeof o.school === 'string' && int(o.year, 1, 9999) && ['high', 'univ', 'community'].includes(o.from) &&
  typeof o.club === 'string' && int(o.level, 1, 3) && ['grad', 'pro', 'current'].includes(o.start);
const score = (g) => Array.isArray(g) && g.length === 2 && g.every((n) => int(n, 0, 99));
const heroRecord = (h) => obj(h) && ['start', 'bench', 'out', 'injured', 'nt'].includes(h.status) && Number.isFinite(h.min) && h.min >= 0 &&
  (h.stats === null || obj(h.stats) && Object.values(h.stats).every(Number.isFinite)) && Array.isArray(h.cues) && h.cues.every((c) => Array.isArray(c) && c.every(Number.isFinite));
const request = (q, position) => q === null || obj(q) && REQUESTS[position].includes(q.id) && typeof q.met === 'boolean';
const report = (r, position) => r === null || obj(r) && request(r.request, position) && request(r.season, position) &&
  (r.focus === null || Object.hasOwn(SCENES, r.focus)) && Array.isArray(r.fruits) && r.fruits.every((t) => int(t, 0, 1e7)) &&
  (r.rating === null || r.rating >= 4 && r.rating <= 10 && Number.isInteger(r.rating * 2)) &&
  obj(r.eval) && int(r.eval.before, 0, 100) && int(r.eval.after, 0, 100) && (r.eval.parts === null || obj(r.eval.parts) && Object.values(r.eval.parts).every(Number.isInteger)) &&
  int(r.rank, 1, CLUBS) && Array.isArray(r.gains) && r.gains.every((g) => Array.isArray(g) && g.length === 3 && int(g[0], 0, NAB - 1) && int(g[1], 0, 200) && int(g[2], 0, 200)) &&
  Array.isArray(r.learned) && r.learned.every((id) => SCENES[id]?.kind === 'trait');
// 試合の記録は節の順で、今季ぶんだけ（前の季は history に要約して捨てる）。直近の1本の再生記録 lastMatch は前の季のものが残ってよい。
// 簡易モデルの試合（simple: true。メンバー外・欠場の週）は再生記録を持たないので、lastMatch はエンジンで回した最後の節（無ければ前の季のまま）。
function matchRecords(s) {
  const position = s.hero.play.mainPosition;
  if (!Array.isArray(s.matches) || s.matches.some((m, i) => !obj(m) || !report(m.report, position) || !int(m.round, 0, s.round - 1) || m.season !== s.season || i && m.round <= s.matches[i - 1].round ||
      !score(m.score) || !heroRecord(m.hero) || m.simple !== undefined && (m.simple !== true || !['out', 'injured', 'nt'].includes(m.hero.status) || m.hero.min !== 0))) return false;
  if (s.matches.length && s.matches.at(-1).round !== s.round - 1) return false;
  const last = s.lastMatch, real = s.matches.filter((m) => !m.simple);
  if (last === null) return real.length === 0;
  return obj(last) && Number.isInteger(last.engine) && typeof last.check === 'string' && int(last.season, 1, s.season) && int(last.round, 0, ROUNDS - 1) &&
    (real.length === 0 ? last.season < s.season : last.season === s.season && last.round === real.at(-1).round) &&
    validMatchInput(last.input, last.engine) && Array.isArray(last.events);
}
// サブ組の試合の記録（今季ぶん・節の順）。本戦の出場が30分未満だった節にだけある
const subReport = (r, position) => obj(r) && (r.focus === null || Object.hasOwn(SCENES, r.focus)) && r.request !== null && request(r.request, position) &&
  (r.rating === null || r.rating >= 4 && r.rating <= 10 && Number.isInteger(r.rating * 2)) && Array.isArray(r.fruits) && r.fruits.every((t) => int(t, 0, 1e7)) &&
  obj(r.eval) && int(r.eval.before, 0, 100) && int(r.eval.after, 0, 100) && r.eval.after >= r.eval.before && obj(r.eval.parts) && Object.values(r.eval.parts).every(Number.isInteger);
const subRecords = (s) => s.subMatches.every((m, i) => obj(m) && m.season === s.season && int(m.round, 0, s.round - 1) && (!i || m.round > s.subMatches[i - 1].round) &&
  typeof m.opponent === 'string' && score(m.score) && heroRecord(m.hero) && m.hero.status === 'start' && subReport(m.report, s.hero.play.mainPosition) &&
  s.matches.find((x) => x.round === m.round)?.hero.min < SUB_MATCH_MIN);
// カップ戦の記録（今季ぶん）。score は [自クラブ, 相手]。大会ごとに、段階の順に続けて（敗退のあとは無い）、日程の週が過ぎた段階ぶんだけ（勝ち残っているかぎり全部）ある
const cupReport = (r, position) => r === null || obj(r) && (r.focus === null || Object.hasOwn(SCENES, r.focus)) && request(r.request, position) && Array.isArray(r.fruits) &&
  (r.rating === null || r.rating >= 4 && r.rating <= 10 && Number.isInteger(r.rating * 2)) && obj(r.eval) && int(r.eval.before, 0, 100) && int(r.eval.after, 0, 100) && r.eval.after >= r.eval.before;
function cupRecords(s) {
  if (!Array.isArray(s.cupMatches)) return false;
  const ok = s.cupMatches.every((m, i) => obj(m) && m.season === s.season && Object.hasOwn(CUPS, m.cup) && int(m.stage, 0, CUP_STAGES.length - 1) && CUPS[m.cup].weeks[m.stage] === m.week &&
    int(m.week, 0, s.round - 1) && (!i || m.week > s.cupMatches[i - 1].week) && int(m.home, 0, CLUBS - 1) && int(m.away, 0, CLUBS - 1) && m.home !== m.away && score(m.score) &&
    (m.pk === null || score(m.pk) && m.pk[0] !== m.pk[1] && m.score[0] === m.score[1]) && typeof m.won === 'boolean' && (m.score[0] === m.score[1] || m.won === m.score[0] > m.score[1]) &&
    (m.pk === null || m.won === m.pk[0] > m.pk[1]) && heroRecord(m.hero) && cupReport(m.report, s.hero.play.mainPosition) && (m.simple === undefined || m.simple === true && m.hero.min === 0));
  if (!ok) return false;
  if (!s.round) return !s.cupMatches.length;
  // 大会ごと: 段階 0,1,2… と続く。最後の記録が勝ちなら、その次の段階の週は、まだ来ていない（来ていれば記録がある）
  for (const id of Object.keys(CUPS)) {
    const rec = s.cupMatches.filter((m) => m.cup === id);
    if (rec.some((m, i) => m.stage !== i || i && !rec[i - 1].won)) return false;
    if (rec.length && !rec.at(-1).won) continue;
    const next = CUPS[id].weeks[rec.length];
    if (next !== undefined && next < s.round && rec.length < CUP_STAGES.length) return false;
  }
  return true;
}
// 3つのリーグのクラブ表（各20クラブ・名前は全部で重複なし）
const worldOk = (w) => obj(w) && ['1', '2', '3'].every((l) => Array.isArray(w[l]) && w[l].length === CLUBS &&
  w[l].every((c) => obj(c) && typeof c.name === 'string' && Number.isFinite(c.strength) && Object.hasOwn(STYLES, c.style))) &&
  new Set([1, 2, 3].flatMap((l) => w[l].map((c) => c.name))).size === CLUBS * 3;
// 1年の要約。season は 1 から順に並ぶ
const historyOk = (h, last) => Array.isArray(h) && h.length === last && h.every((e, i) => obj(e) && e.season === i + 1 && int(e.age, 10, 60) && typeof e.club === 'string' &&
  int(e.level, 1, 3) && Object.hasOwn(ROLES, e.role) && int(e.rank, 1, CLUBS) && int(e.apps, 0, ROUNDS) && Number.isFinite(e.min) && e.min >= 0 && int(e.goals, 0, 999) &&
  int(e.assists, 0, 999) && (e.rating === null || Number.isFinite(e.rating)) && int(e.eval, 0, 100) && Number.isFinite(e.ovr) && e.ovr >= 0 && e.ovr <= 200 && int(e.learned, 0, 99) && int(e.absent, 0, 9999) && typeof e.seasonMet === 'boolean');
const yearReport = (r, retired, dismissed) => obj(r) && int(r.season, 1, 99) && r.retired === retired && int(r.age, 10, 60) && int(r.rank, 1, CLUBS) &&
  Array.isArray(r.gains) && (retired || obj(r.level) && int(r.level.from, 1, 3) && int(r.level.to, 1, 3) && Array.isArray(r.moves) && obj(r.contract) && r.dismissed === dismissed);
// 移籍オファー（答え待ち）・移籍の履歴・オファーの記録（版7）
const levelClub = (c) => obj(c) && typeof c.club === 'string' && int(c.level, 1, 3);
const offerOk = (o) => levelClub(o) && /^t[1-3]$/.test(o.id) && TRANSFER_KINDS.includes(o.kind) && Number.isFinite(o.strength) && Object.hasOwn(ROLES, o.role) && Object.hasOwn(STYLES, o.style);
const transferRecords = (s) => Array.isArray(s.transfers) && Array.isArray(s.offerLog) && s.offerLog.length <= 99 &&
  s.offerLog.every((e, i) => obj(e) && int(e.season, 1, s.season) && int(e.age, 10, 60) && (!i || e.season > s.offerLog[i - 1].season) && Array.isArray(e.offers) && e.offers.length >= 1 && e.offers.length <= TRANSFER.maxCount &&
    e.offers.every((o) => levelClub(o) && TRANSFER_KINDS.includes(o.kind)) && (e.chosen === null || e.offers.some((o) => o.club === e.chosen))) &&
  s.transfers.every((t, i) => obj(t) && int(t.season, 1, s.season) && int(t.age, 10, 60) && (!i || t.season > s.transfers[i - 1].season) && levelClub({ club: t.from?.club, level: t.from?.level }) && levelClub({ club: t.to?.club, level: t.to?.level }) &&
    t.from.club !== t.to.club && TRANSFER_KINDS.includes(t.kind) && Number.isFinite(t.ovr) && s.offerLog.some((e) => e.season === t.season && e.chosen === t.to.club)) &&
  s.offerLog.filter((e) => e.chosen !== null).length === s.transfers.length;
const campOk = (c) => obj(c) && int(c.week, 0, CAMP_WEEKS - 1) && (c.focus === null || CAMP_FOCUS.includes(c.focus)) && (c.style === undefined || Object.hasOwn(STYLES, c.style));

export function checkSuccess(s) {
  const bad = [];
  if (!obj(s) || s.format !== FORMAT) return ['サクセスのセーブではありません'];
  if (s.version !== VERSION) return ['版が違います'];
  if (!int(s.seed, 0, 0xffffffff)) bad.push('シードが不正です');
  if (!PHASES.includes(s.phase)) { bad.push('進行の状態が不正です'); return bad; }
  const { phase } = s, first = s.season === 1;
  if (!int(s.season, 1, 99) || !int(s.round, 0, ROUNDS)) return [...bad, '日付が不正です'];
  // 暦: オフ・キャンプは季の始めから、開幕のあとは 開幕 + 節×7日。節は season のあいだだけ進み、総括・引退は最終節のあと
  const playing = ['season', 'seasonEnd', 'retired'].includes(phase);
  const day = playing ? openingDay(s.season) + s.round * DAYS_PER_WEEK : phase === 'camp' ? seasonStartDay(s.season) + (campOk(s.camp) ? s.camp.week * DAYS_PER_WEEK : -1) : seasonStartDay(s.season);
  if (s.clock?.day !== day || (playing ? (phase === 'season') === (s.round === ROUNDS) : s.round !== 0)) bad.push('日付が不正です');
  if (!player(s.hero) || !validDevelopment(s.hero.play.development, s.hero.play.ab) || !training(s.hero) || !levels(s.hero)) bad.push('主人公が不正です');
  const h = s.hero;
  if (!(h.contract === null ? phase === 'offer' && first : obj(h.contract) && int(h.contract.until, 1, 99)) || !Object.hasOwn(STYLES, h.style) || !int(h.absent, 0, 9999) || h.adapt !== undefined && !int(h.adapt, 0, 3)) bad.push('契約・スタイルが不正です');
  if (s.plan !== null && !validPlan(s.plan)) bad.push('練習が不正です');
  if (!Array.isArray(s.offers) || s.offers.length < 2 || s.offers.length > 3 ||
      s.offers.some((o) => !obj(o) || !int(o.level, 1, 3) || typeof o.club !== 'string' || !Object.hasOwn(ROLES, o.role) || !Object.hasOwn(STYLES, o.style))) bad.push('オファーが不正です');
  if (!originOk(h.origin)) bad.push('出身の記録が不正です');
  if (!validTalk(h.talk, s.season, s.round)) bad.push('面談の記録が不正です');
  if (!validHeroArc(h.arc, s)) bad.push('続きものの記録が不正です');
  if (!validNt(h.nt, s)) bad.push('代表の記録が不正です');
  if (!validRealMark(s.real)) bad.push('名簿の印が不正です');
  if (!worldOk(s.world)) bad.push('リーグの表が不正です');
  if (!historyOk(s.history, phase === 'retired' ? s.season : s.season - 1)) bad.push('履歴が不正です');
  if (s.growth !== undefined && !validGrowth(s.growth, s.season)) bad.push('成長の記録が不正です');
  if (!Array.isArray(s.subMatches) || s.subMatches.some((m) => !obj(m))) bad.push('サブ組の記録が不正です');
  if ((phase === 'camp') !== (s.camp !== null) || s.camp !== null && !campOk(s.camp)) bad.push('キャンプが不正です');
  // 年度更新のまとめ: オフ（読む）・引退（総括）・解雇のオファー（2年目以降の入団前）だけが持つ
  const dismissedOffer = phase === 'offer' && !first, offseason = phase === 'offseason';
  if (phase === 'retired' ? !yearReport(s.report, true, false) : offseason || dismissedOffer ? !yearReport(s.report, false, dismissedOffer || s.report?.dismissed === true) : s.report !== null) bad.push('年度更新のまとめが不正です');
  if (offseason && s.report?.dismissed && s.offers.some((o) => o.club === s.club?.name)) bad.push('オファーが不正です');
  // 移籍オファーは、オフ（解雇でない）のあいだだけ。入団前・キャンプ以降は空
  if (!transferRecords(s)) bad.push('移籍の記録が不正です');
  if (!Array.isArray(s.transferOffers) || s.transferOffers.length > TRANSFER.maxCount || s.transferOffers.length && (!offseason || s.report?.dismissed || !s.transferOffers.every(offerOk) ||
      s.transferOffers.some((o) => o.club === s.club?.name || !s.world?.[o.level]?.some((c) => c.name === o.club)))) bad.push('移籍オファーが不正です');
  if (bad.length) return bad;
  if (phase === 'offer' && first) return s.club === null && s.league === null && s.manager === null && s.round === 0 &&
    Array.isArray(s.matches) && !s.matches.length && Array.isArray(s.cupMatches) && !s.cupMatches.length && s.lastMatch === null ? [] : ['入団前の状態が不正です'];
  if (!matchRecords(s)) bad.push('試合の記録が不正です');
  else if (!subRecords(s)) bad.push('サブ組の記録が不正です');
  else if (!cupRecords(s)) bad.push('カップ戦の記録が不正です');
  const { club, manager, league } = s;
  if (!obj(club) || !Array.isArray(club.players) || club.players.length !== Object.values(SQUAD_COUNT).reduce((a, b) => a + b) - 1 ||
      !club.players.every(player) || new Set([...club.players, s.hero].map((p) => p.id)).size !== club.players.length + 1) bad.push('クラブが不正です');
  if (!obj(manager) || !Object.hasOwn(STYLES, manager.style) || !REQUESTS[s.hero.play.mainPosition].includes(manager.seasonRequest)) bad.push('監督が不正です');
  if (!int(s.hero.eval, 0, 100)) bad.push('評価が不正です');
  if (!obj(league) || !int(league.level, 1, 3) || club?.level !== league.level || !Array.isArray(league.clubs) || league.clubs.length !== CLUBS ||
      !league.clubs.every((c) => typeof c?.name === 'string' && Number.isFinite(c.strength)) || !league.clubs.some((c) => c.name === club?.name) ||
      !s.world || league.clubs.some((c, i) => c.name !== s.world[league.level]?.[i]?.name)) return [...bad, 'リーグが不正です'];
  if (!Array.isArray(league.schedule) || league.schedule.length !== ROUNDS ||
      league.schedule.some((r) => !Array.isArray(r) || r.length !== CLUBS / 2 || new Set(r.flat()).size !== CLUBS || !r.flat().every((i) => int(i, 0, CLUBS - 1)))) bad.push('日程が不正です');
  if (!Array.isArray(league.results) || league.results.length !== s.round ||
      league.results.some((r) => !Array.isArray(r) || r.length !== CLUBS / 2 || !r.every((g) => Array.isArray(g) && g.length === 2 && g.every((n) => int(n, 0, 99))))) bad.push('結果が不正です');
  return bad;
}
export function assertSuccess(s) {
  const bad = checkSuccess(s);
  if (bad.length) throw new Error(bad.join(' / '));
  return s;
}

// 保存・読み込みの前の整合性チェック。
import { NAB } from '../../engine/abil.js';
import { POSITIONS } from '../players.js';
import { STYLES } from '../../data/styles.js';
import { validDevelopment } from '../youthAbility.js';
import { validMatchInput } from '../friendly.js';
import { validateInjury } from '../injuries.js';
import { validPlayerMood } from '../playerMood.js';
import { FORMAT, VERSION, ROLES, REQUESTS, CLUBS, ROUNDS, DAYS_PER_WEEK, SQUAD_COUNT, FOCUS_WEEKS, GAUGE_MAX, LEARN_MAX } from './consts.js';
import { SCENES } from './scenes.js';
import { validPlan } from './practice.js';

const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const player = (p) => obj(p) && typeof p.id === 'string' && Array.isArray(p.name) && p.name.length === 2 && obj(p.face) && obj(p.pers) && obj(p.play) &&
  POSITIONS.includes(p.play.mainPosition) && obj(p.play.pos) && POSITIONS.every((k) => int(p.play.pos[k], 0, 20)) &&
  Array.isArray(p.play.ab) && p.play.ab.length === NAB && p.play.ab.every((v) => int(v, 0, 200)) && obj(p.play.cond) && Array.isArray(p.play.traits) &&
  int(p.play.cond.form, -3, 3) && int(p.play.cond.fatigue, 0, 100) && validPlayerMood(p.play.cond) && validateInjury(p.play.cond.injury);
const training = (h) => (h.focus === null || obj(h.focus) && Object.hasOwn(SCENES, h.focus.scene) && int(h.focus.weeks, 1, FOCUS_WEEKS)) &&
  obj(h.gauge) && Object.entries(h.gauge).every(([id, n]) => SCENES[id]?.kind === 'trait' && int(n, 1, GAUGE_MAX)) &&
  h.play.traits.length <= LEARN_MAX && h.play.traits.every((id) => SCENES[id]?.kind === 'trait') &&
  Array.isArray(h.bank) && h.bank.length === NAB && h.bank.every((n) => int(n, 0, 999999));

const score = (g) => Array.isArray(g) && g.length === 2 && g.every((n) => int(n, 0, 99));
const heroRecord = (h) => obj(h) && ['start', 'bench', 'out', 'injured'].includes(h.status) && Number.isFinite(h.min) && h.min >= 0 &&
  (h.stats === null || obj(h.stats) && Object.values(h.stats).every(Number.isFinite)) && Array.isArray(h.cues) && h.cues.every((c) => Array.isArray(c) && c.every(Number.isFinite));
// 試合の記録は節の順。版1から移した分（過ぎた節）は無くてよい。
function matchRecords(s) {
  if (!Array.isArray(s.matches) || s.matches.some((m, i) => !obj(m) || !int(m.round, 0, s.round - 1) || m.season !== s.season || i && m.round <= s.matches[i - 1].round ||
      !score(m.score) || !heroRecord(m.hero))) return false;
  if (s.matches.length && s.matches.at(-1).round !== s.round - 1) return false;
  const last = s.lastMatch;
  if (last === null) return s.matches.length === 0;
  return obj(last) && s.matches.length > 0 && last.round === s.round - 1 && Number.isInteger(last.engine) && typeof last.check === 'string' &&
    validMatchInput(last.input, last.engine) && Array.isArray(last.events);
}

export function checkSuccess(s) {
  const bad = [];
  if (!obj(s) || s.format !== FORMAT) return ['サクセスのセーブではありません'];
  if (s.version !== VERSION) return ['版が違います'];
  if (!int(s.seed, 0, 0xffffffff)) bad.push('シードが不正です');
  if (!['offer', 'season', 'seasonEnd'].includes(s.phase)) bad.push('進行の状態が不正です');
  if (!int(s.round, 0, ROUNDS) || s.clock?.day !== s.round * DAYS_PER_WEEK || !int(s.season, 1, 99)) bad.push('日付が不正です');
  if (!player(s.hero) || !validDevelopment(s.hero.play.development, s.hero.play.ab) || !training(s.hero)) bad.push('主人公が不正です');
  if (s.plan !== null && !validPlan(s.plan)) bad.push('練習が不正です');
  if (!Array.isArray(s.offers) || s.offers.length < 2 || s.offers.length > 3 ||
      s.offers.some((o) => !obj(o) || !int(o.level, 1, 3) || typeof o.club !== 'string' || !Object.hasOwn(ROLES, o.role) || !Object.hasOwn(STYLES, o.style))) bad.push('オファーが不正です');
  if (bad.length) return bad;
  if (s.phase === 'offer') return s.club === null && s.league === null && s.manager === null && s.round === 0 &&
    Array.isArray(s.matches) && !s.matches.length && s.lastMatch === null ? [] : ['入団前の状態が不正です'];
  if (!matchRecords(s)) bad.push('試合の記録が不正です');
  const { club, manager, league } = s;
  if (!obj(club) || !Array.isArray(club.players) || club.players.length !== Object.values(SQUAD_COUNT).reduce((a, b) => a + b) - 1 ||
      !club.players.every(player) || new Set([...club.players, s.hero].map((p) => p.id)).size !== club.players.length + 1) bad.push('クラブが不正です');
  if (!obj(manager) || !Object.hasOwn(STYLES, manager.style) || !REQUESTS[s.hero.play.mainPosition].includes(manager.seasonRequest)) bad.push('監督が不正です');
  if (!int(s.hero.eval, 0, 100)) bad.push('評価が不正です');
  if (!obj(league) || !Array.isArray(league.clubs) || league.clubs.length !== CLUBS || !league.clubs.every((c) => typeof c?.name === 'string' && Number.isFinite(c.strength)) ||
      !league.clubs.some((c) => c.name === club?.name)) return [...bad, 'リーグが不正です'];
  if (!Array.isArray(league.schedule) || league.schedule.length !== ROUNDS ||
      league.schedule.some((r) => !Array.isArray(r) || r.length !== CLUBS / 2 || new Set(r.flat()).size !== CLUBS || !r.flat().every((i) => int(i, 0, CLUBS - 1)))) bad.push('日程が不正です');
  if (!Array.isArray(league.results) || league.results.length !== s.round ||
      league.results.some((r) => !Array.isArray(r) || r.length !== CLUBS / 2 || !r.every((g) => Array.isArray(g) && g.length === 2 && g.every((n) => int(n, 0, 99))))) bad.push('結果が不正です');
  if ((s.phase === 'seasonEnd') !== (s.round === ROUNDS)) bad.push('節と進行の状態が合いません');
  return bad;
}
export function assertSuccess(s) {
  const bad = checkSuccess(s);
  if (bad.length) throw new Error(bad.join(' / '));
  return s;
}

// Jリーグモードの状態と週の進行。JSON にそのまま保存できる値だけを持つ。関数は元の状態を変えず、新しい状態を返す。
// 自クラブの試合は本物のエンジン（match.js）、他クラブどうしは簡易モデル（simpleScore）。1季38節。年度更新は season.js。
import { createSchedule, clubProfile, simpleScore, standings } from '../success/league.js';
import { selectLineup } from '../success/lineup.js';
import { STYLES } from '../../data/styles.js';
import { FORMATIONS } from '../../data/formations.js';
import { normTactics } from '../../data/tactics.js';
import { schoolKit, validKit } from '../../data/kits.js';
import { THRESH, CLUB_CENTER } from '../success/consts.js';
import { PRO_TABLE, divisionsOf, proKit } from '../../data/proClubs.js';
import { FORMAT, VERSION, START_LEVEL, ROUNDS, BENCH_MAX, CLUB_NAME_MAX } from './consts.js';
import { newRealMark, hasRealClub } from '../realRoster.js';
import { buildRoster, schoolNameOf, schoolYear } from './roster.js';
import { startMoney } from './finance.js';
import { cupFixture, cupWon } from './cup.js';
import { shapeNearest, normRoles, validZones } from '../friendly.js';

export { standings };
// 部（level）のクラブ表。level 1=J3 が PRO_DIVISIONS の最後。自作クラブは J3 の表の最後の1クラブと入れ替わる
export const divisionClubs = (seed, level, table = PRO_TABLE, real = false) => divisionsOf(table)[3 - level].map((name) => clubProfile(seed, level, name, real));
// 実在クラブの部（level）。表に無ければ null
export const levelOfClub = (name, table = PRO_TABLE) => { const i = divisionsOf(table).findIndex((d) => d.includes(name)); return i < 0 ? null : 3 - i; };
export const ownIndex = (state) => state.league.clubs.findIndex((c) => c.name === state.club.name);

export function checkClubName(name) {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n || n.length > CLUB_NAME_MAX) throw new Error(`クラブ名は1〜${CLUB_NAME_MAX}文字です`);
  if (divisionsOf(PRO_TABLE).flat().includes(n)) throw new Error('そのクラブ名は使われています');
  return n;
}
export function autoSetup(players, formation = '4-4-2', tactics = {}, shape) {
  const lineup = selectLineup(players, 'std', { formation, shape, benchSize: BENCH_MAX });
  return { formation, starters: lineup.starters.map((p) => p.id), bench: lineup.bench.map((p) => p.id), tactics: normTactics(tactics) };
}
// school は null でもよい（卒業生なし）。pick（実在のクラブ名）を渡すとそのクラブの部で始め、無ければ clubName の自作クラブで J3 から。
// 実在クラブを選ぶと実名の名簿（卒業生を足して28人）。自作クラブは卒業生と架空の選手で、強さは J3 の平均。相手は実名の名簿。
export function newPro(seed, { school = null, ids = [], clubName, pick = null }) {
  const level = pick === null ? START_LEVEL : levelOfClub(pick);
  if (level === null) throw new Error('そのクラブは選べません');
  const name = pick ?? checkClubName(clubName), real = newRealMark(), clubs = divisionClubs(seed, level, PRO_TABLE, true);
  const players = buildRoster(seed, school, ids, level, undefined, pick && hasRealClub(pick) ? { club: pick, mark: real } : null);
  const schoolColors = school?.schools[school.ownSchool]?.kit;
  const kit = pick ? proKit(pick) ?? schoolKit(null, pick) : validKit(schoolColors) ? schoolColors : schoolKit(null, name);
  if (!pick) clubs[clubs.length - 1] = { name, strength: THRESH[level] + CLUB_CENTER, style: 'std' };
  return startMoney({
    format: FORMAT, version: VERSION, seed, table: PRO_TABLE, real, // table・real は任意項目（クラブ表の版・実名名簿の印）
    start: school ? { school: schoolNameOf(school), year: schoolYear(school), seed: school.meta.seed } : null,
    // picked は版1の任意項目（実在クラブを選んだときだけ true。無いセーブは自作クラブ）
    club: { name, level, kit: structuredClone(kit), ...(pick ? { picked: true } : {}) },
    players, setup: autoSetup(players),
    season: 1, round: 0, phase: 'season',
    league: { level, clubs, schedule: createSchedule(seed, level), results: [] },
    matches: [],
  });
}
// 先発11人・控え・戦術の入れ替え
export function setSetup(state, setup) {
  const next = structuredClone(state);
  next.setup = { formation: setup.formation, starters: [...setup.starters], bench: [...setup.bench], tactics: normTactics(setup.tactics), ...Object.fromEntries(['shape','zones','roles','instr'].filter(k => setup[k] !== undefined).map(k => [k, structuredClone(setup[k])])) };
  const problem = setupProblem(next);
  if (problem) throw new Error(problem);
  return next;
}
export function setupProblem(state) {
  const { formation, starters, bench } = state.setup, ids = new Set(state.players.map((p) => p.id)), all = [...starters, ...bench];
  if (!Object.hasOwn(FORMATIONS, formation)) return '陣形が不正です';
  try { if (state.setup.shape !== undefined && shapeNearest(state.setup.shape).name !== formation) return '配置が不正です'; normRoles(formation, state.setup.roles, state.setup.shape); if (!validZones(state.setup.zones)) return 'ゾーン配置が不正です'; } catch { return '配置・役割が不正です'; }
  const instr = state.setup.instr;
  if (instr !== undefined && (!instr || typeof instr !== 'object' || Array.isArray(instr) || Object.entries(instr).some(([id, v]) => !id || !v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(k => !['stay','shoot','free','mark'].includes(k)) || ['stay','shoot','free'].some(k => v[k] !== undefined && (!Number.isFinite(v[k]) || v[k] < -1 || v[k] > 1)) || (v.mark !== undefined && (!Number.isInteger(v.mark) || v.mark < 0 || v.mark > 10))))) return '個人指示が不正です';
  if (starters.length !== 11 || bench.length > BENCH_MAX) return `先発は11人、控えは${BENCH_MAX}人までです`;
  if (new Set(all).size !== all.length || all.some((id) => !ids.has(id))) return 'メンバーが重複しているか、名簿にいません';
  return null;
}
export function nextFixture(state) {
  if (state.phase !== 'season') return null;
  const own = ownIndex(state), match = state.league.schedule[state.round].findIndex((m) => m.includes(own));
  const [home, away] = state.league.schedule[state.round][match];
  return { round: state.round, match, home, away, isHome: home === own, opponent: state.league.clubs[home === own ? away : home].name };
}
const roundScores = (seed, season, level, clubs, round, r) => round.map(([h, a]) => simpleScore(seed, `pro:${season}:${level}:${r}:${h}-${a}`, clubs[h].strength, clubs[a].strength));
// カップ戦（P4）の結果を反映する。週は進めない（同じ週のリーグ戦は、カップ戦のあと）。result は match.js のカップ戦の結果
// （score・pk は [自, 相手]、cup は { id, stage }）。result が null なら出番なしの簡易の結果（試験・試算用。advanceWeek が未消化のカップ戦に使う）。
export function advanceCup(state, result = null) {
  const tie = cupFixture(state);
  if (!tie) throw new Error('今週はカップ戦がありません');
  if (result && (result.round !== state.round || result.cup?.id !== tie.cup || result.cup.stage !== tie.stage)) throw new Error('このカップ戦の結果ではありません');
  const strength = (i) => state.league.clubs[i].strength;
  const [h, a] = result ? [0, 0] : simpleScore(state.seed, `${state.season}:cup:${tie.cup}:${tie.stage}:${tie.home}-${tie.away}`, strength(tie.home), strength(tie.away));
  const score = result ? [...result.score] : tie.isHome ? [h, a] : [a, h], pk = result?.pk ? [...result.pk] : null;
  const next = structuredClone(state);
  (next.cupMatches ??= []).push({ season: state.season, cup: tie.cup, stage: tie.stage, week: tie.round, home: tie.home, away: tie.away, score, pk,
    won: cupWon(state, tie, score, pk), goals: result ? structuredClone(result.goals) : [], ...(result ? {} : { simple: true }) });
  return next;
}
// 1週進める。result は match.js の結果（score は [自, 相手]）。カップ戦の週に advanceCup が済んでいなければ、簡易の結果で済ませる
export function advanceWeek(state, result) {
  if (cupFixture(state)) state = advanceCup(state);
  const fixture = nextFixture(state);
  if (!fixture) throw new Error('次の試合がありません');
  if (result.round !== state.round) throw new Error('この節の試合ではありません');
  const next = structuredClone(state), r = state.round;
  const scores = roundScores(state.seed, state.season, state.league.level, state.league.clubs, state.league.schedule[r], r);
  scores[fixture.match] = fixture.isHome ? [...result.score] : [result.score[1], result.score[0]];
  next.league.results.push(scores);
  next.matches.push({ round: r, opponent: fixture.opponent, isHome: fixture.isHome, score: [...result.score], goals: structuredClone(result.goals), engine: result.engine });
  for (const p of next.players) {
    const s = result.players[p.id];
    if (s) { p.play.season.apps += s.apps; p.play.season.g += s.g; p.play.season.a += s.a; }
  }
  next.round = r + 1;
  if (next.round === ROUNDS) next.phase = 'seasonEnd';
  return next;
}
// 3つの部のクラブ表。1季目は開始時の表から作る（保存の world は2季目から）
export const worldOf = (state) => Object.fromEntries([1, 2, 3].map((l) => [l,
  l === state.league.level ? state.league.clubs : state.world?.[l] ?? divisionClubs(state.seed, l, state.table ?? null, !!state.real)]));
// 任意の部の順位表。自分の部は保存した結果、他の部は同じ節まで簡易モデルで計算する（保存しない）
export function tableOf(state, level) {
  if (level === state.league.level) return standings(state.league, state.seed);
  const clubs = worldOf(state)[level], schedule = createSchedule(state.seed, level, 20, state.season);
  const results = schedule.slice(0, state.round).map((round, r) => roundScores(state.seed, state.season, level, clubs, round, r));
  return standings({ clubs, schedule, results }, state.seed);
}
export const ownRank = (state) => standings(state.league, state.seed).find((t) => t.name === state.club.name).rank;
export const STYLE_NAMES = Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.name]));

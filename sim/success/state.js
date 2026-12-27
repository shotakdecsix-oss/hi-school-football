// サクセスの状態と進行。高校モードの状態（sim/state.js）とは別。JSON にそのまま保存できる値だけを持つ。
// 関数は元の状態を変えず、新しい状態を返す。
import { EVAL_MIN, EVAL_MAX, FORMAT, VERSION, ROLES, ROUNDS, DAYS_PER_WEEK, CONTRACT_YEARS, GAUGE_FRUIT } from './consts.js';
import { seasonStartDay, openingDay } from './days.js';
import { advanceYear } from './season.js';
import { enterCamp, setCampFocus, startStyleWeek, prepareCampMatch, advanceCamp, breakChance } from './camp.js';
import { initialStyle, styleFit } from './style.js';
import { createRookie, HERO_ID } from './player.js';
import { createOffers } from './offers.js';
import { acceptTransfer, declineTransfers } from './transfer.js';
import { talkOffer, answerTalk, carryTalk } from './interview.js';
import { arcOffer, answerArc, sweepHeroArc } from './arc.js';
import { createLeague, createWorld, simpleScore } from './league.js';
import { createTeammates, fitHeroNumber, seasonRequest, squadStrength } from './club.js';
import { newRealMark } from '../realRoster.js';
import { squad, ownIndex, nextFixture, clubStrength } from './fixture.js';
import { prepareMatch, prepareSubMatch, runMatch, simpleMatch, matchSeed } from './match.js';
import { cupFixture, cupWon, cupName } from './cup.js';
import { setTraining, addGauge } from './practice.js';
import { matchRequest } from './request.js';
import { evaluate, evaluateSub, evalReturn } from './rating.js';
import { seasonSummary } from './summary.js';
import { standings } from './league.js';
import { practiced, finishWeek, matchDay } from './week.js';
import { recordGrowth } from './growth.js';
import { NAB } from '../../engine/abil.js';
import { ntWeek, ntJudge, ntPlay, ntApply } from './nt.js';
import { ntRunFromResults } from './ntMatch.js';
import { ntCupSkip } from './ntCup.js';
import { injured } from '../injuries.js';

export { arcOffer, answerArc, talkOffer, answerTalk, acceptTransfer, declineTransfers, squad, ownIndex, nextFixture, clubStrength, cupFixture, prepareMatch, prepareSubMatch, runMatch, setTraining, matchRequest, seasonSummary, advanceYear, seasonStartDay, openingDay, setCampFocus, startStyleWeek, prepareCampMatch, advanceCamp, breakChance };
// 練習・成長の状態（主人公）。保存の版3で追加
export const heroTraining = () => ({ focus: null, gauge: {}, bank: Array(NAB).fill(0) });
// 年度またぎ（版5）: 契約（満了の季。入団で決まる）・プレースタイル（保持・標準・直接。段階2の初期値は標準）・その季の離脱日数
export const heroCareer = (style = 'std') => ({ contract: null, style, absent: 0, adapt: 0 });

const clampEval = (n) => Math.max(EVAL_MIN, Math.min(EVAL_MAX, n));
const checkSeed = (seed) => { if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('シードが不正です'); };
export function newSuccess(seed, options = {}) {
  checkSeed(seed);
  const rookie = createRookie(seed, options), hero = { ...rookie, ...heroTraining(), ...heroCareer(initialStyle(rookie)) };
  return successState(seed, hero, createOffers(seed, hero, { world: createWorld(seed, true) }));
}
// 入団前の状態。新規生成と卒業生（alumni.js）で共通
export function successState(seed, hero, offers) {
  checkSeed(seed);
  return { format: FORMAT, version: VERSION, seed, phase: 'offer', season: 1, clock: { day: 0 }, round: 0,
    hero, offers, plan: null, club: null, manager: null, league: null, matches: [], lastMatch: null,
    world: createWorld(seed, true), real: newRealMark(), history: [], camp: null, subMatches: [], cupMatches: [], report: null, transferOffers: [], transfers: [], offerLog: [] };
}
// 入団（1年目の入団、または契約満了の解雇のあとの入団）。入団したらキャンプ3週（phase 'camp'）、そのあと開幕。
export function joinClub(state, offerId) {
  if (state.phase !== 'offer') throw new Error('入団先はすでに決まっています');
  const offer = state.offers.find((o) => o.id === offerId);
  if (!offer) throw new Error('オファーがありません');
  const next = structuredClone(state), { season } = next;
  next.league = createLeague(next.seed, offer.level, { clubs: next.world[offer.level], season });
  next.club = { name: offer.club, level: offer.level, role: offer.role,
    players: createTeammates(next.seed, offer.club, offer.strength, next.hero, { season, day: openingDay(season), real: next.real }) };
  if (next.real) fitHeroNumber(next.hero, next.club.players);
  next.manager = { style: offer.style, seasonRequest: seasonRequest(next.seed, offer.club, offer.style, next.hero.play.mainPosition, season) };
  next.hero.eval = clampEval(ROLES[offer.role].eval + styleFit(next.hero, offer.style));
  next.hero.contract = { until: season + CONTRACT_YEARS[offer.role] - 1 };
  if (next.hero.talk) next.hero.talk = carryTalk(next.hero.talk, { manager: false, mates: [] });
  sweepHeroArc(next); // クラブが替われば続きものは中断（B79-A5a）
  return enterCamp(next);
}
// 契約満了で解雇されたあと: オフの画面（年度更新のまとめ）を読み終えて、入団オファーの画面へ
export function beginOffers(state) {
  if (state.phase !== 'offseason' || !state.report?.dismissed) throw new Error('入団オファーを選ぶ状態ではありません');
  return { ...structuredClone(state), phase: 'offer' };
}
// オフを読み終えてキャンプへ（開幕はキャンプ3週のあと）。
export function startCamp(state) {
  if (state.phase !== 'offseason' || state.report?.dismissed) throw new Error('キャンプを始められる状態ではありません');
  if (state.transferOffers.length) throw new Error('移籍オファーに答えてください');
  return enterCamp(ntCupSkip(state)); // 進めていない代表の大会は簡易の結果で終える
}
// 1週（1節）進める: 練習 → 自クラブの試合（エンジン。メンバー外・欠場の週は簡易モデル。他クラブは簡易モデル）→ サブ組の試合（本戦の出場が30分未満の週）→ 週の更新。
// result・sub・cup は match.js の runMatch・createMatchRunner の結果（画面で試合を見たあとに渡す）。
// result を省くと、本戦もサブ組の試合もカップ戦（その週にあれば）も、ここで実行する。result だけ渡したときは、サブ組の試合は行わない。
// カップ戦の週に result だけ渡して cup を省くと、カップ戦は主人公の出番なしの簡易の結果にする（試験・試算用）。
// 週の流れ: カップ戦（週の3日目）→ 本戦（5日目）→ サブ組の試合（本戦とカップ戦の出場が合わせて30分未満のとき）→ 週の更新。
// 代表の窓の週（B65 N-1。招集済みで怪我なし）: 主人公はクラブの試合に出ない（本戦は簡易・サブ組なし）。代わりに代表の親善試合が記録され、戻り値の nt に入る。怪我で辞退した週は nt.out。
// nt（N-2）: 代表の試合の結果の配列（NT.games 本。prepareMatch(state, { nt: true, game }) の試合を観戦・実行した結果を順に）。省くと簡易の結果（N-1。観戦しない選択）。
export function advanceWeek(state, result, sub, cup, nt) {
  if (state.phase !== 'season') throw new Error('進められる節がありません');
  const fixture = nextFixture(state), r = state.round;
  const main = result && !result.simple && !sub ? null : prepareMatch(state);
  const played = result ?? runMatch(main);
  if (played.round !== r || played.season !== state.season) throw new Error('この節の試合結果ではありません');
  if (played.simple ? !main.simple || JSON.stringify(main.simple.score) !== JSON.stringify(played.score) : played.replay.input.seed !== matchSeed(state)) throw new Error('この節の試合結果ではありません');
  if (JSON.stringify(played.plan) !== JSON.stringify(state.plan)) throw new Error('試合のあとに練習が変わっています');
  const tie = cupFixture(state), cupPrepared = tie ? prepareMatch(state, { cup: true }) : null;
  if (cup && !cupPrepared) throw new Error('今週はカップ戦がありません');
  const cupPlayed = !cupPrepared ? null : cup ?? (result ? (cupPrepared.simple ? runMatch(cupPrepared) : fallbackCup(state, cupPrepared, tie)) : runMatch(cupPrepared));
  if (cupPlayed && (cupPlayed.round !== r || cupPlayed.season !== state.season || (cupPlayed.fallback ? false : cupPlayed.simple ? !cupPrepared.simple || JSON.stringify(cupPlayed.score) !== JSON.stringify(cupPrepared.simple.score) :
    cupPrepared.simple || cupPlayed.replay.input.seed !== cupPrepared.input.seed))) throw new Error('このカップ戦の結果ではありません');
  const subPrepared = !result || sub ? prepareSubMatch(state, main, played, { cupMin: cupPlayed?.hero.min ?? 0 }) : null;
  if (sub && (!subPrepared || sub.round !== r || sub.season !== state.season || sub.replay.input.seed !== subPrepared.input.seed)) throw new Error('サブ組の試合結果ではありません');
  const subPlayed = sub ?? (!result && subPrepared ? runMatch(subPrepared) : null);
  const next = practiced(state);
  const call = ntWeek(state), ntOut = !call || injured(next.hero, matchDay(next));
  if (nt && ntOut) throw new Error('今週は代表の試合がありません');
  const ntRun = ntOut ? null : nt ? ntRunFromResults(state, call, nt) : ntPlay(next, call, next.hero);
  const ownScore = fixture.isHome ? [...played.score] : [played.score[1], played.score[0]];
  next.league.results.push(next.league.schedule[r].map(([h, a], i) => (i === fixture.match ? ownScore :
    simpleScore(next.seed, `${next.season}:${r}:${h}-${a}`, clubStrength(next, h), clubStrength(next, a)))));
  if (!played.simple) next.lastMatch = { season: next.season, round: r, ...structuredClone(played.replay) };
  const half = next.hero.adapt > 0; // スタイルを変えた直後の節は、評価の増えが半分
  const report = afterMatch(next, played, half, !!ntRun), subRecord = subPlayed ? afterSubMatch(next, subPlayed, subPrepared, half) : null;
  if (ntRun?.fruits && next.hero.focus) addGauge(next.hero, next.hero.focus.scene, ntRun.fruits * GAUGE_FRUIT); // 代表の試合の成果（B65 N-4）
  const cupRecord = cupPlayed ? afterCupMatch(next, cupPlayed, tie, half) : null;
  const week = finishWeek(next, played, subPlayed, cupPlayed, ntRun);
  const { leveled, ...saved } = week; // leveled は保存しない（上がった週の戻り値の report にだけ足す）
  Object.assign(report, structuredClone(saved), { rank: standings(next.league, next.seed).find((t) => t.name === next.club.name).rank });
  if (call) ntApply(next, call, ntRun, report);
  next.matches.push({ season: next.season, round: r, home: fixture.home, away: fixture.away, score: [...ownScore], hero: structuredClone(played.hero), report,
    ...(played.simple ? { simple: true } : {}) });
  if (subRecord) next.subMatches.push(subRecord);
  if (cupRecord) next.cupMatches.push(cupRecord);
  if (next.hero.adapt > 0) next.hero.adapt--;
  next.round++;
  next.clock.day += DAYS_PER_WEEK;
  if (next.round === ROUNDS) next.phase = 'seasonEnd';
  ntJudge(next); // 代表の招集の判定（窓の2週間前）
  sweepHeroArc(next); // 続きものの中断（B79-A5a。スイッチ off なら何もしない）
  recordGrowth(next, state); // 月ごとの成長の記録（B94。表示用）
  return { state: next, own: { ...fixture, score: [...ownScore] }, week, report: structuredClone({ ...report, ...(leveled.length ? { leveled } : {}) }), sub: subRecord && structuredClone(subRecord), cup: cupRecord && structuredClone(cupRecord), nt: report.nt && structuredClone(report.nt) };
}
// カップ戦の結果を反映する（週の更新の前）: 勝ち負け（同点は PK・抽選）・練習の成果のゲージ・監督の評価（サブ組の試合と同じ: 増えるだけ・上限は立場の初期値+SUB_EVAL.cap）。
// 記録（cupMatches の1件）を返す。score は [自クラブ, 相手]。シーズンの要求の達成率には数えない。出番が無かった試合は、評価もゲージも動かさない。
function afterCupMatch(state, played, tie, half) {
  const judge = played.judge, hero = state.hero, appeared = !!judge && judge.rating !== null, fruits = appeared ? judge.fruits : [];
  let report = null;
  if (appeared) {
    if (hero.focus) addGauge(hero, hero.focus.scene, fruits.length * GAUGE_FRUIT);
    const change = evaluateSub(hero.eval, ROLES[state.club.role].eval, { requestOk: judge.match.met, rating: judge.rating, choices: judge.choices, half });
    hero.eval = change.after;
    report = { focus: hero.focus?.scene ?? null, request: { ...judge.match }, rating: judge.rating, fruits: [...fruits], eval: change };
  }
  const pk = played.pk ? [...played.pk] : null;
  return { season: state.season, cup: tie.cup, stage: tie.stage, week: tie.round, home: tie.home, away: tie.away, score: [...played.score], pk,
    won: cupWon(state, tie, played.score, pk), hero: structuredClone(played.hero), report, ...(played.simple ? { simple: true } : {}) };
}
// 試験・試算用: result だけ渡されたカップ戦の週の結果。出番なしの簡易の結果（先発の90分扱い・主人公は含めない）。再生記録は無い
function fallbackCup(state, prepared, tie) {
  const [h, a] = simpleScore(state.seed, `${state.season}:cup:${tie.cup}:${tie.stage}:${tie.home}-${tie.away}`, clubStrength(state, tie.home), clubStrength(state, tie.away));
  return { simple: true, fallback: true, season: prepared.season, round: prepared.round, plan: structuredClone(prepared.plan), score: tie.isHome ? [h, a] : [a, h],
    hero: { status: 'out', min: 0, stats: null, cues: [] }, judge: null, lateDefense: 0, replay: null,
    minutes: Object.fromEntries(prepared.lineups[0].starters.filter((p) => p.id !== HERO_ID).map((p) => [p.id, 90])) };
}
// サブ組の試合の判定を反映する（週の更新の前）: 練習の成果のゲージと、監督の評価（増えるだけ・上限あり）。記録（subMatches の1件）を返す。
// 要求は本戦と同じ今週の要求。シーズンの要求の達成率には数えない。
function afterSubMatch(state, played, prepared, half) {
  const judge = played.judge, hero = state.hero, fruits = judge.rating !== null ? judge.fruits : [];
  if (hero.focus) addGauge(hero, hero.focus.scene, fruits.length * GAUGE_FRUIT);
  const change = evaluateSub(hero.eval, ROLES[state.club.role].eval, { requestOk: judge.match.met, rating: judge.rating, choices: judge.choices, half });
  hero.eval = change.after;
  return { season: state.season, round: state.round, opponent: prepared.opponent, score: [...played.score], hero: structuredClone(played.hero),
    report: { focus: hero.focus?.scene ?? null, request: { ...judge.match }, rating: judge.rating, fruits: [...fruits], eval: change } };
}
// 試合の判定を反映する（週の更新の前）: 練習の成果のゲージと、監督の評価。state は書き換える。
// 出場なしの週は、立場の初期値への戻りだけ（代表の窓の週 away は戻りも止める）。
function afterMatch(state, played, half, away = false) {
  const judge = played.judge, hero = state.hero, appeared = !!judge && judge.rating !== null;
  const done = appeared ? judge.fruits : [];
  if (hero.focus) addGauge(hero, hero.focus.scene, done.length * GAUGE_FRUIT);
  const change = appeared ? evaluate(hero.eval, ROLES[state.club.role].eval,
    { requestOk: judge.match.met, seasonOk: judge.season.met, rating: judge.rating, fruits: done.length, choices: judge.choices, half }) :
    { before: hero.eval, after: away ? hero.eval : hero.eval + evalReturn(hero.eval, ROLES[state.club.role].eval), parts: null }; // 代表の週は戻りを止める（B65）
  hero.eval = change.after;
  return { focus: hero.focus?.scene ?? null, request: appeared ? { ...judge.match } : null, season: appeared ? { ...judge.season } : null,
    fruits: [...done], rating: appeared ? judge.rating : null, eval: change };
}

// サクセス段階2 Y5: 年度またぎの自動試算（設計 docs/設計/サクセス年度またぎ.md §8 の5項目）。
//   node tools/successYears.js [--careers 40] [--from 1] [--workers 2] [--offer top|low] [--position FW] [--json 出力先]
//   --transfer decline|up|all: 移籍オファーへの答え方（既定 decline = オファーを入れる前と同じ進み方。up = 上・飛び級だけ受ける。all = 来たら最初のを受ける）
//   --talk off|mix|best|skip: 面談への答え方（段階4-b。既定 off = 面談を入れる前と同じ進み方。mix = 届いた話題の応じ方を順にまわす。best = 課題（challenge）があれば課題、なければ最初。skip = いつも「あとで」）
//   --arc off|bold|careful|mix: 続きもの（B79-A5a。既定 off = スイッチ off と同じ）。on にすると ARC.enabled とひらめきの置き換え（SPARK.arcChance）が効く。面談（--talk）が off だと始まらない
//     bold/careful = いつも前向き／慎重の最初の応じ方、mix = 届いた話ごとに順にまわす
//   node tools/successYears.js --engine [--careers 2] [--years 3] ...   … 実エンジンの数年版（件数を絞る。1季 約3分）
// 簡易版（既定）: 試合は仮の結果（エンジンなし）。起用・怪我・練習・成長・年度更新・キャンプは本物の式。1季ずつ年度更新まで、引退まで回す。
//   仮の結果: 採点 6.4 + 0.04×(主人公の総合力 − クラブの強さ) ± 1・要求/シーズン要求の達成 各50%・練習の成果 0〜2。ベンチは50%で終盤15分出る。
//   結果が評価・出場に影響するので、④（悪循環）は仮の結果に依存する。実エンジン版（--engine）で採点・評価の水準を見比べる。
// 種: 調整は 1〜99999、確認は 100000 以上（--from）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { newSuccess, joinClub, beginOffers, startCamp, advanceWeek, advanceYear, setTraining, setCampFocus, advanceCamp,
  prepareMatch, prepareSubMatch, prepareCampMatch, runMatch, clubStrength, ownIndex, cupFixture, acceptTransfer, declineTransfers, talkOffer, answerTalk, arcOffer, answerArc } from '../sim/success/state.js';
import { ARC, ARC_TYPES } from '../sim/arc.js';
import { simpleScore, standings } from '../sim/success/league.js';
import { overall } from '../sim/success/player.js';
import { REQUESTS, ROLES, ROUNDS, THRESH, CLUB_CENTER, SUB_EVAL, CAMP_FOCUS, PROMOTION } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { openingDay } from '../sim/success/days.js';
import { heroAge } from '../sim/success/week.js';
import { ntOdds } from '../sim/success/nt.js';
import { squadStrength } from '../sim/success/club.js';
import { squad } from '../sim/success/fixture.js';
import { randomInt } from '../sim/rng.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import * as CONSTS from '../sim/success/consts.js';

// --set 定数.項目=値（例: --set RETIRE.perYear=10 --set BREAK.min=4）: 試算の中だけ、consts.js のオブジェクトの定数を差し替える（ファイルは変えない）
function applySets(sets) {
  for (const spec of sets) {
    const [path, value] = spec.split('='), keys = path.split('.'), last = keys.pop();
    let o = keys[0] === 'ARC' ? ARC : CONSTS[keys[0]]; for (const k of keys.slice(1)) o = o?.[k];
    if (!o || typeof o !== 'object' || !(last in o)) throw new Error(`--set ${spec}: オブジェクトの定数ではありません`);
    o[last] = Number(value);
  }
}
const SETS = process.argv.flatMap((a, i, v) => (a === '--set' ? [v[i + 1]] : []));
applySets(SETS);
const WEEKS_PER_SCENE = 6, LOW_EVAL = 30, STICK_SHARE = 0.5, NO_CUP = process.argv.includes('--no-cup');
const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const r1 = (n) => Math.round(n * 10) / 10;

// ── 仮の試合結果（簡易版）──
// 判定は本物の形（judge.js の戻りと同じキー）。乱数は用途 9100 番台（この道具だけ）
const noise = (state, key, field, lo, hi) => randomInt(state.seed, 9100, `${state.season}:${state.round}:${key}`, field, lo, hi);
function stubPlayed(state, prepared, kind) {
  const hero = state.hero, status = prepared.status, key = `${kind}:${status}`, input = prepared.input;
  const strength = squadStrength(squad(state));
  let min = status === 'start' ? 90 : 0;
  const events = [];
  if (status === 'bench' && noise(state, key, 0, 0, 99) < 50) { // ベンチ: 50% で終盤15分
    min = 15;
    const bench = input.teams[0].bench.findIndex((p) => p.id === hero.id);
    if (bench >= 0) events.push([75 * 1200, 10, 0, 5, bench, 1]);
  }
  const appeared = min > 0;
  const own = kind === 'camp' || kind === 'sub' ? strength : clubStrength(state, ownIndex(state));
  const oppIdx = kind === 'main' || kind === 'cup' ? (prepared.fixture.isHome ? prepared.fixture.away : prepared.fixture.home) : prepared.opponentIndex;
  const score = simpleScore(state.seed, `stub:${state.season}:${state.round}:${kind}`, own, state.league.clubs[oppIdx].strength);
  const rating = appeared ? Math.max(4, Math.min(10, Math.round((6.4 + 0.04 * (overall(hero) - strength) + noise(state, key, 1, -2, 2) * 0.5) * 2) / 2)) : null;
  const fruits = appeared && hero.focus ? Array.from({ length: noise(state, key, 2, 0, 99) < 55 ? (noise(state, key, 3, 0, 99) < 25 ? 2 : 1) : 0 }, (_, i) => `f${i}`) : [];
  return { season: state.season, round: prepared.round, plan: structuredClone(prepared.plan), score, lateDefense: 0,
    hero: { status, min, stats: null, cues: [] },
    judge: { match: { id: prepared.request.match, met: appeared && noise(state, key, 4, 0, 99) < 50 }, season: { id: prepared.request.season, met: appeared && noise(state, key, 5, 0, 99) < 50 }, fruits, rating },
    replay: { engine: ENGINE_VERSION, check: 'stub', input, events } };
}
function stubWeek(state) {
  const prepared = prepareMatch(state);
  const played = prepared.simple ? runMatch(prepared) : stubPlayed(state, prepared, 'main');
  // カップ戦（B31）: その週にあれば、仮の結果で週に加える（--no-cup で外すと、カップ戦のない旧版の週と同じ）
  const cup = NO_CUP || !cupFixture(state) ? undefined : (() => { const cp = prepareMatch(state, { cup: true }); return cp.simple ? runMatch(cp) : stubPlayed(state, cp, 'cup'); })();
  let subPrepared;
  try { subPrepared = prepareSubMatch(state, prepared, played, { cupMin: cup?.hero.min ?? 0 }); } catch (e) {
    if (MODE === 'stub' && /empty array/.test(e.message)) { SUB_CRASH.n++; return advanceWeek(state, played, undefined, cup); } // 既知の不具合（サブ組の相手の選手が組めない）。数えて、サブ組なしで進める
    const used = new Set(prepared.lineups[0].starters.map((p) => p.id)), rest = squad(state).filter((p) => !used.has(p.id));
    throw new Error(`${e.message} [${state.season}季${state.round}節 本戦${prepared.status} 残り${rest.length}人: 負傷中 ${rest.filter((p) => p.play.cond.injury).length}・GK ${rest.filter((p) => p.play.mainPosition === 'GK').length}・外野 ${rest.filter((p) => p.play.mainPosition !== 'GK').length}]`);
  }
  return advanceWeek(state, played, subPrepared ? stubPlayed(state, subPrepared, 'sub') : undefined, cup);
}

// ── 1キャリア ──
const SUB_CRASH = { n: 0 };
let OPTIONS = {}, MODE = 'stub', OFFER = 'top', YEARS = 40, TRANSFER_POLICY = 'decline', TALK_POLICY = 'off', ARC_POLICY = 'off';
// 特性に入ったゲージの総量（習得 ×GAUGE_MAX＋上がったレベルぶん＋いまのゲージ）。続きものの置き換えで「平均の総ゲージ」が変わらないかを見る
const gaugeTotal = (h) => h.play.traits.length * CONSTS.GAUGE_MAX + h.play.traits.reduce((n, id) => n + CONSTS.LV_GAUGE.slice(0, (h.traitLv?.[id] ?? 1) - 1).reduce((a, b) => a + b, 0), 0) +
  Object.values(h.gauge).reduce((a, b) => a + b, 0) + Object.values(h.lvGauge ?? {}).reduce((a, b) => a + b, 0);
function answerArcPolicy(s, row) {
  const offer = arcOffer(s);
  if (!offer) return s;
  const picks = offer.choices.filter((c) => c !== 'later'), paths = ARC_TYPES[offer.type].choices[offer.ep - 1];
  const want = ARC_POLICY === 'mix' ? (offer.ep + s.season) % 2 ? 'bold' : 'careful' : ARC_POLICY;
  const out = answerArc(s, picks.find((c) => paths[c] === want) ?? picks[0]);
  if (offer.ep === 1) row.arcStart = (row.arcStart ?? 0) + 1;
  if (out.result.ok !== undefined) { row.arcEnd = (row.arcEnd ?? 0) + 1; if (out.result.ok) row.arcOk = (row.arcOk ?? 0) + 1; row.arcGauge = (row.arcGauge ?? 0) + out.result.gauge; }
  return out.state;
}
const pickOffer = (s) => (OFFER === 'low' ? s.offers.at(-1) : s.offers[0]).id;
const worldMean = (world) => [1, 2, 3].map((l) => r1(mean(world[l].map((c) => c.strength))));

function playCamp(s, row, scenes) {
  const focus = CAMP_FOCUS[(s.season - 1) % CAMP_FOCUS.length];
  const scene = focus === 'trait' ? scenes.find((id) => SCENES[id].kind === 'trait') ?? scenes[0] : scenes[0];
  s = setTraining(setCampFocus(s, focus), { scene });
  for (let w = 0; w < 3; w++) {
    const prepared = MODE === 'stub' && w === 2 ? prepareCampMatch(s) : null;
    const out = advanceCamp(s, prepared ? stubPlayed(s, prepared, 'camp') : undefined);
    s = out.state;
    if (out.camp) Object.assign(row, { focus, breakChance: out.camp.chance, breakOk: out.camp.success, breakGain: out.camp.ovr[1] - out.camp.ovr[0], breakTrait: focus === 'trait' });
  }
  row.ovrCamp = overall(s.hero);
  return s;
}
function playSeason(s, row, scenes) {
  const base = ROLES[s.club.role].eval, w = { cupGames: 0, cupApps: 0, cupMin: 0, apps: 0, main: 0, start: 0, sub: 0, subOnly: 0, injured: 0, out: 0, low: 0, capBreak: 0, eval: 0, rating: [], min: 0 };
  const t0 = Date.now();
  for (let r = 0; r < ROUNDS; r++) {
    s = setTraining(s, { scene: scenes[Math.floor(r / WEEKS_PER_SCENE) % scenes.length] });
    const before = s.hero.eval, out = MODE === 'stub' ? stubWeek(s) : advanceWeek(s), m = out.state.matches.at(-1), subMin = out.sub?.hero.min ?? 0;
    s = out.state;
    if (CONSTS.NT.windows.some((x) => x - CONSTS.NT.notice === s.round) && s.phase === 'season') { const odds = ntOdds(s); if (odds.length) (row.ntOdds ??= []).push(odds.map((o) => `${o.team}:${o.rate}`)); } // 代表: 判定のときの資格と招集率
    if (out.nt) (row.nt ??= []).push(out.nt.out ? `${out.nt.team}:out` : `${out.nt.team}:${out.nt.first ? 'first' : 'call'}:${out.nt.games.filter((g) => g.min > 0).length}`);
    const evalWeek = s.hero.eval; // 週の更新の直後の評価（面談の効きを足す前。サブ組の評価の上限の判定はこちらで見る）
    if (TALK_POLICY !== 'off') { // 面談（段階4-b）: 節の合間に届いた話に、方針どおり答える（off のときは何も記録しない = 旧版と同じ進み方）
      const offer = talkOffer(s);
      if (offer) {
        const picks = offer.choices.filter((c) => c !== 'later'), n = s.hero.talk?.log.length ?? 0;
        s = answerTalk(s, TALK_POLICY === 'skip' ? 'later' : TALK_POLICY === 'best' ? (picks.includes('challenge') ? 'challenge' : picks[0]) : picks[n % picks.length]).state;
      }
    }
    if (ARC_POLICY !== 'off') s = answerArcPolicy(s, row); // 続きもの（B79-A5a）
    const status = m.hero.status;
    if (out.cup) { w.cupGames++; if (out.cup.hero.min > 0) w.cupApps++; w.cupMin += out.cup.hero.min; }
    if (m.hero.min > 0 || subMin > 0) w.apps++;
    if (m.hero.min > 0) w.main++;
    if (status === 'start') w.start++;
    if (status === 'injured') w.injured++;
    if (status === 'out') w.out++;
    if (out.sub) w.sub++;
    if (out.sub && m.hero.min === 0) { w.subOnly++; if (evalWeek > Math.max(before, base + SUB_EVAL.cap)) w.capBreak++; }
    if (s.hero.eval <= LOW_EVAL) w.low++;
    w.eval += s.hero.eval; w.min += m.hero.min + subMin;
    if (m.report?.rating != null) w.rating.push(m.report.rating);
  }
  Object.assign(row, { cupGames: w.cupGames, cupApps: w.cupApps, cupMin: w.cupMin, apps: w.apps, mainApps: w.main, starts: w.start, subGames: w.sub, subOnly: w.subOnly, injuredWeeks: w.injured, outWeeks: w.out, lowWeeks: w.low,
    talks: (s.hero.talk?.log ?? []).filter((e) => e[0] === s.season).map((e) => e[2] + ':' + e[3]), capBreak: w.capBreak, subCrash: SUB_CRASH.n, evalMean: r1(w.eval / ROUNDS), evalEnd: s.hero.eval, rating: w.rating.length ? mean(w.rating) : null, ms: Date.now() - t0 });
  return s;
}
function career(seed) {
  let s = newSuccess(seed, OPTIONS);
  s = joinClub(s, pickOffer(s));
  const rows = [], position = s.hero.play.mainPosition, scenes = REQUESTS[position], startLevel = s.club.level;
  let retired = null, truncated = false;
  for (let guard = 0; guard < 40; guard++) {
    SUB_CRASH.n = 0;
    const row = { season: s.season, age: heroAge(s.hero, openingDay(s.season)), level: s.club.level, role: s.club.role, club: s.club.name, pot: s.hero.pot, ovr0: overall(s.hero), eval0: s.hero.eval };
    s = playCamp(s, row, scenes);
    s = playSeason(s, row, scenes);
    row.ovrEnd = overall(s.hero); row.traits = s.hero.play.traits.length; row.gaugeTotal = gaugeTotal(s.hero); row.arcCut = (s.hero.arc?.done ?? []).filter((d) => d[0] === s.season).length - (row.arcEnd ?? 0); row.rank = standings(s.league, s.seed).find((t) => t.name === s.club.name).rank;
    s = advanceYear(s);
    const rep = s.report;
    if (!rep.retired) {
      row.offers = s.transferOffers.map((o) => o.kind);
      row.worldMean = worldMean(s.world);
      row.moves = Object.fromEntries(PROMOTION.flatMap(({ upper, lower }) => [[`${upper}>${lower}`, rep.moves.filter((m) => m[1] === upper && m[2] === lower).length], [`${lower}>${upper}`, rep.moves.filter((m) => m[1] === lower && m[2] === upper).length]]));
      row.dismissed = rep.dismissed; row.managerChanged = rep.manager.changed; row.levelAfter = rep.level.to;
    }
    rows.push(row);
    if (rep.retired) { retired = { age: rep.age, chance: rep.chance, seasons: rep.seasons }; break; }
    if (rows.length >= YEARS) { truncated = true; row.ovrNext = overall(s.hero); break; }
    if (!rep.dismissed && s.transferOffers.length) {
      const pick = TRANSFER_POLICY === 'all' ? s.transferOffers[0] : TRANSFER_POLICY === 'up' ? s.transferOffers.find((o) => o.kind !== 'same') : undefined;
      if (pick) { s = acceptTransfer(s, pick.id); row.moved = pick.kind; } else s = declineTransfers(s);
    }
    s = rep.dismissed ? joinClub(beginOffers(s), pickOffer(beginOffers(s))) : startCamp(s);
  }
  return { seed, position, startLevel, rows, retired, truncated };
}

if (!isMainThread) {
  ({ OPTIONS, MODE, OFFER, YEARS, TRANSFER_POLICY, TALK_POLICY, ARC_POLICY } = workerData.cfg);
  ARC.enabled = ARC_POLICY !== 'off';
  applySets(workerData.sets); // ワーカーは親のコマンド引数を持たないので、差し替えは workerData で渡す
  for (const seed of workerData.seeds) {
    const t0 = Date.now();
    try { const c = career(seed); c.ms = Date.now() - t0; parentPort.postMessage(c); } catch (e) { parentPort.postMessage({ seed, error: `${e.message} @ ${e.stack.split('\n')[1]?.trim()}` }); }
  }
  process.exit(0);
}

// ── 集計・判定 ──
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const flag = (name) => process.argv.includes(`--${name}`);
const engine = flag('engine'), careersN = Number(arg('careers', engine ? 2 : 40)), from = Number(arg('from', 1)), workers = Number(arg('workers', 2));
const cfg = { OPTIONS: arg('position', null) ? { position: arg('position') } : {}, MODE: engine ? 'engine' : 'stub', OFFER: arg('offer', 'top'), YEARS: Number(arg('years', engine ? 3 : 40)), TRANSFER_POLICY: arg('transfer', 'decline'), TALK_POLICY: arg('talk', 'off'), ARC_POLICY: arg('arc', 'off') };
const seeds = Array.from({ length: careersN }, (_, i) => from + i), queues = Array.from({ length: workers }, () => []);
seeds.forEach((sd, i) => queues[i % workers].push(sd));
const t0 = Date.now(), results = [], errors = [];
await Promise.all(queues.filter((q) => q.length).map((q) => new Promise((resolve, reject) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { seeds: q, cfg, sets: SETS } });
  w.on('message', (c) => { if (c.error) { errors.push(c); process.stderr.write(`  [${Math.round((Date.now() - t0) / 1000)}s] seed ${c.seed} エラー: ${c.error}\n`); return; } results.push(c); process.stderr.write(`  [${Math.round((Date.now() - t0) / 1000)}s] seed ${c.seed} ${c.position} ${c.rows.length}季 引退${c.retired?.age ?? '-'}歳\n`); });
  w.on('error', reject); w.on('exit', resolve);
})));
results.sort((a, b) => a.seed - b.seed);
const secs = Math.round((Date.now() - t0) / 1000), fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
const rowsAll = results.flatMap((c) => c.rows.map((r) => ({ ...r, seed: c.seed })));
const verdict = (ok) => (ok ? 'OK' : '外れ');
const out = { engine: ENGINE_VERSION, mode: cfg.MODE, careers: results.length, from, seconds: secs, offer: cfg.OFFER, items: {} };
console.log(`エンジン v${ENGINE_VERSION} / ${engine ? '実エンジン' : '簡易版（試合は仮の結果）'} / ${results.length} キャリア・${rowsAll.length} 季 / ${secs} 秒 / 入団 ${cfg.OFFER === 'low' ? '最下位のオファー' : '最上位のオファー'} / 種 ${from}〜${from + careersN - 1}`);
const seasonsN = rowsAll.length;
if (errors.length) console.log(`※ 途中で例外になったキャリア ${errors.length} 件は集計から除外: ${errors.map((e) => `seed ${e.seed}`).join(', ')}（${[...new Set(errors.map((e) => e.error))].join(' / ')}）`);
if (engine) console.log(`1季あたり ${fmt(mean(rowsAll.map((r) => r.ms)) / 1000)} 秒（週ごとの練習・試合・サブ組の試合・簡易モデルを含む。キャンプの練習試合は別）`);

// ① 成長の曲線
{
  const grow = [], gap = [], byAge = {};
  for (const c of results) {
    const rs = c.rows;
    if (rs.length > 10) { grow.push(rs[10].ovr0 - rs[0].ovr0); gap.push(rs[10].pot - rs[10].ovr0); }
    for (let i = 0; i + 1 < rs.length; i++) (byAge[rs[i].age] ??= []).push(rs[i + 1].ovr0 - rs[i].ovr0);
    if (c.truncated && rs.at(-1).ovrNext !== undefined) (byAge[rs.at(-1).age] ??= []).push(rs.at(-1).ovrNext - rs.at(-1).ovr0);
  }
  const ages = Object.keys(byAge).map(Number).sort((a, b) => a - b), d = (a) => mean(byAge[a]);
  const late27 = ages.filter((a) => a >= 27 && byAge[a].length >= 3), late33 = ages.filter((a) => a >= 33 && byAge[a].length >= 3);
  const ok = { grow: grow.length ? mean(grow) >= 12 && mean(grow) <= 18 : null, gap: gap.length ? mean(gap) <= 10 : null,
    a27: late27.every((a) => d(a) < 1), a33: late33.every((a) => d(a) <= 0) };
  console.log('\n[① 成長の曲線]');
  console.log(`  10年（入団時→11季目の始め）の総合力: 平均 ${fmt(mean(grow))}（${grow.length}人。最小 ${fmt(Math.min(...grow))}・最大 ${fmt(Math.max(...grow))}。目安 +12〜+18）${ok.grow === null ? '' : verdict(ok.grow)}`);
  console.log(`  10年後の潜在との差: 平均 ${fmt(mean(gap))}・最大 ${fmt(Math.max(...gap))}（目安 10 以内）${ok.gap === null ? '' : verdict(ok.gap)}`);
  console.log(`  年齢別の1年の伸び（その年齢の始め→翌年。人数）: ${ages.map((a) => `${a}歳 ${fmt(d(a), 2)}(${byAge[a].length})`).join(' / ')}`);
  console.log(`  27歳以降の伸びが年 +1 未満: ${verdict(ok.a27)}（${late27.map((a) => `${a}:${fmt(d(a), 2)}`).join(' ')}）／ 33歳以降は伸びない（≤0）: ${verdict(ok.a33)}（${late33.map((a) => `${a}:${fmt(d(a), 2)}`).join(' ')}）`);
  out.items.growth = { grow10: mean(grow), gap10: mean(gap), byAge: Object.fromEntries(ages.map((a) => [a, d(a)])), ok };
}
// ② キャリアの長さ
{
  const done = results.filter((c) => c.retired), ages = done.map((c) => c.retired.age), seasons = done.map((c) => c.rows.length);
  const ok = { range: ages.length > 0 && Math.min(...ages) >= 33 && Math.max(...ages) <= 38, med: median(ages) >= 34 && median(ages) <= 36,
    len: mean(seasons) >= 14 && mean(seasons) <= 20 && Math.min(...seasons) >= 14 - 2 && Math.max(...seasons) <= 20 + 1, late: ages.filter((a) => a >= 37).length / (ages.length || 1) >= 0.2 };
  const dist = {}; for (const a of ages) dist[a] = (dist[a] ?? 0) + 1;
  console.log(`\n[② キャリアの長さ]${done.length < results.length ? `（引退まで回したのは ${done.length}/${results.length} 人）` : ''}`);
  console.log(`  引退年齢: ${Object.keys(dist).sort().map((a) => `${a}歳 ${dist[a]}人`).join(' / ')}（${fmt(Math.min(...ages), 0)}〜${fmt(Math.max(...ages), 0)}歳・目安 33〜38）${verdict(ok.range)}`);
  console.log(`  中央値 ${fmt(median(ages))}（目安 34〜36）${verdict(ok.med)} ／ 37歳以降まで続く割合 ${fmt(100 * ages.filter((a) => a >= 37).length / (ages.length || 1))}%（目安 20% 以上）${verdict(ok.late)}`);
  console.log(`  シーズン数: 平均 ${fmt(mean(seasons))}（最小 ${Math.min(...seasons)}・最大 ${Math.max(...seasons)}。目安 14〜20）${verdict(ok.len)}`);
  out.items.career = { ages: dist, median: median(ages), seasons: mean(seasons), ok };
}
// ③ 昇降格
{
  const expect = Object.fromEntries(PROMOTION.flatMap(({ upper, lower, count }) => [[`${upper}>${lower}`, count], [`${lower}>${upper}`, count]]));
  const withMoves = rowsAll.filter((r) => r.moves), bad = withMoves.filter((r) => Object.entries(expect).some(([k, n]) => r.moves[k] !== n));
  const dev = [1, 2, 3].map((l) => { const v = withMoves.map((r) => r.worldMean[l - 1] - (THRESH[l] + CLUB_CENTER)); return { level: l, mean: mean(v), maxAbs: Math.max(...v.map(Math.abs)) }; });
  const late = [1, 2, 3].map((l) => { const v = withMoves.filter((r) => r.season >= 15).map((r) => r.worldMean[l - 1] - (THRESH[l] + CLUB_CENTER)); return v.length ? mean(v) : NaN; });
  const done = [], all = [];
  for (const c of results) {
    let run = 0, prev = null;
    c.rows.forEach((r, i) => { if (prev !== null && r.level !== prev) { done.push(run); run = 0; } run++; prev = r.level; if (i === c.rows.length - 1) all.push(run); });
  }
  const stay = mean([...done, ...all]), stayDone = mean(done);
  const ok = { slots: bad.length === 0, drift: dev.every((d) => d.maxAbs <= 10), stay: stay >= 3 };
  console.log('\n[③ 昇降格]');
  console.log(`  入れ替わりの数が枠どおり（J1↔J2 3・J2↔J3 2）: ${withMoves.length - bad.length}/${withMoves.length} 季 ${verdict(ok.slots)}`);
  console.log(`  強さの平均の中心からのずれ（段階1=J3・2=J2・3=J1。全季の平均／最大。目安 ±10）: ${dev.map((d) => `${d.level}: ${fmt(d.mean, 2)}／${fmt(d.maxAbs, 2)}`).join(' ・ ')}（15季目以降の平均 ${late.map((v) => fmt(v, 2)).join(' / ')}）${verdict(ok.drift)}`);
  console.log(`  主人公のクラブの段階の滞在: 平均 ${fmt(stay, 2)} 季（最後の区間を含む。引退・打ち切りで切れた区間を除くと ${fmt(stayDone, 2)}。目安 3 以上）${verdict(ok.stay)}。昇降格・解雇で段階が変わった回数 ${done.length}（${results.length} キャリア）`);
  out.items.league = { slotsBad: bad.length, rows: withMoves.length, dev, stay, stayDone, ok };
}
// ④ 悪循環
{
  const young = rowsAll.filter((r) => r.role === 'young'), stuck = young.filter((r) => r.lowWeeks >= ROUNDS * STICK_SHARE);
  const sum = (a, f) => a.reduce((n, r) => n + f(r), 0), appsAll = sum(rowsAll, (r) => r.apps) / (seasonsN * ROUNDS), appsYoung = young.length ? sum(young, (r) => r.apps) / (young.length * ROUNDS) : NaN;
  const healthy = (rs) => sum(rs, (r) => r.apps) / (sum(rs, (r) => ROUNDS - r.injuredWeeks) || 1);
  const capBreak = sum(rowsAll, (r) => r.capBreak), roles = ['main', 'rotation', 'young'].map((role) => { const rs = rowsAll.filter((r) => r.role === role); return { role, n: rs.length, apps: rs.length ? sum(rs, (r) => r.apps) / (rs.length * ROUNDS) : NaN, starts: rs.length ? sum(rs, (r) => r.starts) / (rs.length * ROUNDS) : NaN, sub: rs.length ? sum(rs, (r) => r.subGames) / rs.length : NaN, eval: mean(rs.map((r) => r.evalMean)) }; });
  const ok = { stuck: young.length === 0 || stuck.length / young.length < 0.1, apps: appsAll >= 0.9, young: young.length === 0 || appsYoung >= 0.9, cap: capBreak === 0 };
  console.log('\n[④ 悪循環]');
  console.log(`  若手枠の季で、評価が ${LOW_EVAL} 以下の週が半分以上の季: ${stuck.length}/${young.length} 季 = ${fmt(100 * stuck.length / (young.length || 1))}%（目安 10% 未満）${verdict(ok.stuck)}`);
  console.log(`  何らかの試合（本戦・サブ組）に出た週: 全体 ${fmt(100 * appsAll)}%（怪我の週を除くと ${fmt(100 * healthy(rowsAll))}%）・若手枠 ${fmt(100 * appsYoung)}%（目安 90% 以上）${verdict(ok.apps && ok.young)}`);
  console.log(`  サブ組だけの週で評価が「前の値と 立場の初期値+${SUB_EVAL.cap}」の大きいほうを超えた回数: ${capBreak}（目安 0）${verdict(ok.cap)}`);
  console.log('  立場 | 季数 | 出場した週% | 先発% | サブ組/季 | 評価の平均: ' + roles.map((r) => `${ROLES[r.role].name} ${r.n}・${fmt(100 * r.apps)}・${fmt(100 * r.starts)}・${fmt(r.sub)}・${fmt(r.eval)}`).join(' ／ '));
  out.items.spiral = { youth: young.length, stuck: stuck.length, appsAll, appsYoung, capBreak, roles, ok };
}
// ⑤ 飛躍
{
  const camp = rowsAll.filter((r) => r.breakOk !== undefined), young = camp.filter((r) => r.age >= 18 && r.age <= 22), ys = young.filter((r) => r.breakOk), rate = young.length ? ys.length / young.length : NaN;
  const gainOk = ys.map((r) => r.breakGain), gainAll = camp.filter((r) => r.breakOk).map((r) => r.breakGain), gainMiss = camp.filter((r) => !r.breakOk).map((r) => r.breakGain);
  const byAge = {}; for (const r of camp) { const k = Math.min(r.age, 30); (byAge[k] ??= []).push(r.breakOk ? 1 : 0); }
  const TOL = 0.5, overRows = rowsAll.filter((r) => [r.ovrCamp, r.ovrEnd].some((v) => v > r.pot + TOL)), over = overRows.length, overAny = rowsAll.filter((r) => [r.ovrCamp, r.ovrEnd].some((v) => v > r.pot + 1e-9)), overMax = Math.max(0, ...overAny.map((r) => Math.max(r.ovrCamp, r.ovrEnd) - r.pot));
  const ok = { rate: rate * 10 >= 2 && rate * 10 <= 4, gain: gainOk.length === 0 || (mean(gainOk) >= 2 && mean(gainOk) <= 3), over: over === 0 };
  console.log('\n[⑤ 飛躍]');
  console.log(`  18〜22歳の飛躍率 ${fmt(100 * rate)}%（${ys.length}/${young.length} 回）= 10年あたり ${fmt(10 * rate, 2)} 回（目安 2〜4）${verdict(ok.rate)}。全年齢 ${fmt(100 * camp.filter((r) => r.breakOk).length / (camp.length || 1))}%`);
  console.log(`  年齢別の飛躍率: ${Object.keys(byAge).map(Number).sort((a, b) => a - b).map((a) => `${a}${a === 30 ? '+' : ''}歳 ${fmt(100 * mean(byAge[a]), 0)}%(${byAge[a].length})`).join(' / ')}`);
  const byFocus = ['body', 'tech', 'trait'].map((f) => `${f} ${fmt(mean(ys.filter((r) => r.focus === f).map((r) => r.breakGain)), 2)}(${ys.filter((r) => r.focus === f).length})`).join(' ・ ');
  console.log(`  飛躍の年（18〜22歳）のキャンプでの総合力の伸び: 平均 ${fmt(mean(gainOk), 2)}（${gainOk.length}回。目安 +2〜+3）${gainOk.length ? verdict(ok.gain) : ''}。重点別 ${byFocus} ／ 全年齢 ${fmt(mean(gainAll), 2)}（${gainAll.length}回）・不発 ${fmt(mean(gainMiss), 2)}（${gainMiss.length}回）`);
  console.log(`  特性の重点の飛躍（最終週の場面しだいで群が変わる）: 成功 ${fmt(100 * mean(camp.filter((r) => r.breakTrait).map((r) => (r.breakOk ? 1 : 0))), 0)}%・伸び ${fmt(mean(camp.filter((r) => r.breakTrait && r.breakOk).map((r) => r.breakGain)), 2)}`);
  console.log(`  総合力が潜在を ${TOL} 超えて上回った季: ${over}/${seasonsN}（目安 0。わずかでも上回った季 ${overAny.length}・最大 +${fmt(overMax, 2)}。潜在は整数に丸めた値）${verdict(ok.over)}`);
  out.items.breakthrough = { rate, per10: rate * 10, gain: mean(gainOk), over, ok };
}
// ⑥ 移籍オファー（段階4-a。目安は設計メモ: 生涯で数回・毎年は来ない・飛び級は100キャリアに数件）
{
  const kinds = ['same', 'up', 'jump'], years = rowsAll.filter((r) => r.offers), n = results.length;
  const count = (f) => results.filter(f).length, per = (k) => years.filter((r) => r.offers.includes(k)).length;
  const withOffer = years.filter((r) => r.offers.length), moved = rowsAll.filter((r) => r.moved), jumpCareers = count((c) => c.rows.some((r) => r.moved === 'jump'));
  const offerCareers = results.map((c) => c.rows.filter((r) => r.offers?.length).length), moves = results.map((c) => c.rows.filter((r) => r.moved).length);
  const cnt = withOffer.map((r) => r.offers.length), mk = (k) => moved.filter((r) => r.moved === k).length;
  console.log(`\n[⑥ 移籍オファー]（方針: ${cfg.TRANSFER_POLICY === 'decline' ? '全部断る = オファーを入れる前と同じ進み方' : cfg.TRANSFER_POLICY === 'up' ? '上・飛び級だけ受ける' : '来たら最初のを受ける'}）`);
  console.log(`  オファーが届いた季 ${withOffer.length}/${years.length}（${fmt(100 * withOffer.length / (years.length || 1))}%）・1キャリアあたり ${fmt(mean(offerCareers), 2)} 回（最大 ${Math.max(...offerCareers)}）・届いた季の件数 平均 ${fmt(mean(cnt), 2)}`);
  console.log(`  種類別（その種類を含む季）: ${kinds.map((k) => `${k} ${per(k)}`).join(' ・ ')} ／ 1人でも飛び級のオファーが来たキャリア ${count((c) => c.rows.some((r) => r.offers?.includes('jump')))}/${n}`);
  console.log(`  移籍した回数: 計 ${moved.length}・1キャリアあたり ${fmt(mean(moves), 2)}（同 ${mk('same')}・上 ${mk('up')}・飛び級 ${mk('jump')}）／ 飛び級した割合 ${fmt(100 * jumpCareers / n)}%（${jumpCareers}/${n}。目安 100 キャリアに数件）`);
  out.items.transfer = { policy: cfg.TRANSFER_POLICY, offerSeasons: withOffer.length, seasons: years.length, perCareer: mean(offerCareers), moved: moved.length, movesPerCareer: mean(moves), jumpCareers, careers: n, byKind: Object.fromEntries(kinds.map((k) => [k, per(k)])) };
}
// ⑦ 面談（段階4-b。目安: 年に数回・多すぎない。off のときは出ない）
{
  const talks = rowsAll.map((r) => r.talks ?? []), per = talks.map((t) => t.length), topics = {}, choices = {};
  for (const t of talks.flat()) { const [topic, choice] = t.split(':'); topics[topic] = (topics[topic] ?? 0) + 1; choices[choice] = (choices[choice] ?? 0) + 1; }
  const ok = { few: cfg.TALK_POLICY === 'off' || mean(per) <= CONSTS.TALK.perSeason, cap: Math.max(0, ...per) <= CONSTS.TALK.perSeason };
  console.log(`\n[⑦ 面談]（方針: ${cfg.TALK_POLICY}。簡易版は試合の得点・アシストを持たないので「goal」の話題は出ない）`);
  console.log(`  1季あたり ${fmt(mean(per), 2)} 回（最大 ${Math.max(0, ...per)}・上限 ${CONSTS.TALK.perSeason}）${verdict(ok.few && ok.cap)} ／ 話題別: ${Object.entries(topics).map(([k, v]) => `${k} ${v}`).join(' ・ ') || 'なし'} ／ 応じ方別: ${Object.entries(choices).map(([k, v]) => `${k} ${v}`).join(' ・ ') || 'なし'}`);
  out.items.talk = { policy: cfg.TALK_POLICY, perSeason: mean(per), topics, choices, ok };
}
// ⑧ 日本代表（B65 N-1。設計案の数値は案: 基本40%・活躍で10〜90%。測って外れが大きければ報告してから決める）
{
  const rank = { u20: 1, u23: 2, a: 3 }, name = { u20: 'U-20', u23: 'U-23', a: 'A代表' }, n = results.length;
  const calls = rowsAll.flatMap((r) => (r.nt ?? []).filter((x) => !x.endsWith(':out')).map((x) => ({ age: r.age, team: x.split(':')[0], first: x.endsWith(':first') || x.split(':')[1] === 'first' })));
  const top = (c) => Math.max(0, ...c.rows.flatMap((r) => (r.nt ?? []).filter((x) => !x.endsWith(':out')).map((x) => rank[x.split(':')[0]])));
  const reached = [0, 1, 2, 3].map((k) => results.filter((c) => top(c) === k).length);
  const firstAge = (team) => results.map((c) => { const r = c.rows.find((x) => (x.nt ?? []).some((v) => v.startsWith(`${team}:`) && !v.endsWith(':out'))); return r ? r.age : null; }).filter((v) => v !== null);
  const eligible = rowsAll.filter((r) => r.ntOdds), rates = eligible.flatMap((r) => r.ntOdds.map((w) => Number(w[0].split(':')[1])));
  const hist = Array.from({ length: 9 }, (_, i) => rates.filter((v) => v >= 10 + i * 10 && v < 20 + i * 10 + (i === 8 ? 1 : 0)).length);
  const perSeason = rowsAll.map((r) => (r.nt ?? []).filter((x) => !x.endsWith(':out')).length), byAge = {};
  for (const r of rowsAll) { const k = Math.min(r.age, 34); (byAge[k] ??= []).push((r.nt ?? []).filter((x) => !x.endsWith(':out')).length); }
  console.log(`\n[⑧ 日本代表]（簡易版の試合は仮の結果。活躍の補正は仮の採点・出場に依存する）`);
  console.log(`  到達（キャリア ${n} 人中）: 代表なし ${reached[0]} ・ 最高が U-20 ${reached[1]} ・ U-23 ${reached[2]} ・ A代表 ${reached[3]}（${fmt(100 * reached[3] / n)}%）`);
  console.log(`  初招集の年齢（中央値/件数）: ${['u20', 'u23', 'a'].map((t) => { const a = firstAge(t); return `${name[t]} ${a.length ? fmt(median(a)) : '-'}歳/${a.length}`; }).join(' ・ ')}`);
  console.log(`  1季あたりの招集 ${fmt(mean(perSeason), 2)} 回（窓は年${CONSTS.NT.windows.length}回）・招集のあった季 ${fmt(100 * perSeason.filter((v) => v > 0).length / seasonsN)}%・招集を判定した窓（資格あり）${rates.length} 回`);
  console.log(`  資格のある窓の招集率の分布（10%刻み 10〜90）: ${hist.join(' / ')}（平均 ${fmt(mean(rates))}%）`);
  console.log(`  年齢別の1季あたり招集回数: ${Object.keys(byAge).map(Number).sort((a, b) => a - b).map((a) => `${a}歳${fmt(mean(byAge[a]), 2)}(${byAge[a].length})`).join(' ')}`);
  const teamN = Object.fromEntries(['u20', 'u23', 'a'].map((t) => [t, calls.filter((c) => c.team === t).length]));
  console.log(`  招集の内訳: U-20 ${teamN.u20} ・ U-23 ${teamN.u23} ・ A代表 ${teamN.a}（初招集 ${calls.filter((c) => c.first).length}: U-20 ${calls.filter((c) => c.first && c.team === 'u20').length} ・ U-23 ${calls.filter((c) => c.first && c.team === 'u23').length} ・ A ${calls.filter((c) => c.first && c.team === 'a').length}）`);
  out.items.nt = { careers: n, reached, perSeason: mean(perSeason), calls: teamN, rateHist: hist, rateMean: mean(rates), firstAge: Object.fromEntries(['u20', 'u23', 'a'].map((t) => [t, median(firstAge(t))])) };
}
// ⑨ 続きもの（B79-A5a。目安: アーク込みで 10年の伸び・習得までの平均季・総ゲージが、アークなしの ±5% 以内）
{
  const sum = (f) => rowsAll.reduce((n, r) => n + (f(r) ?? 0), 0), n = results.length;
  const reach = (k) => results.map((c) => c.rows.findIndex((r) => r.traits >= k)).filter((i) => i >= 0).map((i) => i + 1);
  const g10 = results.filter((c) => c.rows.length >= 10).map((c) => c.rows[9].gaugeTotal), gEnd = results.map((c) => c.rows.at(-1).gaugeTotal);
  console.log(`\n[⑨ 続きもの]（方針: ${cfg.ARC_POLICY}${cfg.ARC_POLICY !== 'off' ? `・ひらめき ${CONSTS.SPARK.arcChance}/1万（off は ${CONSTS.SPARK.chance}）・成功 +${ARC.successGauge}` : ''}）`);
  console.log(`  1キャリアあたり 始まり ${fmt(sum((r) => r.arcStart) / n, 2)}・3話目まで ${fmt(sum((r) => r.arcEnd) / n, 2)}・成功 ${fmt(sum((r) => r.arcOk) / n, 2)}・中断 ${fmt(sum((r) => r.arcCut) / n, 2)}・ゲージ ${fmt(sum((r) => r.arcGauge) / n, 1)}`);
  console.log(`  特性に入ったゲージの総量: 10季目の終わり 平均 ${fmt(mean(g10), 1)}（${g10.length}人）・引退時 ${fmt(mean(gEnd), 1)}／続きもの由来の割合（10季まで）${fmt(100 * sum((r) => (r.season <= 10 ? r.arcGauge : 0)) / (mean(g10) * g10.length || 1), 1)}%`);
  console.log(`  習得までの季（1つ目・2つ目・3つ目。到達した人の平均）: ${[1, 2, 3].map((k) => `${fmt(mean(reach(k)), 2)}(${reach(k).length})`).join(' ・ ')}`);
  out.items.arc = { policy: cfg.ARC_POLICY, perCareer: { start: sum((r) => r.arcStart) / n, end: sum((r) => r.arcEnd) / n, ok: sum((r) => r.arcOk) / n, gauge: sum((r) => r.arcGauge) / n },
    gauge10: mean(g10), gaugeEnd: mean(gEnd), reach: [1, 2, 3].map((k) => mean(reach(k))) };
}
const cupG = rowsAll.reduce((n, r) => n + (r.cupGames ?? 0), 0), cupA = rowsAll.reduce((n, r) => n + (r.cupApps ?? 0), 0);
console.log(`カップ戦 ${fmt(cupG / seasonsN, 2)} 試合/季・主人公の出場 ${fmt(cupA / seasonsN, 2)} 試合/季`);
const sub = rowsAll.reduce((n, r) => n + r.subGames, 0), crash = rowsAll.reduce((n, r) => n + (r.subCrash ?? 0), 0);
if (crash) console.log(`※ サブ組の試合が組めず例外になる週 ${crash} 回（簡易版はサブ組なしで進めた）`);
console.log(`\nサブ組の試合 ${fmt(sub / seasonsN)} 本/季・本戦の評価の平均 ${fmt(mean(rowsAll.map((r) => r.evalMean)))}・平均採点 ${fmt(mean(rowsAll.filter((r) => r.rating !== null).map((r) => r.rating)), 2)}・ポジション ${[...new Set(results.map((c) => c.position))].join('/')}`);
console.log(`所要 ${secs} 秒（${results.length} キャリア・${seasonsN} 季 = 1季 ${fmt(secs * workers / Math.max(1, seasonsN), 2)} 秒/ワーカー）`);
const bad = Object.entries(out.items).flatMap(([k, v]) => Object.entries(v.ok ?? {}).filter(([, x]) => x === false).map(([n]) => `${k}.${n}`));
console.log(`外れた項目: ${bad.length ? bad.join(' ・ ') : 'なし'}${SETS.length ? `（差し替え: ${SETS.join(' ')}）` : ''}`);
const j = arg('json', null);
if (j) { writeFileSync(j, JSON.stringify({ summary: out, results })); console.log(`詳細: ${j}`); }

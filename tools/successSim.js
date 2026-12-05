// サクセス段階1の面白さの判定基準（設計書 6.6）の自動試算。エンジンの実試合で、主力・ローテ・若手のキャリアを1シーズンずつ回す。
//   node tools/successSim.js [--careers 4] [--growth 12] [--workers 2] [--from 1] [--roles main,rotation,young] [--position FW] [--json 出力先]
// --position: 主人公のポジションをそろえる（採点・得点の確認用。省略はおまかせ）
// 目安1（練習配分の差）だけは試合をエンジンで回さない簡易版（出場は先発の90分扱い）。ほかは実試合。
// 4キャリア×3立場×38節 = 456試合で、並列2なら約16分（1試合 約4秒）。種は --from 以降（調整は 1〜99999、確認は 100000 以上）。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { newSuccess, joinClub, advanceWeek, setTraining, setCampFocus, advanceCamp, prepareMatch } from '../sim/success/state.js';
import { REQUESTS, ROLES, ROUNDS, EVAL_MIN, CAMP_FOCUS } from '../sim/success/consts.js';
import { SCENES } from '../sim/success/scenes.js';
import { AB, NAB } from '../engine/abil.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import * as CONSTS from '../sim/success/consts.js';

// --set 定数.項目=値（例: --set GROWTH.mult=0.8）: 試算の中だけ consts.js のオブジェクトの定数を差し替える（ファイルは変えない）。ワーカーは親の引数を持たないので workerData で渡す
const applySets = (sets) => {
  for (const spec of sets) {
    const [path, value] = spec.split('='), keys = path.split('.'), last = keys.pop();
    let o = CONSTS[keys[0]]; for (const k of keys.slice(1)) o = o?.[k];
    if (!o || typeof o !== 'object' || !(last in o)) throw new Error(`--set ${spec}: オブジェクトの定数ではありません`);
    o[last] = Number(value);
  }
};
const SETS = process.argv.flatMap((a, i, v) => (a === '--set' ? [v[i + 1]] : []));
applySets(SETS);

const KEYS = Object.keys(AB);
const WEEKS_PER_SCENE = 6;
const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : NaN);
const pct = (n, d) => (d ? Math.round(1000 * n / d) / 10 : NaN);

// role の立場になるオファーを持つ種を from から探して n 個
function findSeeds(role, n, from, options) {
  const out = [];
  for (let seed = from; out.length < n && seed < from + 5000; seed++) {
    const offer = newSuccess(seed, options).offers.find((o) => o.role === role);
    if (offer) out.push({ seed, offer: offer.id });
  }
  return out;
}
let OPTIONS = {};
const join = ({ seed, offer }) => { const s = newSuccess(seed, OPTIONS); return joinClub(s, offer); };

// 実試合の1シーズン。練習はポジションの要求の場面を6週ずつ。
function season(role, job) {
  let s = join(job);
  const position = s.hero.play.mainPosition, scenes = REQUESTS[position], weeks = [];
  for (let r = 0; r < ROUNDS; r++) {
    const scene = scenes[Math.floor(r / WEEKS_PER_SCENE) % scenes.length];
    s = advanceWeek(setTraining(s, { scene }), undefined).state;
    const m = s.matches.at(-1), rep = m.report;
    weeks.push({ r, scene, status: m.hero.status, min: m.hero.min, goals: m.hero.stats?.goals ?? 0, ast: m.hero.stats?.ast ?? 0,
      appeared: !!rep && rep.rating !== null, rating: rep?.rating ?? null, fruits: rep?.fruits.length ?? 0,
      request: rep?.request ?? null, seasonReq: rep?.season ?? null, eval: rep ? rep.eval.after : null, evalBefore: rep ? rep.eval.before : null,
      sub: m.hero.status === 'bench' && m.hero.min > 0 });
  }
  // 出場なしの週の評価（レポートに無いので、最後の値を引き継ぐ）は使わない。評価の推移は出場した週だけ
  return { kind: 'season', role, seed: job.seed, position, club: s.club.name, level: s.club.level, weeks, finalEval: s.hero.eval };
}

// 目安1: 同じ主人公で配分を変えた2通りの1シーズン。試合は回さない（先発の90分扱い）。
function stubSeason(job, scene) {
  let s = join(job);
  // 入団後は3週のキャンプ（Y4）。同じ重点・同じ場面で通す（最終週の練習試合はここで実行）
  if (s.phase === 'camp') { s = setTraining(setCampFocus(s, CAMP_FOCUS[0]), { scene }); for (let w = 0; w < 3; w++) s = advanceCamp(s).state; }
  s = setTraining(s, { scene });
  while (s.phase === 'season') {
    const p = prepareMatch(s);
    s = advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [0, 0], hero: { status: p.status, min: 0, stats: null, cues: [] },
      replay: { engine: ENGINE_VERSION, check: 'stub', input: p.input, events: [] } }).state;
  }
  return s.hero.play.ab;
}
const topKeys = (sc) => Object.entries(SCENES[sc].weights).filter(([, w]) => w >= 60).map(([k]) => KEYS.indexOf(k));
function growth(job) {
  const s = join(job), scenes = REQUESTS[s.hero.play.mainPosition];
  // 重点の能力が重ならない2つの場面を、先頭から探す
  let pair = null;
  for (const a of scenes) for (const b of scenes) if (!pair && a < b && topKeys(a).every((k) => !topKeys(b).includes(k))) pair = [a, b];
  if (!pair) return { kind: 'growth', seed: job.seed, skipped: true };
  const [a, b] = pair, abA = stubSeason(job, a), abB = stubSeason(job, b);
  const diff = (sc, x, y) => mean(topKeys(sc).map((k) => x[k] - y[k]));
  return { kind: 'growth', seed: job.seed, position: s.hero.play.mainPosition, scenes: pair, diffA: diff(a, abA, abB), diffB: diff(b, abB, abA) };
}

if (!isMainThread) {
  OPTIONS = workerData.options;
  applySets(workerData.sets);
  for (const j of workerData.jobs) parentPort.postMessage(j.kind === 'growth' ? growth(j) : season(j.role, j));
  process.exit(0);
}

const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const careers = Number(arg('careers', 4)), growthN = Number(arg('growth', 12)), workers = Number(arg('workers', 2)), from = Number(arg('from', 1));
const roles = arg('roles', 'main,rotation,young').split(','), position = arg('position', null);
OPTIONS = position ? { position } : {};
const jobs = [];
for (const role of roles) for (const j of findSeeds(role, careers, from, OPTIONS)) jobs.push({ kind: 'season', role, ...j });
// 重い順に配る代わりに、立場を交互に並べて各ワーカーの負荷をそろえる
const interleaved = [];
for (let i = 0; i < careers; i++) for (const role of roles) { const j = jobs.find((x) => x.role === role && !x.used && (x.used = true)); if (j) interleaved.push(j); }
const growthSeeds = [...Array(growthN)].map((_, i) => ({ kind: 'growth', seed: from + i, offer: 'o1' }));
const queues = Array.from({ length: workers }, () => []);
[...interleaved, ...growthSeeds].forEach((j, i) => queues[i % workers].push(j));
const t0 = Date.now(), results = [];
await Promise.all(queues.map((q) => new Promise((resolve, reject) => {
  const w = new Worker(new URL(import.meta.url), { workerData: { jobs: q, options: OPTIONS, sets: SETS } });
  w.on('message', (r) => { results.push(r); process.stderr.write(`  [${Math.round((Date.now() - t0) / 1000)}s] ${r.kind} ${r.role ?? ''} seed ${r.seed}\n`); });
  w.on('error', reject); w.on('exit', resolve);
})));

// ── 集計 ──
const seasons = results.filter((r) => r.kind === 'season'), out = { engine: ENGINE_VERSION, careers, from };
const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
console.log(`エンジン v${ENGINE_VERSION} / 実試合 ${seasons.length * ROUNDS} 節 / ${Math.round((Date.now() - t0) / 1000)} 秒`);

// 目安1
const g = results.filter((r) => r.kind === 'growth' && !r.skipped), diffs = g.flatMap((r) => [r.diffA, r.diffB]);
console.log(`\n[1] 練習配分の差（重点の能力の平均差。目安 +2 以上。簡易版 ${g.length}人×2方向）: 平均 ${fmt(mean(diffs), 2)}（最小 ${fmt(Math.min(...diffs), 2)}・最大 ${fmt(Math.max(...diffs), 2)}）`);
out.growth = { mean: mean(diffs), n: diffs.length };

// 立場ごと
console.log('\n立場 | キャリア | 出場% | 先発% | 成果1回以上%（出場試合） | 平均採点 | 主人公の得点/季 | 評価（最小〜最大・最終平均）');
out.roles = {};
for (const role of roles) {
  const rs = seasons.filter((r) => r.role === role), w = rs.flatMap((r) => r.weeks), app = w.filter((x) => x.appeared);
  const row = { n: rs.length, appear: pct(w.filter((x) => x.min > 0).length, w.length), start: pct(w.filter((x) => x.status === 'start').length, w.length),
    fruit1: pct(app.filter((x) => x.fruits >= 1).length, app.length), rating: mean(app.map((x) => x.rating)),
    goals: mean(rs.map((r) => r.weeks.reduce((n, x) => n + x.goals, 0))), evalMin: Math.min(...app.map((x) => x.eval)), evalMax: Math.max(...app.map((x) => x.eval)),
    evalFinal: mean(rs.map((r) => r.finalEval)),
    startBySeason: rs.map((r) => pct(r.weeks.filter((x) => x.status === 'start').length, ROUNDS)),
    startByBlock: [0, 1, 2, 3].map((b) => pct(w.filter((x) => x.r >= b * 10 && x.r < b * 10 + 10 && x.status === 'start').length, w.filter((x) => x.r >= b * 10 && x.r < b * 10 + 10).length)) };
  out.roles[role] = row;
  console.log(`${ROLES[role].name} | ${row.n} | ${fmt(row.appear)} | ${fmt(row.start)} | ${fmt(row.fruit1)} | ${fmt(row.rating, 2)} | ${fmt(row.goals)} | ${row.evalMin}〜${row.evalMax}・${fmt(row.evalFinal)}`);
  console.log(`   先発率（季ごと）: ${row.startBySeason.join(' / ')}　（10節ごと・全季: ${row.startByBlock.join(' / ')}）`);
}
// 目安2・4
const all = seasons.flatMap((r) => r.weeks.map((x) => ({ ...x, role: r.role, position: r.position })));
const apps = all.filter((x) => x.appeared);
console.log(`\n[2] 成果が1回以上（出場試合の全体。意識した場面は毎週あり。目安 50% 以上）: ${fmt(pct(apps.filter((x) => x.fruits >= 1).length, apps.length))}%`);
console.log(`[4] 出場した節の割合（全体）: ${fmt(pct(all.filter((x) => x.min > 0).length, all.length))}%（目安 70% 以上）`);
out.fruit1 = pct(apps.filter((x) => x.fruits >= 1).length, apps.length);
// 評価が低いとき: 前の出場週で評価が EVAL_MIN+10 以下だった次の週の出場率
{
  let low2 = 0, played = 0;
  for (const r of seasons) {
    let last = null;
    for (const x of r.weeks) {
      if (last !== null && last <= EVAL_MIN + 10) { low2++; if (x.min > 0) played++; }
      if (x.eval !== null) last = x.eval;
    }
  }
  console.log(`    評価が下限+10以下の直後の週: ${low2} 週中 出場 ${played} 週 = ${fmt(pct(played, low2))}%`);
  out.lowEvalAppear = { weeks: low2, played };
}
// 場面別
console.log('\n場面別 | 意識中の出場 | 成果1回以上% | 平均回数 | 要求（その場面が要求だった出場試合）の達成% | 出場数');
const byScene = {}, byReq = {};
for (const x of apps) {
  (byScene[x.scene] ??= []).push(x);
  if (x.request) (byReq[x.request.id] ??= []).push(x);
}
out.scenes = {};
for (const id of Object.keys(SCENES)) {
  const a = byScene[id] ?? [], q = byReq[id] ?? [];
  if (!a.length && !q.length) continue;
  out.scenes[id] = { n: a.length, fruit1: pct(a.filter((x) => x.fruits >= 1).length, a.length), mean: mean(a.map((x) => x.fruits)), reqN: q.length, reqMet: pct(q.filter((x) => x.request.met).length, q.length) };
  console.log(`${id} | ${a.length} | ${fmt(out.scenes[id].fruit1)} | ${fmt(out.scenes[id].mean, 2)} | ${fmt(out.scenes[id].reqMet)}（${q.length}） | ${a.length}`);
}
const reqAll = apps.filter((x) => x.request);
console.log(`\n要求の達成率（出場試合・全場面）: ${fmt(pct(reqAll.filter((x) => x.request.met).length, reqAll.length))}%（${reqAll.length} 試合。目安 35〜75%）`);
out.reqMet = pct(reqAll.filter((x) => x.request.met).length, reqAll.length);
const subs = all.filter((x) => x.sub);
console.log(`途中出場の試合: ${subs.length} 試合（成果1回以上 ${fmt(pct(subs.filter((x) => x.fruits >= 1).length, subs.length))}%）`);
// 採点と得点の分布
const ratings = apps.map((x) => x.rating);
console.log(`\n平均採点 ${fmt(mean(ratings), 2)}（中央値 ${fmt([...ratings].sort((a, b) => a - b)[Math.floor(ratings.length / 2)], 1)}・7以上 ${fmt(pct(ratings.filter((v) => v >= 7).length, ratings.length))}%・8以上 ${fmt(pct(ratings.filter((v) => v >= 8).length, ratings.length))}%・9以上 ${fmt(pct(ratings.filter((v) => v >= 9).length, ratings.length))}%）`);
console.log('ポジション別: ' + [...new Set(seasons.map((r) => r.position))].map((p) => {
  const rs = seasons.filter((r) => r.position === p), a = rs.flatMap((r) => r.weeks).filter((x) => x.appeared);
  return `${p} 採点${fmt(mean(a.map((x) => x.rating)), 2)} 得点${fmt(mean(rs.map((r) => r.weeks.reduce((n, x) => n + x.goals, 0))))}（${rs.length}季）`;
}).join(' / '));
out.rating = { mean: mean(ratings) };
const j = arg('json', null);
if (j) { writeFileSync(j, JSON.stringify({ summary: out, results })); console.log(`\n詳細: ${j}`); }

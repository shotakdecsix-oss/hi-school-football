// 実エンジン（現行 main）の対戦。組ごとに試合を回し、1試合1行で追記（途中で止めても続きから）。
import { readFileSync, appendFileSync, existsSync } from 'node:fs';
const R = '/tmp/e/base';
const [{ createMatch, run, frame }, { enableStats, getStats }, { RULES }, { EV }, { sampleInput }, { AB }] = await Promise.all(
  ['engine/match.js', 'engine/stats.js', 'data/rules.js', 'engine/consts.js', 'engine/sample.js', 'engine/abil.js'].map((f) => import(`${R}/${f}`)));
const out = process.argv[2] || '/tmp/e/m.jsonl', N = +(process.argv[3] || 96), only = process.argv[4];
const PAIRS = ['base:run', 'base:phys', 'base:dfn', 'base:runW', 'p1:run', 'p1:phys', 'p1:dfn', 'A:run', 'A:runW', 'B:run', 'B:phys', 'B:dfn', 'C:run', 'C:phys', 'D:dfn', 'S:STM', 'S:STMWRK', 'S:PACE', 'S:TECH'].filter((p) => !only || new RegExp(only).test(p));
const BOOST = { STM: ['STM'], STMWRK: ['STM', 'WRK'], PACE: ['SPD', 'ACC'], TECH: ['PAS', 'TRP', 'DRI', 'SHT'] };
const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return r.p + '|' + r.i; }) : []);
const rename = (t, x) => { const ids = new Set([...t.players, ...(t.bench || [])].map((p) => p.id)); const walk = (v) => typeof v === 'string' ? (ids.has(v) ? x + v : v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, y]) => [ids.has(k) ? x + k : k, walk(y)])) : v; return walk(t); };
function input(pair, i) {
  const [v, kind] = pair.split(':'), side = i % 2, mseed = 1000 + i;
  const rules = { ...RULES.sensyuken, ko: false, pk: false, et: 0 };
  if (v === 'S') { // エンジンの感度: 同じ見本チームの片方だけ、外野の能力を +4
    const base = sampleInput(mseed, { abilHome: 7, abilAway: 7, rules });
    for (const p of [...base.teams[side].players.slice(1), ...base.teams[side].bench]) for (const k of BOOST[kind]) p.ab[AB[k]] = Math.min(20, p.ab[AB[k]] + 4);
    return [base, side];
  }
  const school = 11 + (Math.floor(i / 2) % 3), worn = kind === 'runW';
  const load = (name) => JSON.parse(readFileSync(`/tmp/e/t_${v}_${name}_${school}.json`, 'utf8'));
  const a = load(worn ? 'run' : kind)[worn ? 'worn' : 'fresh'], b = load('def0')[worn ? 'worn' : 'fresh'];
  const teams = side ? [rename(b, 'b'), rename(a, 'a')] : [rename(a, 'a'), rename(b, 'b')];
  return [{ seed: mseed, teams, changes: [], rules }, side];
}
for (let i = 0; i < N; i++) for (const pair of PAIRS) {
  if (done.has(pair + '|' + i)) continue;
  const [inp, side] = input(pair, i), m = enableStats(createMatch(inp));
  run(m, Infinity, { [EV.HALF]: true }); const half = m.t;
  const snap = () => { const S = getStats(m), f = frame(m); return { spr: [0, 1].map((k) => S.teams[k].stats.spr), sta: [0, 1].map((k) => f.sta.slice(k * 11 + 1, k * 11 + 11).reduce((x, y) => x + y, 0) / 10) }; };
  const mid = half + 20 * 1200; run(m, mid); const at60 = snap(); run(m, Infinity); const end = snap(), S = getStats(m);
  const goals = [[0, 0, 0], [0, 0, 0]];
  for (const e of m.log) if (e[1] === EV.GOAL) goals[e[2] === side ? 0 : 1][e[0] < half ? 0 : e[0] < mid ? 1 : 2]++;
  const o = 1 - side, st = (k) => S.teams[k].stats;
  appendFileSync(out, JSON.stringify({ p: pair, i, g: goals, sh: [st(side).shots, st(o).shots], poss: st(side).poss,
    sta60: [at60.sta[side], at60.sta[o]], staEnd: [end.sta[side], end.sta[o]], sprLate: [end.spr[side] - at60.spr[side], end.spr[o] - at60.spr[o]] }) + '\n');
}
console.log('EXIT done');

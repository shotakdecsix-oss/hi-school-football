// 【natImp】試合の重さ・利き足の効き（代表戦・戦術未設定。同じ種で前後を比べる）。base=従来（importance なし・利き足なし）／foot=利き足だけ／iNN=重さ 0.NN を全試合に（効き (NN−50)/50）。
//   node tools/natImp.js N [seed0]   ※ natTrait.js の ONE=1 は使えない。
// 元の説明: B23 日本代表カードの特性の効き（代表戦の自動の先発・同じ種で前後を比べる）。
//   node tools/natTrait.js N [seed0]   … 大会8つの名簿＋おまかせ(W杯)の名簿 × 条件3つ
//   条件: old=特性を足す前のカード（captain・curve・overlap・free_kick だけ）／new=今のカード／imp=new＋試合の重さ1（今の代表戦は重さを渡していない）
//   相手は ntStrength('a') の生成チーム。環境変数 TACTICS=1 で戦術設定ありの経路（利き足が入る）。
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
//   環境変数 ONE=1 で特性1つずつ: 全能力10どうし（tools/trait.js と同じ盤面）、チーム0 の外野手10人に付けて同じ種で「なし」と比べる。
const YEARS = [1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026, 'auto'], COND = ['base', 'foot', 'i60', 'i70', 'i80', 'i90', 'i100'];
const NO_BIG = []; 
const ONES = ['none', 'run_behind', 'long_shot', 'one_touch', 'cut_in', 'long_feed', 'free_kick', 'pk_master', 'clutch', 'late_hero', 'big_stage', 'inspire', 'playmaker', 'link_up', 'target_man', 'finisher', 'overlap', 'second_ball', 'curve'];
if (isMainThread) {
  // SPEC 例: "2010:base,foot,i75,i100;2006:base,foot"（省略時は全大会×全条件）。base が各年に必要。
  const N = +process.argv[2] || 100, s0 = +(process.argv[3] || 1), jobs = [];
  const spec = process.env.SPEC ? Object.fromEntries(process.env.SPEC.split(';').map((x) => { const [y, c] = x.split(':'); return [y, c.split(',')]; })) : Object.fromEntries(YEARS.map((y) => [y, COND]));
  for (const [y, cs] of Object.entries(spec)) for (let n = 0; n < N; n++) for (const c of cs) jobs.push({ y: /^\d+$/.test(y) ? +y : y, n, c, seed: s0 + n });
  const res = new Map(); let next = 0, alive = cpus().length;
  for (let w = 0; w < cpus().length; w++) {
    const wk = new Worker(new URL(import.meta.url));
    const give = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.terminate(); if (--alive === 0) done(); } };
    wk.on('message', (r) => { res.set(`${r.y}|${r.c}|${r.n}`, r.g); give(); }); wk.on('error', (e) => { console.error(e); process.exit(1); }); give();
  }
  function stat(v) { const m = v.reduce((a, b) => a + b, 0) / v.length; return [m, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length)]; }
  function done() {
    const M = { 得点: (g) => g[0], 失点: (g) => g[1], 勝ち点率: (g) => (g[0] > g[1] ? 100 : g[0] === g[1] ? 100 / 3 : 0) };
    const conds = [...new Set(Object.values(spec).flat())].filter((c) => c !== 'base');
    for (const c of conds) {
      const ys = Object.keys(spec).filter((y) => spec[y].includes(c)), key = (y) => (/^\d+$/.test(y) ? +y : y);
      for (const set of [...ys.map((y) => [y]), ys]) {
        const out = [`${c} ${set.length > 1 ? '合算' : set[0]} n=${set.length * N}`];
        for (const [name, f] of Object.entries(M)) {
          const g = (cc) => set.flatMap((y) => Array.from({ length: N }, (_, n) => f(res.get(`${key(y)}|${cc}|${n}`)))), o = g('base'), v = g(c), [d, se] = stat(v.map((x, i) => x - o[i]));
          out.push(`${name} ${stat(o)[0].toFixed(2)}→${stat(v)[0].toFixed(2)} (${d >= 0 ? '+' : ''}${d.toFixed(2)}±${se.toFixed(2)})`);
        }
        console.log(out.join('  '));
      }
    }
  }
} else {
  const R = (p) => import(new URL('../' + p, import.meta.url).href);
  const { WC_CARDS, ALL_CARDS, cardToPlayer } = await R('sim/national/cards.js');
  const { WC_PLAY_TRAITS } = await R('data/japanWcPlayTraits.js');
  const { createMatch, stepMatch } = await R('engine/match.js');
  const { EV } = await R('engine/consts.js');
  const { prepareCycleMatch, ntView } = await R('ui/nationalPlay.js');
  const { newNational, setSquad, squadPool } = await R('sim/national/save.js');
  const C = await R('sim/national/cycle.js');
  const { autoCall } = await R('sim/national/squad.js');
  const { baseTactics, saveTactics } = await R('sim/national/tactics.js');
  // 足す前の特性（このブランチの前のカード）
  const OLD = { 'wc2002-17': ['captain'], 'wc2006-10': ['curve'], 'wc2014-07': ['curve'], 'wc2010-03': ['overlap'], 'wc2010-05': ['overlap'], 'wc2010-06': ['overlap'], 'wc2010-07': ['curve'], 'wc2010-10': ['curve'], 'wc2010-17': ['captain'], 'wc2010-18': ['free_kick'] };
  const bases = new Map();
  function base(y) {
    if (bases.has(y)) return bases.get(y);
    let s = newNational(11, { mode: 'history', managerName: '測定' });
    let ids = y === 'auto' ? autoCall(s.pool, 'wc') : WC_CARDS[y].map((c) => c.id);
    // 23人に足りない大会（1998=22人）は、特性の無い別の大会の選手で埋める（先発には入りにくい控え）
    for (const c of ALL_CARDS) { if (ids.length >= 23) break; const k = c.name.replace(/\s+/g, ''); if (!c.traits.length && !c.records.apps && !ids.includes(c.id) && !ids.some((i) => ALL_CARDS.find((d) => d.id === i).name.replace(/\s+/g, '') === k)) ids.push(c.id); }
    s = C.beginCycle(setSquad(s, ids));
    if (process.env.TACTICS) { const by = new Map(squadPool(s).map((p) => [p.id, p])); const v = ntView(s, C.rosterIds(s).map((id) => by.get(id))); s = { ...s, tactics: saveTactics(v, baseTactics(v)) }; }
    const game = { ...C.nextGame(s), gap: 0, ko: false };
    bases.set(y, { s, game }); return bases.get(y);
  }
  const { sampleInput } = await R('engine/sample.js');
  const { RULES } = await R('data/rules.js');
  const play = (input) => {
    const m = createMatch(input); while (stepMatch(m));
    const g = [0, 0]; for (const e of m.log) if (e[1] === EV.GOAL) g[e[2]]++;
    return g;
  };
  parentPort.on('message', ({ y, n, c, seed }) => {
    if (y === 'one') {
      const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
      for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) p.ab = Array.from({ length: 32 }, () => 10);
      for (const t of inp.teams) [...t.players, ...t.bench].forEach((p, i) => { p.foot = i % 4 === 3 ? -1 : 1; });
      const T = inp.teams[0];
      if (c !== 'none') for (const p of [...T.players.slice(1), ...T.bench.slice(1)]) p.traits = [c];
      if (c === 'big_stage') inp.importance = 1;
      return parentPort.postMessage({ y, n, c, g: play(inp) });
    }
    const { s, game } = base(y);
    const prep = prepareCycleMatch({ ...s, seed: seed }, game, null, { withFoot: true });
    const input = structuredClone(prep.input); input.seed = seed; input.rules.injury = true;
    const strip = (inp, foot) => { delete inp.importance; if (!foot) for (const t of inp.teams) for (const p of [...t.players, ...t.bench]) { delete p.foot; delete p.weak; } };
    strip(input, c === 'foot');
    if (/^i\d+$/.test(c)) { strip(input, false); input.importance = +c.slice(1) / 100; }
    parentPort.postMessage({ y, n, c, g: play(input) });
  });
}

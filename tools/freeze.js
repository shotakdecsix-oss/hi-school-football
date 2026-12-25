// 試合が固まっていないかの検査（v26）。  node tools/freeze.js [試合数=40] [最初の種=1]   環境変数 WEATHER・WIND・TRAITS=id,id（B90。両チームの外野手全員に特性）・SHAPE（tools/shapeset.js。チーム0の配置）・ROLES（チーム0の配置の役割。'5=WG'・front・back）
//   ボールが動いていない・誰も持っていない・試合中（再開待ちでない）が続いた最長の秒数と、固まった（20秒超）試合を出す。
const R = process.env.R || new URL('../', import.meta.url).href;
const { MERGE, inShard, parts, emit } = await import('./measure/shard.js');
const { createMatch, stepMatch } = await import(R + 'engine/match.js');
const { sampleInput } = await import(R + 'engine/sample.js');
const { I, F_B, DT } = await import(R + 'engine/consts.js');
const n = +process.argv[2] || 40, seed0 = +process.argv[3] || 1;
const { applyShape, applyRoles } = await import(R + 'tools/shapeset.js');
const OPTS = [{ home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10 }, { home: '4-4-2', away: '4-3-3', abilHome: 11, abilAway: 9 }, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, homeTac: { line: 1, pressZone: 1, pressPower: 1, onLose: 1 } }];
let worst = 0, bad = 0, played = 0; const stuck = [];
for (let s = 0; s < (MERGE ? 0 : n); s++) {
  if (!inShard(s)) continue;
  played++;
  const m = createMatch(((i) => { if (process.env.WEATHER) i.weather = +process.env.WEATHER; if (process.env.WIND) i.wind = process.env.WIND.split(',').map(Number); if (process.env.TRAITS) for (const t of i.teams) for (const p of [...t.players.slice(1), ...t.bench.slice(1)]) p.traits = process.env.TRAITS.split(','); applyShape(i.teams[0], process.env.SHAPE); applyRoles(i.teams[0], process.env.ROLES); return i; })(sampleInput(seed0 + s, OPTS[s % 3]))); const { F, N } = m;
  let run = 0, mx = 0;
  while (stepMatch(m)) {
    const still = F[F_B + 3] * F[F_B + 3] + F[F_B + 4] * F[F_B + 4] < 0.01 && N[I.OWN] < 0 && N[I.SETP] === 0 && F[F_B + 2] < 0.4;
    run = still ? run + 1 : 0; if (run > mx) mx = run;
  }
  const sec = mx * DT; if (sec > worst) worst = sec; if (sec > 20) { bad++; stuck.push([seed0 + s, sec]); console.log('固まった 種', seed0 + s, sec.toFixed(0), '秒'); }
}
if (MERGE) for (const p of parts()) { played += p.played; worst = Math.max(worst, p.worst); bad += p.bad; for (const [seed, sec] of p.stuck) console.log('固まった 種', seed, sec.toFixed(0), '秒'); }
if (!MERGE && emit({ played, worst, bad, stuck })) process.exit(0);
console.log(`試合${played}: ボールが止まって誰も持たない最長 ${worst.toFixed(1)} 秒・20秒超の試合 ${bad}`);

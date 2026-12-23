// 育成（簡易試合）: 版 v のコードで、週の型ごとに2年＋150日育てて、試合に出す11人を書き出す
const [v] = process.argv.slice(2), R = '/tmp/e/' + v;
const { writeFileSync } = await import('node:fs');
const [{ newGame }, C, { KANAGAWA_REAL }, { advanceDay }, Rv, { startNextSeason }, { syncCoach }, { changeWeek }, P, { baseSetup, prepareFriendly }, { AB }] = await Promise.all(
  ['sim/state.js', 'sim/competitions.js', 'sim/seasonProfile.js', 'sim/advance.js', 'sim/seasonReview.js', 'sim/seasonTransition.js', 'sim/coach.js', 'sim/training.js', 'sim/players.js', 'sim/friendly.js', 'engine/abil.js'].map((f) => import(`${R}/${f}`)));
const week = (m) => m && [m, m, 'rest', m, m, m, 'rest'].map((menu) => ({ menu, intensity: 'normal' }));
const PLANS = { def0: null, run: week('running'), phys: week('physical'), dfn: week('defense') };
const G = { STM: ['STM'], 走力: ['SPD', 'ACC', 'AGI'], 当り: ['STR', 'JMP', 'BAL'], 技術: ['PAS', 'TRP', 'DRI', 'SHT'], 守備: ['TCK', 'MRK', 'POS'], 判断: ['DEC', 'VIS', 'OFF', 'ANT'] };
for (const [name, plan] of Object.entries(PLANS)) for (const seed of [11, 12, 13]) {
  let s = syncCoach(C.createSeason(newGame(seed, { pref: 'kanagawa', schoolKind: 'private', level: 'standard' }), KANAGAWA_REAL));
  if (plan) s = changeWeek(s, plan);
  let years = 0, days = 0, fat = 0, nf = 0, inj = new Set();
  while (years < 2 || days < 150) {
    for (const r of Rv.pendingReports(s)) s = Rv.acknowledgeReport(s, r.id);
    if (years < 2 && Rv.seasonEnded(s)) { s = startNextSeason(s); years++; continue; }
    const m = C.dueMatch(s);
    if (m) { m.res = C.simpleResult(s, m); C.resolveOtherMatches(s); C.processRetirement(s); continue; }
    s = advanceDay(s, { force: true }).state; if (years === 2) days++;
    if (days % 10 === 1) for (const p of P.ownPlayers(s).filter(P.isActivePlayer)) { fat += p.play.cond.fatigue; nf++; if (p.play.cond.injury) inj.add(p.id); }
  }
  const tired = structuredClone(s);
  for (const p of P.ownPlayers(s)) { Object.assign(p.play.cond, { fatigue: 0, form: 0, injury: null }); }
  const team = (st) => { const t = prepareFriendly(st, baseSetup(st)).input.teams[0]; return t; };
  const fresh = team(s), ids = fresh.players.map((p) => p.id);
  // 疲労をそのまま: 同じ11人に、練習で溜まった疲労ぶんの能力低下を掛ける
  const worn = { ...fresh, players: fresh.players.map((p) => ({ ...p, ab: p.ab.map((a, k) => k <= AB.CON ? a * P0(tired, p.id) : a) })) };
  function P0(st, id) { return 1 - st.persons[id].play.cond.fatigue / 300; }
  const stat = Object.fromEntries(Object.entries(G).map(([g, ks]) => [g, ids.slice(1).reduce((a, id) => a + ks.reduce((b, k) => b + s.persons[id].play.ab[AB[k]], 0) / ks.length, 0) / 100]));
  const all = ids.reduce((a, id) => a + s.persons[id].play.ab.slice(0, AB.GKR).reduce((x, y) => x + y, 0) / AB.GKR, 0) / 110;
  writeFileSync(`/tmp/e/t_${v}_${name}_${seed}.json`, JSON.stringify({ fresh, worn, stat, all, fatigue: fat / nf, injured: inj.size }));
  console.log(v, name, seed, 'all', all.toFixed(2), JSON.stringify(Object.fromEntries(Object.entries(stat).map(([k, x]) => [k, +x.toFixed(1)]))), 'fat', Math.round(fat / nf), 'inj', inj.size);
}

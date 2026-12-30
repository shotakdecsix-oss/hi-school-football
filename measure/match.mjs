// 得点・クロス・CK（96試合）と、2分あたりの蹴りの数（24本）
const R = process.cwd() + '/';
const { MatchSession } = await import(R + 'sim/matchSession.js');
const { MatchPlayback } = await import(R + 'sim/matchPlayback.js');
const { newGame } = await import(R + 'sim/state.js');
const { baseSetup, prepareFriendly } = await import(R + 'sim/friendly.js');
const kicks = [];
for (let seed = 20261229; seed < 20261229 + 24; seed++) {
  const st = newGame(seed), { input } = prepareFriendly(st, baseSetup(st)), pb = new MatchPlayback(new MatchSession(input));
  let n = 0; for (let t = 20; t <= 20 * 120; t += 20) n += pb.advance({ until: t, stops: {}, trail: 4 }).kicks.length;
  kicks.push(n);
}
console.log('kicks/2min first', kicks[0], 'mean', (kicks.reduce((a, b) => a + b, 0) / kicks.length).toFixed(1), 'min', Math.min(...kicks), 'all', kicks.join(','));

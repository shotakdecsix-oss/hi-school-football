const v = process.argv[2];
const { growthRun } = await import(`/tmp/e/${v}/tools/gdobserve.js`);
const W = (m) => m;
const out = [];
for (const c of ['idle', 'run']) out.push([c, [11, 12, 13].reduce((a, seed) => a + growthRun({ seed, school: 'mid', cond: c, days: 360 }).grow, 0) / 3]);
console.log(v, out.map((x) => x[0] + ' ' + x[1].toFixed(2)).join(' '), 'run/idle', (out[1][1] / out[0][1]).toFixed(2));

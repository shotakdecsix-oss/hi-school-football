// B23 調子の比較。node sim/test/measureNationalForm.js [--engine]。保存やゲーム状態は変更しない。
import { newNational, squadPool } from '../national/save.js';
import { autoCall } from '../national/squad.js';
import { seriesForm } from '../national/form.js';
import { callKey } from '../national/cycle.js';
import { squadStrength } from '../national/roster.js';
import { ntStrength } from '../national/call.js';
import { simpleScore } from '../national/score.js';
import { roleAbilityAverage } from '../players.js';
import { formFactor } from '../condition.js';
import { selectLineup } from '../success/lineup.js';
import { inputTeam } from '../success/matchInput.js';
import { NT_STYLE } from '../success/consts.js';
import { BENCH_NATIONAL } from '../friendly.js';
import { withShirtNumbers } from '../national/shirt.js';
import { prepareCycleMatch } from '../../ui/nationalPlay.js';
import { createMatch, run } from '../../engine/match.js';
import { I } from '../../engine/consts.js';

const base = newNational(1, { mode: 'history' }), pool = squadPool(base), byId = new Map(pool.map((p) => [p.id, p]));
const widths = [0, 1, 2, 3], overall = (p) => roleAbilityAverage(p.play.ab, p.play.mainPosition);
const tally = (s, [a, b]) => { s.n++; s.pts += a > b ? 3 : a === b ? 1 : 0; s.gf += a; s.ga += b; };
const stats = () => ({ n: 0, pts: 0, gf: 0, ga: 0 });
const report = (s) => ({ games: s.n, pointsPct: +(100 * s.pts / (3 * s.n)).toFixed(2), gdPerGame: +((s.gf - s.ga) / s.n).toFixed(3) });
const results = widths.map((width) => ({ width, changes: 0, coreKept: 0, changeGap: 0, swaps: 0, current: stats(), proposed: stats(), engine: stats() }));
const weighted = (ids, seed, key, width) => {
  const all = ids.map((id) => { const p = byId.get(id); return { p, v: overall(p) * formFactor(seriesForm(seed, key, id, width)) }; }).sort((a, b) => b.v - a.v);
  const gk = all.find(({ p }) => p.play.mainPosition === 'GK');
  const xi = [gk, ...all.filter(({ p }) => p.play.mainPosition !== 'GK').slice(0, 10)].filter(Boolean);
  return Math.round(xi.reduce((n, x) => n + x.v, 0) / xi.length * 10) / 10;
};
for (let seed = 1; seed <= 100; seed++) for (let step = 0; step < 3; step++) {
  const state = { ...base, seed, cycle: { no: 1, step }, phase: 'window' }, key = callKey(state);
  const original = autoCall(base.pool, 'friendly', { seed, key, width: 0 });
  const core = [...original].sort((a, b) => overall(byId.get(b)) - overall(byId.get(a))).slice(0, 11);
  for (const r of results) {
    const ids = autoCall(base.pool, 'friendly', { seed, key, width: r.width });
    const out = original.filter((id) => !ids.includes(id)), incoming = ids.filter((id) => !original.includes(id));
    r.changes += out.length; r.coreKept += core.filter((id) => ids.includes(id)).length;
    r.changeGap += out.reduce((n, id) => n + overall(byId.get(id)), 0) - incoming.reduce((n, id) => n + overall(byId.get(id)), 0);
    r.swaps += out.length;
    const current = squadStrength(ids.map((id) => byId.get(id))), proposed = weighted(ids, seed, key, r.width);
    for (const gap of [-15, 0, 15]) for (let g = 0; g < 3; g++) {
      const k = `national-form-study:${step}:${gap}:${g}`, opp = ntStrength('a') + gap;
      tally(r.current, simpleScore(seed, k, current, opp));
      tally(r.proposed, simpleScore(seed, k, proposed, opp));
    }
    if (process.argv.includes('--engine') && seed <= 8 && step < 2) {
      const matchState = { ...state, squad: ids, calls: { [key]: ids } };
      const prepared = prepareCycleMatch(matchState);
      const own = withShirtNumbers(ids.map((id) => { const p = byId.get(id); return { ...p, play: { ...p.play, cond: { ...p.play.cond, form: seriesForm(seed, key, id, r.width) } } }; }));
      prepared.input.teams[0] = inputTeam(selectLineup(own, NT_STYLE, { benchSize: BENCH_NATIONAL }), NT_STYLE);
      const match = createMatch(prepared.input);
      run(match);
      tally(r.engine, [match.N[I.SCORE], match.N[I.SCORE + 1]]);
    }
  }
}
for (const r of results) console.log(JSON.stringify({ width: r.width, series: 300, changesPerSeries: +(r.changes / 300).toFixed(2), coreKeptOf11: +(r.coreKept / 300).toFixed(2), removedMinusAddedAbility: r.swaps ? +(r.changeGap / r.swaps).toFixed(2) : 0, simpleCurrent: report(r.current), simpleProposed: report(r.proposed), ...(r.engine.n ? { engine: report(r.engine) } : {}) }));

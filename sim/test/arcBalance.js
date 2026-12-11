// B79-A2 の測定（重いので run.js には入れない）。traitDistribution.js と同じ固定参加モデル（全員が週の予定に参加・週1試合）。
// 実エンジンの試合・怪我・成長・卒業は無い。会話（B22）も無いので、始まる続きものは「先輩と後輩」だけ（壁を越えるは会話の記録が要る）。
// 始まる確率は1日1回の抽選なので、候補が増えても始まる本数は大きく変わらない（壁を越えるが加わっても総量はほぼ同じ見込み。未確認）。
// 使い方: node sim/test/arcBalance.js 種の数 [始めの種=1] [startChance]
//   調整は種 1〜99999、確認は 100000〜（調整に使わない）。
import { newGame } from '../state.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { baseSetup } from '../friendly.js';
import { calendar, dayFromDate } from '../clock.js';
import { recordTraitTraining, recordTraitMatch, reviewTraitMonth, NEW_TRAIT_MONTHLY_CHANCE } from '../traits.js';
import { ARC, ARC_TYPES, choiceFit, arcChoices } from '../arc.js';
import { recordClubArcs, respondToArc, openArcNotices } from '../arcClub.js';
import { personalityOf } from '../personality.js';

const seeds = Number(process.argv[2] || 10), first = Number(process.argv[3] || 1);
if (process.argv[4]) ARC.startChance = Number(process.argv[4]);
const week = ['basic', 'pass', 'rest', 'defense', 'tactics', 'scrimmage', 'rest'];

function pickChoice(policy, run, state) {
  const options = arcChoices(run.type, run.ep), table = ARC_TYPES[run.type].choices[run.ep - 1];
  if (policy === 'bold') return options.find(c => table[c] === 'bold');
  if (policy === 'careful') return options.find(c => table[c] === 'careful');
  const type = personalityOf(state.persons[run.a]).type; // best: 相性が最もよいもの
  return options.slice().sort((x, y) => choiceFit(type, y) - choiceFit(type, x))[0];
}

function runSeed(seed, policy) {
  const on = policy !== 'off';
  ARC.enabled = on;
  let s = newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level: 'standard' });
  const players = ownPlayers(s), selection = baseSetup(s).selection, ids = players.map(p => p.id);
  const bench = selection.slice(11).filter(id => primaryPosition(s.persons[id]) !== 'GK').slice(0, 5);
  const yearly = [0, 0, 0], who = [new Set(), new Set(), new Set()], byTrait = {};
  let monthStart = 0, arcs = 0, arcOk = 0, arcTraits = 0, arcJudged = 0;
  const gain = (year, id, trait) => { yearly[year]++; who[year].add(id); byTrait[trait] = (byTrait[trait] || 0) + 1; };
  for (let day = 0; day < dayFromDate(2029, 4, 1); day++) {
    const c = calendar(day), next = calendar(day + 1), year = Math.min(2, c.season - 2026);
    if (c.weekday === 0) {
      for (let i = 0; i < 11; i++) recordTraitMatch(s.persons[selection[i]], `m${day}`, (i >= 6 ? 60 : 90) * 1200, day);
      for (const id of bench) recordTraitMatch(s.persons[id], `m${day}`, 30 * 1200, day);
    } else {
      const menu = week[(c.weekday + 6) % 7]; for (const id of ids) recordTraitTraining(s.persons[id], [{ menu }, { menu }], day);
    }
    s.clock.day = day + 1;
    if (on) {
      recordClubArcs(s);
      if (policy !== 'ignore') for (const n of openArcNotices(s)) {
        const run = s.club.arcs.run.find(r => r.type === n.params.type && r.a === n.params.a && r.b === n.params.b);
        if (run.ep === 1) arcs++;
        const r = respondToArc(s, n.id, pickChoice(policy, run, s));
        s = r.state;
        if (r.result.ok !== undefined) { arcJudged++; arcOk += r.result.ok ? 1 : 0; if (r.result.trait) { arcTraits++; gain(year, n.params.a, r.result.trait); } }
      }
      else arcs += openArcNotices(s).filter(n => n.params.ep === 1 && n.day === s.clock.day).length;
    }
    if (c.month !== next.month) {
      const gains = reviewTraitMonth(s, monthStart, day + 1, NEW_TRAIT_MONTHLY_CHANCE, on ? ARC.monthlyChance : undefined);
      for (const e of gains) gain(year, e.id, e.trait);
      monthStart = day + 1;
    }
  }
  return { yearly, who: who.map(w => w.size), players: ids.length, byTrait, arcs, arcOk, arcTraits, arcJudged, arcLive: s.club?.arcs?.run?.length ?? 0 };
}

const rows = {};
for (const policy of ['off', 'bold', 'careful', 'best', 'ignore']) {
  const sum = { acq: 0, who: 0, players: 0, arcs: 0, arcOk: 0, arcTraits: 0, arcJudged: 0, arcLive: 0, byTrait: {} };
  for (let seed = first; seed < first + seeds; seed++) {
    const r = runSeed(seed, policy);
    sum.acq += r.yearly.reduce((a, b) => a + b, 0); sum.who += r.who.reduce((a, b) => a + b, 0); sum.players += r.players * 3;
    sum.arcs += r.arcs; sum.arcOk += r.arcOk; sum.arcTraits += r.arcTraits; sum.arcJudged += r.arcJudged; sum.arcLive += r.arcLive;
    for (const [k, v] of Object.entries(r.byTrait)) sum.byTrait[k] = (sum.byTrait[k] || 0) + v;
  }
  rows[policy] = sum;
}
ARC.enabled = true; // 既定（A6 で on）に戻す
const base = rows.off;
const pct = (x, y) => +((x / y - 1) * 100).toFixed(1);
for (const [policy, r] of Object.entries(rows)) {
  const maxRatio = Math.max(...Object.entries(r.byTrait).map(([k, v]) => v / Math.max(1, base.byTrait[k] || 0)));
  console.log(JSON.stringify({ policy, seeds: `${first}-${first + seeds - 1}`, startChance: ARC.startChance,
    perYear: +(r.acq / seeds / 3).toFixed(2), playersPct: +(r.who / r.players * 100).toFixed(1),
    vsOff: { acq: pct(r.acq, base.acq), who: pct(r.who, base.who) }, arcsStarted: r.arcs, arcOk: r.arcOk, arcTraits: r.arcTraits,
    // 中断 = 始まった − 3話目の判定まで行った − 測定の終わりで続いている（応じる方針のときだけ意味がある）
    arcJudged: r.arcJudged, arcCut: r.arcs - r.arcJudged - r.arcLive, cutPct: r.arcs ? +((r.arcs - r.arcJudged - r.arcLive) / r.arcs * 100).toFixed(1) : 0,
    maxTraitRatio: +maxRatio.toFixed(2) }));
}

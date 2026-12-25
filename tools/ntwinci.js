// 測定用（measure/** のブランチだけ。PR には入れない）。サクセス代表戦と、代表モード（日本=2026カード）の勝敗。
//   node tools/ntwinci.js サクセスの種の数 カードの試合数
import { createMatch, run } from '../engine/match.js';
import { I } from '../engine/consts.js';
import { newSuccess, setTraining } from '../sim/success/state.js';
import { debugForceWindow, debugForceCup, debugToOffseason, debugCupIds } from '../sim/success/debugNt.js';
import { prepareNtMatch } from '../sim/success/ntMatch.js';
import { prepareNtCupMatch } from '../sim/success/ntCup.js';
import { joinClub } from '../sim/test/successJoin.js';
import { newNational, setSquad } from '../sim/national/save.js';
import { WC_CARDS } from '../sim/national/cards.js';
import * as C from '../sim/national/cycle.js';
import { prepareCycleMatch } from '../ui/nationalPlay.js';
import { NATIONS } from '../data/nations.js';
import { roleAbilityAverage } from '../sim/players.js';
import { MERGE, inShard, parts, emit } from './measure/shard.js';

const NS = +process.argv[2], NC = +process.argv[3];
const jobs = [];
for (let seed = 1; seed <= NS; seed++) for (const team of ['u20', 'u23', 'a']) for (const g of [0, 1]) jobs.push({ k: 'sfr', team, seed, g });
for (let seed = 1; seed <= NS; seed++) jobs.push({ k: 'scup', team: 'cup', seed });
for (const opp of ['esp', 'kor', 'nzl']) for (let seed = 1; seed <= NC; seed++) jobs.push({ k: 'card', team: opp, seed });
const xiAvg = (team) => { const v = team.players.slice(0, 11).map((p) => p.ab ?? p.play?.ab).filter(Boolean); return v.length ? v.reduce((s, a) => s + a.reduce((x, y) => x + y, 0) / a.length, 0) / v.length : 0; };
const joined = new Map();
const base = (seed) => { if (!joined.has(seed)) { const i = newSuccess(seed); joined.set(seed, joinClub(i, i.offers[0].id)); } return joined.get(seed); };
function prepare(j) {
  if (j.k === 'sfr') { const w = debugForceWindow(base(j.seed), j.team); return prepareNtMatch(setTraining(w.state, w.plan), j.g); }
  if (j.k === 'scup') { const o = debugToOffseason(base(j.seed)), ids = debugCupIds(o); return prepareNtCupMatch(debugForceCup(o, ids[j.seed % ids.length])); }
  const n = newNational(j.seed, { mode: 'history', managerName: '測定' });
  const s = C.beginCycle(setSquad(n, WC_CARDS[2026].map((c) => c.id).slice(0, 26)));
  const nat = NATIONS.find((x) => x.id === j.team), jpn = NATIONS.find((x) => x.id === 'jpn');
  return prepareCycleMatch(s, { ...C.nextGame(s), opp: j.team, name: nat.name, gap: Math.round((nat.a - jpn.a) * 0.25) });
}
let rows = [];
if (MERGE) rows = parts().flat();
else for (let q = 0; q < jobs.length; q++) {
  if (!inShard(q)) continue;
  const j = jobs[q];
  try {
    const p = prepare(j), m = createMatch(p.input); run(m);
    rows.push({ k: j.k, team: j.team, gf: m.N[I.SCORE], ga: m.N[I.SCORE + 1], opp: p.opponent });
  } catch (e) { rows.push({ k: j.k, team: j.team, err: String(e.message).slice(0, 80) }); }
}
if (!MERGE && emit(rows)) process.exit(0);
const line = (name, r) => {
  const ok = r.filter((x) => !x.err), n = ok.length, w = ok.filter((x) => x.gf > x.ga).length, d = ok.filter((x) => x.gf === x.ga).length;
  if (!n) return console.log(name, 'なし', r[0]?.err);
  console.log(`${name}: ${n}試合 ${w}勝${d}分${n - w - d}敗 勝率${(100 * w / n).toFixed(0)}% 勝ち点率(勝+分/2)${(100 * (w + d / 2) / n).toFixed(0)}% 得失点 ${(ok.reduce((s, x) => s + x.gf, 0) / n).toFixed(2)}-${(ok.reduce((s, x) => s + x.ga, 0) / n).toFixed(2)}${r.length > n ? ` 失敗${r.length - n}件 ${r.find((x) => x.err).err}` : ''}`);
};
line('サクセス親善 全体', rows.filter((x) => x.k === 'sfr'));
for (const t of ['u20', 'u23', 'a']) line('サクセス親善 ' + t, rows.filter((x) => x.k === 'sfr' && x.team === t));
line('サクセス大会', rows.filter((x) => x.k === 'scup'));
for (const t of ['esp', 'kor', 'nzl']) line('日本2026カード 対 ' + t, rows.filter((x) => x.k === 'card' && x.team === t));

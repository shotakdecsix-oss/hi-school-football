// 保存の大きさ・1日の処理・保存の準備にかかる時間を、N年分で測る（観察のみ。run.js には入れない）。
// 使い方: node sim/test/measure.js [--years 3] [--seed 7] [--real] [--talk-stats] [--out 結果.json]
//   --real: 自校の公式戦・練習試合を本物のエンジンで回す（遅い。1試合 約4秒）。無いときは簡易モデル（simpleResult）。
// 値はこの環境（Node）のもので、スマホの値ではない。前後の比較は同じ引数・同じ環境で行う。
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { newGame } from '../state.js';
import { createSeason, dueMatch, resolveOtherMatches, processRetirement, simpleResult, prepareOfficial, completeOfficial, eligibleFor } from '../competitions.js';
import { KANAGAWA_REAL } from '../seasonProfile.js';
import { advanceDay } from '../advance.js';
import { seasonEnded, acknowledgeReport, pendingReports } from '../seasonReview.js';
import { startNextSeason } from '../seasonTransition.js';
import { syncCoach } from '../coach.js';
import { pack } from '../save.js';
import { splitState, cloneState } from '../cold.js';
import { baseSetup, prepareFriendly, completeFriendly } from '../friendly.js';
import { MatchSession } from '../matchSession.js';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const years = Number(arg('years', 3)), seed = Number(arg('seed', 7)), real = process.argv.includes('--real'), out = arg('out', null);
const talkStats = process.argv.includes('--talk-stats');
const median = a => a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0;
const p95 = a => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))] : 0;
const ms = f => { const t = performance.now(); const v = f(); return [performance.now() - t, v]; };
const round = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

function playOwn(state, fixture) {
  if (!real) { fixture.res = simpleResult(state, fixture); return state; }
  try {
    const friendly = state.comps[fixture.comp]?.code === 'friendly';
    const setup = baseSetup(state, friendly ? undefined : eligibleFor(state, fixture));
    const session = friendly ? prepareFriendly(state, setup) : prepareOfficial(state, setup, fixture.id);
    const match = new MatchSession(session.input); match.advance(Infinity);
    return friendly ? completeFriendly(state, session, match.result()) : completeOfficial(state, session, match.result());
  } catch (e) { fixture.res = simpleResult(state, fixture); return state; }
}
function sections(state) {
  const p = pack(state), size = v => JSON.stringify(v).length, w = p.world;
  return { inbox: size(w.inbox), matches: size(w.matches), comps: size(w.comps), persons: size(w.persons),
    schools: size(w.schools), archive: size(p.archive), archiveRecords: size(p.archive.records), archiveSeasons: size(p.archive.seasons),
    archiveReplays: size(p.archive.replays), club: size(w.club), recruit: size(w.recruit), jhs: size(w.jhs) };
}
function snapshot(label, state, days, extra = {}) {
  const [packMs, data] = ms(() => pack(state));
  const [jsonMs, json] = ms(() => JSON.stringify(data));
  const [cloneMs] = ms(() => structuredClone(data));
  const [gzMs, gz] = ms(() => gzipSync(json));
  // 保存先（熱い側＝毎日書く・冷たい側＝年度更新でだけ書く）と、毎日の複製
  const [splitMs, parts] = ms(() => splitState(state, true));
  const hot = JSON.stringify({ meta: parts.meta, world: parts.world }), cold = JSON.stringify(parts.archive);
  const [cloneStateMs] = ms(() => cloneState(state));
  extra = { ...extra, hotKB: round(hot.length / 1024, 0), coldKB: round(cold.length / 1024, 0), coldGzKB: round(gzipSync(cold).length / 1024, 0),
    splitMs: round(splitMs), cloneStateMs: round(cloneStateMs) };
  return { label, ...extra, jsonKB: round(json.length / 1024, 0), gzipKB: round(gz.length / 1024, 0),
    packMs: round(packMs), stringifyMs: round(jsonMs), cloneMs: round(cloneMs), gzipMs: round(gzMs), sections: sections(state) };
}

function conversationStats(inbox, from, to) {
  const monday = day => day - (day + 2) % 7;
  const weekly = new Map(), players = new Map(), topics = {};
  for (let day = monday(from); day <= to; day += 7) weekly.set(day, 0);
  let count = 0, minGap = Infinity;
  for (const notice of inbox) {
    if (notice.kind !== 'talk' || notice.day < from || notice.day > to) continue;
    const { day } = notice, { player, topic } = notice.params, prev = players.get(player);
    count++;
    topics[topic] = (topics[topic] ?? 0) + 1;
    weekly.set(monday(day), weekly.get(monday(day)) + 1);
    players.set(player, { count: (prev?.count ?? 0) + 1, last: day });
    if (prev) minGap = Math.min(minGap, day - prev.last);
  }
  const weeksByCount = {};
  for (const n of weekly.values()) weeksByCount[n] = (weeksByCount[n] ?? 0) + 1;
  const top = [...players.values()].map(v => v.count).sort((a, b) => b - a).slice(0, 5);
  return { count, weeks: weekly.size, perWeek: round(count / weekly.size, 2), weeksByCount, topics, uniquePlayers: players.size, top,
    minGap: Number.isFinite(minGap) ? minGap : null };
}

let s = syncCoach(createSeason(newGame(seed, { pref: 'kanagawa', schoolKind: 'public', level: 'weak' }), KANAGAWA_REAL));
const rows = [snapshot('開始時', s, 0)];
for (let y = 1; y <= years; y++) {
  const times = [], dayStart = s.clock.day; let own = 0, stops = 0;
  while (!seasonEnded(s)) {
    for (const r of pendingReports(s)) { s = acknowledgeReport(s, r.id); stops++; }
    const m = dueMatch(s);
    if (m) { s = playOwn(s, m); resolveOtherMatches(s); processRetirement(s); own++; continue; }
    const [t, r] = ms(() => advanceDay(s));
    if (!r.advanced) throw new Error(r.reason);
    times.push(t); s = r.state;
  }
  for (const r of pendingReports(s)) s = acknowledgeReport(s, r.id);
  const row = snapshot(`${y}年目の終わり`, s, s.clock.day, { days: s.clock.day - dayStart, ownMatches: own, reportsAcknowledged: stops,
    advanceMedianMs: round(median(times)), advanceP95Ms: round(p95(times)), advanceMaxMs: round(Math.max(...times)) });
  if (talkStats) row.talk = conversationStats(s.inbox, dayStart, s.clock.day);
  if (talkStats && y === years) row.talkTotal = conversationStats(s.inbox, 0, s.clock.day);
  const [tn, next] = ms(() => startNextSeason(s)); row.nextSeasonMs = round(tn); s = next;
  rows.push(row); console.log(JSON.stringify({ ...row, sections: undefined }));
}
console.log('--- 内訳（JSON 文字数, KB）');
for (const r of rows) console.log(r.label.padEnd(10), Object.entries(r.sections).map(([k, v]) => `${k}=${round(v / 1024, 0)}`).join(' '));
if (out) await writeFile(out, JSON.stringify({ args: { years, seed, real }, node: process.version, rows }, null, 1));

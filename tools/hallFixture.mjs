// hallShots.py 用: 引退したサクセスのセーブ（tools/_retired.json。コミットしない）を作る。  node tools/hallFixture.mjs
import { newSuccess, advanceWeek, prepareMatch, advanceYear, openingDay } from '../sim/success/state.js';
import { joinClub } from '../sim/test/successJoin.js';
import { serialize } from '../sim/success/save.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import { writeFileSync } from 'node:fs';
const week = (s) => { const p = prepareMatch(s); return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [p.round % 3, 1], hero: { status: 'start', min: 90, stats: null, cues: [] }, replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state; };
let s = newSuccess(21); s = joinClub(s, s.offers[0].id); while (s.phase === 'season') s = week(s);
const t = structuredClone(s); t.hero.born = openingDay(t.season + 1) - Math.floor(38.5 * 365.25) - 100;
const r = advanceYear(t); console.log(r.phase);
writeFileSync(new URL('_retired.json', import.meta.url), serialize(r));

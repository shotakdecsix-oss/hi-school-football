// 天候の受け渡し（状態を直接作る。特定のシードの出目には頼らない）
import assert from 'node:assert/strict';
import { matchWeather, describeWeather, viewWind, skyForMatch, WEATHER_BY_MONTH, WIND_SPEEDS } from '../weather.js';
import { successMonth, successWeather } from '../success/weather.js';
import { seasonStartDay } from '../success/days.js';
import { newGame } from '../state.js';
import { addOwnSquad } from '../players.js';
import { NAME_MATERIALS } from '../materials.js';
import { baseSetup, prepareFriendly, matchRecord, replayInput, validMatchInput, highSchoolWeather } from '../friendly.js';
import { prepareWorldMatch } from '../worldMatch.js';
import { WORLD_MATCHES } from '../../data/worldmatches.js';
import { newSuccess, setTraining, prepareMatch, advanceWeek } from '../success/state.js';
import { prepareSubMatch } from '../success/match.js';
import { joinClub } from './successJoin.js';
import { pack, serialize, deserialize, unpack } from '../success/save.js';
import { createMatch, run, digestMatch } from '../../engine/match.js';

const ok = (name) => console.log(`OK ${name}`);
assert.ok(WEATHER_BY_MONTH.every((r) => r.length === 5 && r.slice(1).reduce((a, b) => a + b, 0) === 100));
const arg = { seed: 5, month: 6, day: 70, venue: 'turf' };
assert.deepEqual(matchWeather(arg), matchWeather({ ...arg }));
const tally = (month) => { let rain = 0, strong = 0; for (let day = 0; day < 4000; day++) { const w = matchWeather({ seed: 1, month, day, venue: 'v' }); rain += w.weather; const s = describeWeather(w).level; assert.ok(Math.abs(Math.hypot(...w.wind) - WIND_SPEEDS[s]) < 0.02); strong += s === 3; } return { rain: rain / 4000, strong: strong / 4000 }; };
const jan = tally(1), jun = tally(6);
assert.ok(jun.rain > jan.rain * 2 && jan.strong > jun.strong * 2);
ok('天候: 同じ入力で同じ結果・季節で頻度が違う');

assert.equal(successMonth(1, seasonStartDay(1)), 2);
assert.equal(successMonth(3, seasonStartDay(3)), 2);
assert.deepEqual(successWeather({ seed: 9, season: 2 }, 400, 'a'), successWeather({ seed: 9, season: 2 }, 400, 'a'));
assert.deepEqual(viewWind([0, 5]), [5, 90]);
assert.equal(describeWeather({ weather: 0, wind: [-5, 0] }).first, '向かい風');
assert.equal(describeWeather({ weather: 0, wind: [0, 2] }).first, '横風');
const base = { time: 'day', weather: 'rain', season: '夏', minute: 600 };
assert.equal(skyForMatch(base, undefined), base);
assert.equal(skyForMatch(base, 0).weather, 'cloudy');
assert.equal(skyForMatch(null, 1, '夏').weather, 'rain');
ok('天候: 月の対応・向きの変換・空の上書き');

const state = addOwnSquad(newGame(11), NAME_MATERIALS);
const session = prepareFriendly(state, baseSetup(state));
assert.deepEqual({ weather: session.input.weather, wind: session.input.wind }, highSchoolWeather(state, state.clock.day, session.venue));
for (const card of WORLD_MATCHES) assert.equal(prepareWorldMatch(card).input.weather, undefined);
// 雨と強風を直接指定して、記録→再生の入力が同じ試合になること
const input = { ...structuredClone(session.input), weather: 1, wind: [9, 0] };
const record = (i) => ({ own: matchRecord({ input: i, engine: 0, check: '', events: [], shots: [0, 0] }) });
const play = (i) => { const m = createMatch(structuredClone(i)); run(m, 1200); return digestMatch(m); };
const back = replayInput(record(input));
assert.equal(back.weather, 1); assert.deepEqual(back.wind, [9, 0]); assert.ok(validMatchInput(back));
assert.equal(play(back), play(input));
const old = structuredClone(input); delete old.weather; delete old.wind;
const oldBack = replayInput(record(old));
assert.ok(!('weather' in oldBack) && !('wind' in oldBack) && validMatchInput(oldBack));
assert.ok(!validMatchInput({ ...back, wind: [99, 0] }) && !validMatchInput({ ...back, weather: 2 }));
ok('天候: 高校の記録に残る・旧記録はそのまま・他の試合には渡らない');

const s0 = newSuccess(3), joined = setTraining(joinClub(s0, s0.offers[0].id), { scene: 'cut_in', intensity: 'light' });
const p = prepareMatch(joined);
assert.ok([0, 1].includes(p.input.weather) && p.input.wind.length === 2);
assert.deepEqual(prepareMatch(joined).input, p.input);
const sub = prepareSubMatch(joined, p, { hero: { min: 0 } });
if (sub) assert.equal(sub.input.weather, undefined);
const next = advanceWeek(joined).state;
const loaded = unpack(deserialize(serialize(pack(next))));
assert.deepEqual(loaded, next);
ok('天候: サクセスの公式戦に渡る・サブ組には渡らない・保存して読める');

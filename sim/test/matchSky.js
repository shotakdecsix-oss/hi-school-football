import assert from 'node:assert/strict';
import { dayFromDate, calendar } from '../clock.js';
import { matchSky } from '../matchSky.js';

assert.equal(matchSky(undefined), null);
assert.equal(matchSky(-1), null);
assert.equal(matchSky(3652501), null);
assert.deepEqual(matchSky(0), matchSky(0, 'turf', ''));
const seasons = new Set(), times = new Set(), weather = new Set();
for (let day = 0; day < 365; day++) {
  const sky = matchSky(day, 'pro', '試合A');
  assert.deepEqual(sky, matchSky(day, 'pro', '試合A'));
  assert.equal(sky.weather, matchSky(day, 'pro', '試合B').weather);
  assert.notEqual(matchSky(day, 'yard', '試合A').time, 'night');
  if (sky.weather === 'snow') assert.ok([12, 1, 2].includes(calendar(day).month));
  seasons.add(sky.season);
  times.add(sky.time);
  weather.add(sky.weather);
}
assert.deepEqual(seasons, new Set(['春', '夏', '秋', '冬']));
assert.deepEqual(times, new Set(['day', 'dusk', 'night']));
assert.deepEqual(weather, new Set(['clear', 'cloudy', 'rain', 'snow']));
assert.equal(matchSky(dayFromDate(2026, 12, 1), 'pro', '試合A').season, '冬');
console.log('OK 試合日から決まる表示用の季節・開始時刻・天候');

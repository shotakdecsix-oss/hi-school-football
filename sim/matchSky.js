// 日程に時刻は保存しない。試合日・会場・試合IDから、3Dの表示専用に決める。
import { hash4, hashStr } from '../engine/core/rng.js';
import { calendar } from './clock.js';

const SEASONS = ['冬', '春', '夏', '秋'];
// 日没を季節ごとの表示用の目安にする。単位は日付の0時からの分。
const SUNSET = [16 * 60 + 45, 18 * 60, 18 * 60 + 50, 17 * 60 + 20];

export function matchSky(day, venue = 'turf', id = '') {
  if (!Number.isSafeInteger(day) || day < 0 || day > 3652500) return null;
  const { month } = calendar(day), season = Math.floor((month % 12) / 3);
  const venueSeed = hashStr(venue), sunset = SUNSET[season];
  const starts = [10 * 60, 13 * 60, 15 * 60, sunset - 30];
  if (venue === 'pro') starts.push(sunset + 60); // 照明塔のある会場
  const minute = starts[hash4(day, venueSeed, hashStr(String(id)), 0x534b5901) % starts.length];
  const time = minute >= sunset ? 'night' : minute >= sunset - 45 ? 'dusk' : 'day';
  // 同じ日・会場はどの試合でも同じ天候。冬には雪、初夏・初秋には雨が増える。
  const roll = hash4(day, venueSeed, 0, 0x534b5902) % 100;
  const snow = season === 0 ? 6 : 0, rain = month === 6 || month === 9 ? 28 : 17;
  const weather = roll < snow ? 'snow' : roll < snow + rain ? 'rain' : roll < snow + rain + 25 ? 'cloudy' : 'clear';
  return { time, weather, season: SEASONS[season], minute };
}

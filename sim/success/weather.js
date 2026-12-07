// サクセスの試合の天候（保存した状態から毎回同じ）。暦の月は持たないので、季の始め（キャンプ）を2月とみなす
// （開幕が2月下旬、38節で11月ごろまで）。
import { matchWeather } from '../weather.js';
import { DAYS_PER_YEAR } from './consts.js';
import { seasonStartDay } from './days.js';

export const SEASON_START_MONTH = 2;
export function successMonth(season, day) {
  const d = ((day - seasonStartDay(season)) % DAYS_PER_YEAR + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  return (SEASON_START_MONTH - 1 + Math.floor(d * 12 / DAYS_PER_YEAR)) % 12 + 1;
}
export const successWeather = (state, day, venue) => matchWeather({ seed: state.seed, month: successMonth(state.season, day), day, venue });
// 3D の季節の色（render/sky.js の名前）
export const successSeason = (season, day) => ['冬', '春', '夏', '秋'][Math.floor((successMonth(season, day) % 12) / 3)];

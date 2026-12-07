// 自校・自クラブの試合の天候と風（高校・サクセス共通の純粋な関数）。入力の意味と向きは docs/design/weather-input.md。
// 同じ (seed, month, day, venue) なら同じ結果。高校は試合記録の入力に残す（後で表を直しても過去の記録の再生は変わらない）。
// 他校どうしの簡易の結果には使わない。
import { hash4, hashStr } from '../engine/core/rng.js';

// 頻度の表（調整はここだけ）。月ごとの [雨%, 無風%, 弱%, 中%, 強%]。風の4つは合計100。
// 実測の気候の写しではなく、遊びの目安: 梅雨(6〜7月)・秋雨/台風(9〜10月)は雨が多く冬は少ない。冬〜早春は季節風、8〜10月は台風で強風が少し増える。
export const WEATHER_BY_MONTH = [
  [8, 38, 30, 25, 7], [9, 38, 30, 25, 7], [16, 42, 30, 22, 6], [16, 50, 32, 15, 3], // 1〜4月
  [16, 52, 32, 14, 2], [32, 52, 32, 14, 2], [25, 52, 32, 14, 2], [14, 50, 30, 15, 5], // 5〜8月
  [30, 47, 30, 17, 6], [21, 49, 30, 16, 5], [11, 50, 32, 15, 3], [8, 40, 30, 23, 7], // 9〜12月
];
export const WIND_SPEEDS = [0, 2, 5, 9]; // 無風・弱・中・強（m/s）
export const WIND_NAMES = ['無風', '弱い風', 'やや強い風', '強い風'];

const SALT = 0x57454101;
export function matchWeather({ seed, month, day, venue = '' }) {
  const row = WEATHER_BY_MONTH[month - 1];
  if (!row) throw new Error('月が不正です');
  const roll = (n, mod) => hash4(seed >>> 0, day, hashStr(String(venue)), SALT + n) % mod;
  const weather = roll(0, 100) < row[0] ? 1 : 0;
  let r = roll(1, 100), level = 0;
  while (level < 3 && r >= row[level + 1]) r -= row[++level];
  const angle = roll(2, 16) * Math.PI / 8, speed = WIND_SPEEDS[level];
  const part = (v) => Math.round(v * speed * 100) / 100 + 0; // +0: -0 は保存すると 0 になるので、そろえる
  return { weather, wind: [part(Math.cos(angle)), part(Math.sin(angle))] };
}
// 予報・表示用。first: 前半の自校（チーム0。+x へ攻める）から見た向き
export function describeWeather({ weather = 0, wind = [0, 0] } = {}) {
  const [x, y] = wind, speed = Math.sqrt(x * x + y * y);
  const level = WIND_SPEEDS.reduce((best, v, i) => (Math.abs(v - speed) < Math.abs(WIND_SPEEDS[best] - speed) ? i : best), 0);
  const first = !level ? '' : Math.abs(y) > Math.abs(x) * 2 ? '横風' : (x > 0 ? '追い風' : '向かい風') + (Math.abs(y) > Math.abs(x) / 2 ? '（斜め）' : '');
  return { rain: weather === 1, sky: weather === 1 ? '雨' : '雨なし', level, wind: WIND_NAMES[level], speed: Math.round(speed), first };
}
// 3D の view.setWind(speed, dirDeg) への変換（吹いていく向き。0 度 = +x、90 度 = +y）
export function viewWind(wind) {
  const [x, y] = wind ?? [0, 0];
  return [Math.sqrt(x * x + y * y), Math.atan2(y, x) * 180 / Math.PI];
}
// 3D の空を試合の入力に合わせる。入力に weather が無い試合（旧記録・他の試合）は base のまま
export function skyForMatch(base, weather, season) {
  if (weather === undefined) return base;
  const sky = base ?? { time: 'day', weather: 'clear', ...(season ? { season } : {}) };
  return { ...sky, weather: weather === 1 ? 'rain' : sky.weather === 'rain' ? 'cloudy' : sky.weather };
}

// 試合前の天気予報（試合の入力に渡す値と同じ）
import { html } from './vendor/preact-htm.js';
import { LineIcon } from './lineIcon.js';
import { describeWeather } from '../sim/weather.js';

export function WeatherForecast({ weather }) {
  if (weather?.weather === undefined) return null;
  const d = describeWeather(weather);
  return html`<p class="weather-forecast"><strong>天気予報</strong> <${LineIcon} name=${d.rain ? 'rain' : 'sun'}/> ${d.sky}
    ${' '}<${LineIcon} name="wind"/> ${d.wind}${d.level ? `（${d.speed}m/s・前半は${d.first}）` : ''}</p>`;
}

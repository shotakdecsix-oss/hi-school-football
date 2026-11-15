import {html} from './vendor/preact-htm.js';
// 保存済みface.seedだけから描く。小さな表示でも目・髪・輪郭を見分けられるSVG。
export function Portrait({player,size=52}) {
  const seed=player.face.seed>>>0,skin=['#e8b58c','#c88e66','#e9c7a4','#b77c54'][seed%4],hair=['#17201d','#34271f','#49362a'][seed%3];
  const jaw=seed%3,eye=seed%5-2,brow=seed%7-3,style=(seed>>>4)%4;
  return html`<svg class="face" viewBox="4 0 40 43" width=${size} height=${size} role="img" aria-label=${`${player.name.join(' ')}の顔`}><path d="M5 52q0-17 19-17t19 17" fill="#3e7960"/><path d=${`M8 18Q6 3 24 3Q43 3 40 20L${38-jaw} 34Q24 48 ${10+jaw} 34Z`} fill=${skin} stroke="#26352d" stroke-width="1.5"/><path d=${['M7 21 6 12 13 4 22 6 29 1 40 8 42 23 34 14 26 18 20 12 13 20Z','M7 23Q3 2 24 2Q44 2 41 24L33 12 25 20 19 12Z','M8 16Q8 3 24 3Q40 3 40 16L34 12 24 11 14 13Z','M7 23 6 10 18 3 33 3 42 13 40 23 30 8 23 17 15 11Z'][style]} fill=${hair}/><path d=${`M13 ${22+brow/3}l8 -1 M28 21l8 ${brow/3}`} stroke=${hair} stroke-width="2"/><path d=${`M14 26q3 ${eye} 6 0 M28 26q3 ${-eye} 6 0`} stroke="#27322d" stroke-width="1.5" fill="none"/><circle cx="17" cy="26" r="1.4"/><circle cx="31" cy="26" r="1.4"/><path d="m24 26-2 6h3 M19 36q5 3 10 0" stroke="#98674c" fill="none" stroke-width="1.2"/></svg>`;
}

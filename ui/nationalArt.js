import {displayKits2d} from './kitContrast.js';
import { html, useEffect, useRef } from './vendor/preact-htm.js';
import { NationFlag } from './nationFlag.js';
import { Portrait } from './portrait.js';
import { matchKits, similarColors } from '../data/kits.js';
import { onAccent } from './onAccent.js';

// 日の丸とボールを組み合わせた、画面用の代表章。
export function NationalCrest({ size=42 }) {
  return html`<svg class="national-crest" width=${size} height=${size} viewBox="0 0 48 48" role="img" aria-label="日本代表">
    <path d="M5 5 24 2l19 3v19c0 11-9 18-19 22C14 42 5 35 5 24Z" fill="#10275e" stroke="#d5af50" stroke-width="2"/>
    <path d="M9 8 24 6l15 2v14L9 29Z" fill="#2459bb"/><path d="m9 24 30-14v4L9 29Z" fill="#6e9ceb" opacity=".7"/>
    <rect x="14" y="10" width="20" height="13" rx="2" fill="#fff" stroke="#d4dcee"/>
    <circle cx="24" cy="16.5" r="4.2" fill="#bc002d"/>
    <circle cx="24" cy="32" r="8" fill="#fdf6e3" stroke="#d5af50" stroke-width="1.4"/>
    <path d="m24 28 3.6 2.5-1.4 4h-4.4l-1.4-4Z M24 24v4m-7 2 4 1m10-1-4 1m-6 4-2 3m8-3 2 3" fill="#203f83" stroke="#203f83" stroke-width=".8"/>
  </svg>`;
}
// 試合の場所を示す背景。図は画面表示だけに使う。
export function NationalStadium() {
  return html`<svg class="national-stadium" viewBox="0 0 640 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d="M0 0h640v160H0Z" fill="#152f69"/>
    <path d="M0 13Q160 47 320 24T640 13v60H0Z" fill="#264d85"/>
    <path d="M0 35Q160 70 320 45T640 35v42H0Z" fill="#173567" stroke="#7193bb" stroke-width="2"/>
    ${[0,1,2,3,4].map(i=>html`<path d=${'M0 '+(42+i*6)+'Q160 '+(77+i*4)+' 320 '+(51+i*5)+'T640 '+(42+i*6)}
      fill="none" stroke=${i%2?'#476b9a':'#7d9bb5'} stroke-width="1.6" stroke-dasharray="2 4" opacity=".75"/>`)}
    <path d="M0 74Q320 57 640 74v86H0Z" fill="#34835c"/>
    ${[0,1,2,3,4,5,6,7].map(i=>html`<path d=${'M'+(250+i*19)+' 68h10L'+(i*80+80)+' 160h-80Z'}
      fill="#6ab47b" opacity=".35"/>`)}
    <path d="M0 103Q320 81 640 103M40 145h560M320 69v91" fill="none" stroke="#c5ddaf" stroke-width="1.3" opacity=".65"/>
    ${[36,604].map((x,i)=>html`<g class="national-light">
      <path d=${'M'+x+' 68V14m-9 2h18'} stroke="#b2c6d6" stroke-width="3"/>
      <path d=${'M'+(x-12)+' 11h24v8h-24Z'} fill="#f4e6ad" stroke="#c3d8e9" stroke-width="1.5"/>
      <path d=${'M'+(x-7)+' 19 '+(x+(i?-55:55))+' 100 '+(x+(i?70:-70))+' 100 '+(x+7)+' 19Z'} fill="#fff5c5" opacity=".12"/>
    </g>`)}
    <g class="national-banner" transform="translate(76 18)">
      <path d="M0 42V0" stroke="#cad9e5" stroke-width="2"/>
      <path d="M1 1q8-3 17 0t15 0v18q-7 3-16 0T1 19Z" fill="#fff" stroke="#c5d2e1"/>
      <circle cx="17" cy="10" r="5" fill="#bc002d"/>
    </g>
  </svg>`;
}

// 開始設定と殿堂の見出し。背景と代表章はホームと共通。
export function NationalBanner({ title }) {
  return html`<div class="national-banner"><${NationalStadium}/>
    <div><${NationalCrest} size=${46}/><strong>${title}</strong><${NationFlag} id="jpn" name="日本"/></div>
  </div>`;
}

const SHIRT='M45 4 20 14 3 45l25 12 8-13v43h68V44l8 13 25-12-17-31L95 4Z';
// 柄（data/kits.js の pat: v 縦縞・h 横縞・half 左右半分）の重ね塗り。シャツの形で切り抜く
const patRects=pat=>pat==='half'?[[70,0,70,90]]:pat==='h'?[0,1,2,3].map(i=>[0,14+i*20,140,10]):[0,1,2,3,4,5].map(i=>[14+i*20,0,10,90]);
export function NationalBust({ player, kit, side='home' }) {
  const clip='nbust-'+side;
  if (!player) return html`<div class="national-bust"><${NationalCrest}/></div>`;
  return html`<div class=${'national-bust bust-'+side}>
    <svg class="bust-shirt" viewBox="0 0 140 90" aria-hidden="true">
      <path d=${SHIRT} fill=${kit?.main||'#1f3a93'}/>
      ${kit?.pat&&kit?.sub?html`<clipPath id=${clip}><path d=${SHIRT}/></clipPath>
      <g clip-path=${`url(#${clip})`} fill=${kit.sub}>${patRects(kit.pat).map(([x,y,width,height])=>html`<rect x=${x} y=${y} width=${width} height=${height}/>`)}</g>`
        :html`<path d="M36 32 104 12v8L36 43Zm0 19 68-22v5L36 59Z" fill=${kit?.alt||'#fff'} opacity=".24"/>`}
      <path d=${SHIRT} fill="none" stroke="#10275e" stroke-width="2"/>
      <path d="m48 4 22 13L92 4" fill="none" stroke=${kit?.alt||'#fff'} stroke-width="4"/>
      <text x="70" y="66" text-anchor="middle" font-size="19" font-weight="900" fill=${kit?.alt||'#fff'} stroke=${kit?.pat?'#10275e':'none'} stroke-width="3" paint-order="stroke">${player.play?.no??''}</text>
    </svg>
    <span class="bust-face"><${Portrait} player=${player} size=${96} kit=${kit?{shirt:kit.main,pat:kit.pat,sub:kit.sub}:undefined}/></span>
    <strong>${player.name.join(' ')}</strong>
  </div>`;
}

// 先発の中から表示する選手は、実際に選ばれた先発の先頭のフィールド選手。
const feature = lineup => lineup?.starters?.find(p=>p.play?.mainPosition!=='GK') ?? lineup?.starters?.[0];
export const worldTitleEarned = (before,after) => before.phase!=='cycleEnd' && after.phase==='cycleEnd' &&
  after.history.at(-1)?.cycle===after.cycle.no && after.history.at(-1)?.wc===6;
export const nationalDisplayKits = prepared => displayKits2d(matchKits(prepared.kits, prepared.fixture?.isHome === false ? 1 : 0));
export function NationalVersus({ prepared, opponentId, onContinue }) {
  const done=useRef(onContinue); done.current=onContinue;
  useEffect(()=>{const timer=setTimeout(()=>done.current(),2400);return()=>clearTimeout(timer);},[]);
  // 胸と顔の服は、試合で実際に着る色（ui/proMatch.js と同じ組み合わせ）
  const worn=nationalDisplayKits(prepared).map((w,k)=>({main:w.shirt,pat:w.pat,sub:w.sub,
    alt:prepared.kits[k]?.alt&&!similarColors(prepared.kits[k].alt,w.shirt)?prepared.kits[k].alt:onAccent(w.shirt)}));
  return html`<section class="national-versus" aria-label="試合前の対戦紹介">
    <${NationalStadium}/>
    <div class="versus-content">
      <small class="versus-cup">${prepared.cup?.name??'代表戦'}</small>
      <div class="versus-duel">
        <div class="versus-side"><${NationFlag} id="jpn" name="日本"/><b>日本</b>
          <${NationalBust} player=${feature(prepared.lineups[0])} kit=${worn[0]}/></div>
        <strong class="versus-mark">VS</strong>
        <div class="versus-side"><${NationFlag} id=${opponentId} name=${prepared.opponent}/><b>${prepared.opponent}</b>
          <${NationalBust} player=${feature(prepared.lineups[1])} kit=${worn[1]} side="away"/></div>
      </div>
      <button class="primary" onClick=${onContinue}>試合へ</button>
    </div>
  </section>`;
}

export function WorldTrophy() {
  return html`<svg class="world-trophy" viewBox="0 0 120 140" aria-hidden="true">
    <path d="M31 24H12q0 42 31 48m46-48h19q0 42-31 48" fill="none" stroke="#f5c84e" stroke-width="8"/>
    <path d="M28 15h64l-7 39Q79 77 65 81v24h17l7 16H31l7-16h17V81Q41 77 35 54Z"
      fill="#e6a820" stroke="#ffe9a1" stroke-width="3"/>
    <path d="M38 22h12l5 46q-12-6-17-46Z" fill="#fff0a8" opacity=".85"/>
    <path d="M36 119h48l8 10H28Z" fill="#193f7d" stroke="#f8d36b" stroke-width="3"/>
    <path d="m60 32 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill="#fff2a4"/>
  </svg>`;
}

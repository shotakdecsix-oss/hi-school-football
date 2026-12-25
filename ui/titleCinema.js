// トップ画面の背景の再生。画面を離れる（部品が外れる）・アプリが隠れると描画を止め、「動きを減らす」では静止画。
import {html,useEffect,useRef} from './vendor/preact-htm.js';
import {createCinemaScene,CINEMA_W,CINEMA_H} from './titleCinemaScene.js';

const STILL_AT=0.9, FRAME_MS=1000/30; // 静止画は1幕の高校グラウンド。描画は毎秒30回まで（電池と発熱を抑える）

export function TitleCinema() {
  const ref=useRef(null);
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas?.getContext('2d'))return;
    const scene=createCinemaScene(canvas,document.createElement('canvas'));
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    let elapsed=STILL_AT,last=0,id=0;
    const draw=()=>scene.render(reduce.matches?STILL_AT:elapsed);
    const resize=()=>{
      const box=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
      const w=Math.max(1,Math.round((box.width||CINEMA_W)*dpr)),h=Math.max(1,Math.round((box.height||CINEMA_H)*dpr));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      draw();
    };
    const tick=ts=>{
      id=requestAnimationFrame(tick);
      if(last&&ts-last<FRAME_MS-1)return;
      if(last)elapsed+=Math.min((ts-last)/1000,0.1);
      last=ts;draw();
    };
    const stop=()=>{if(id)cancelAnimationFrame(id);id=0;last=0;};
    const sync=()=>{stop();if(document.hidden)return;if(reduce.matches)draw();else id=requestAnimationFrame(tick);};
    resize();sync();
    window.addEventListener('resize',resize);window.addEventListener('pagehide',stop);window.addEventListener('pageshow',sync);
    document.addEventListener('visibilitychange',sync);reduce.addEventListener('change',sync);
    return ()=>{
      stop();
      window.removeEventListener('resize',resize);window.removeEventListener('pagehide',stop);window.removeEventListener('pageshow',sync);
      document.removeEventListener('visibilitychange',sync);reduce.removeEventListener('change',sync);
    };
  },[]);
  return html`<canvas ref=${ref} class="title-cinema" role="img" aria-label="高校のグラウンドから世界一までを9つの場面で描くアニメーション"></canvas>`;
}

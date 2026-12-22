import {html,render,useLayoutEffect,useMemo,useRef} from './vendor/preact-htm.js';
import {Face,faceFeatures,moodOf} from './portrait.js';
import {FACE_SKIN,hairColor} from '../data/faceparts.js';
import {japanWcFaceParts} from '../data/japanWcFaceParts.js';
import {dist,lum} from '../data/kits.js';
import {buildScene,trackKeyframes} from './trainingSceneArt.js';

// 練習の説明用アニメーション（絵柄B）。試合計算・選手の状態・乱数には接続しない。
// 練習メニュー → 絵の場面。年末年始の休養だけは winterBreak で切り替える。
const ART={running:'run',shoot:'shoot',pass:'pass',basic:'dribble',defense:'defense',setplay:'setpiece',tactics:'tactics',manager:'tactics',physical:'physical',rest:'recovery',scrimmage:'scrimmage',match:'scrimmage',camp:'camp'};
// 周期は trainingSceneArt.js の TIMING と同じ値
const PACE={light:['5.6s','2.35s','.68s','3.2s',.18,0],normal:['4.4s','1.85s','.48s','2.2s',.48,.28],hard:['3.2s','1.34s','.32s','1.5s',.92,.95]};
const DEFAULT={main:'#1d4ed8',sub:'#ffffff',shorts:'#172554'};
// ビブスと GK は自校の色と紛れない色を選ぶ
const apart=(colors,taken)=>colors.find(c=>taken.every(t=>dist(c,t)>=175))||colors[0];
function uniform(kit) {
  const main=kit?.main||DEFAULT.main,sub=kit?(kit.mainSub||kit.alt):DEFAULT.sub;
  const bib=apart(['#f97316','#facc15','#a855f7'],[main]);
  return {'--uni-main':main,'--uni-sub':sub,'--uni-shorts':kit?(kit.mainShorts||(lum(main)>.6?'#222222':'#f2f2f2')):DEFAULT.shorts,
    '--uni-socks':kit?.mainSocks||main,'--uni-bib':bib,'--uni-gk-main':apart(['#eab308','#6fdc4a','#d94fd0','#35c8e8'],[main,bib]),'--uni-gk-sub':'#1e293b'};
}
let keyframes=false;
function addKeyframes() {
  if(keyframes)return;
  keyframes=true;
  const style=document.createElement('style');style.dataset.trainingKeyframes='';style.textContent=trackKeyframes();document.head.appendChild(style);
}
// 画面の外の絵と、裏に回ったタブでは動きを止める
let observer;
function watch(el) {
  if(typeof IntersectionObserver!=='function')return undefined;
  if(!observer){
    observer=new IntersectionObserver(entries=>{for(const e of entries)e.target.toggleAttribute('data-paused',!e.isIntersecting);});
    const hidden=()=>document.documentElement.toggleAttribute('data-training-hidden',document.hidden);
    document.addEventListener('visibilitychange',hidden);hidden();
  }
  observer.observe(el);
  return ()=>observer.unobserve(el);
}
let faceSerial=0;
function drawFace(slot,player) {
  const f=faceFeatures(player.face.seed,japanWcFaceParts(player.id));
  slot.textContent='';
  render(html`<g transform="translate(-6 -7) scale(.25)"><${Face} features=${f} smile=${moodOf(player)} hair=${hairColor(f)}/></g>`,slot);
  // 別々に描くとひげの切り抜き id が重なるので、顔ごとに付け替える
  for(const clip of slot.querySelectorAll('clipPath')){
    const old=clip.id,id=`${old}-tr${++faceSerial}`;clip.id=id;
    for(const use of slot.querySelectorAll(`[clip-path="url(#${old})"]`))use.setAttribute('clip-path',`url(#${id})`);
  }
}
const escape=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function TrainingScene({menu,animated=false,intensity='normal',label,players,kit,cover=false,winterBreak=false,background='full'}) {
  const ref=useRef(null);
  const art=winterBreak?'newyear':ART[menu]||'pass',pace=PACE[intensity]?intensity:'normal';
  const team=players?.length&&kit?players.filter(Boolean):[];
  const skins=team.map(p=>FACE_SKIN[faceFeatures(p.face.seed,japanWcFaceParts(p.id)).skin]);
  const faces=team.map(p=>`${p.id}:${p.face.seed}:${moodOf(p)}`).join('|');
  const pattern=kit?.mainPat||'';
  // 内側の svg は、枠と縦横比が違う置き場所で芝が絵の外へはみ出さないため。
  // 組み直すと動きが最初に戻るので、絵に関わる値が変わったときだけ作る
  const markup=useMemo(()=>({__html:`<title>${escape(label)}</title><svg width="320" height="180" viewBox="0 0 320 180" overflow="hidden">${buildScene(art,{intensity:pace,background,skins,pat:pattern})}</svg>`}),[art,pace,background,skins.join(),pattern,label]);
  useLayoutEffect(()=>{addKeyframes();return watch(ref.current);},[]);
  useLayoutEffect(()=>{
    const slots=[...ref.current.querySelectorAll('.face-slot[data-face]')];
    for(const slot of slots)drawFace(slot,team[+slot.dataset.face]);
    return ()=>{for(const slot of slots)render(null,slot);};
  },[markup,faces]);
  const [dur,idle,limb,flag,speed,sweat]=PACE[pace];
  const style={...uniform(kit),'--dur':dur,'--idle-dur':idle,'--limb-dur':limb,'--flag-dur':flag,'--speed-op':speed,'--speed-op-low':+(speed*.45).toFixed(2),'--sweat-op':sweat};
  return html`<svg ref=${ref} class=${`training-picture training-scene ${animated?'animated':''} menu-${menu} art-${art} intensity-${intensity}`} viewBox="0 0 320 180" preserveAspectRatio=${cover?'xMidYMid slice':undefined} role="img" aria-label=${label} focusable="false" style=${style} dangerouslySetInnerHTML=${markup}/>`;
}

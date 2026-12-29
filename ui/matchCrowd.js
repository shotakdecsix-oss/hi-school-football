// 試合画面の場内の音。記録とコマ（ボールの位置・シュート・この先の決定機）を読むだけで、試合には触らない。
import {useEffect,useRef,useState} from './vendor/preact-htm.js';
import {EV} from '../engine/consts.js';
import {setCrowd} from './crowdSound.js';
import {useMusicScene} from './sound.js';

const HOLD_MS=1600,RECENT=100; // RECENT: この tick より古い出来事は、飛ばした分とみなす
const SHOTS=new Set([EV.SHOT,EV.SAVE,EV.MISS,EV.PKK]);
export function crowdLevel(view){
  if(!view?.frame||view.finished)return 0;
  const [x,y]=view.frame.ball??[0,0],t=view.frame.t;
  // ゴールから約28m より内側へ近づくほど高まる。サイドは控えめ。
  let level=Math.max(0,Math.min(1,(Math.abs(x)-24)/22))*(Math.abs(y)<22?.65:.4);
  if(view.coming)level=Math.max(level,.75);
  for(let i=(view.events?.length??0)-1;i>=0;i--){const e=view.events[i];if(e[0]<t-RECENT)break;if(e[0]<=t&&SHOTS.has(e[1])){level=1;break;}}
  return level;
}
// running=false（一時停止・前後半の間）はざわめきだけ。シュートの盛り上がりは実時間で少し保つ。
// vs = 試合前の VS紹介が出ている間: 'official'（公式戦。紹介の曲）か、練習試合ならふだんの場面名（'daily'・'club'。曲は変えない）。キックオフ（紹介が消えたとき）で下げる。
// crowd = {level, venue}（matchLevel.js）。開いたときの値を使う（試合後に大会が進んでも変えない）。
export function useMatchCrowd(view,running,vs=null,crowd){
  useMusicScene(vs==='official'?'vs':vs||null,1);
  const [mix]=useState(()=>crowd);
  const id=useRef(null);if(!id.current)id.current={hot:0};
  useEffect(()=>()=>setCrowd(id.current,null),[]);
  useEffect(()=>{
    const key=id.current;if(vs){setCrowd(key,null);return;}
    let level=running?crowdLevel(view):0;
    if(level>=1)key.hot=Date.now()+HOLD_MS;
    const left=running?key.hot-Date.now():0;
    setCrowd(key,view?.finished&&left<=0?-1:left>0?1:level,mix);
    if(left<=0||level>=1)return;
    const timer=setTimeout(()=>setCrowd(key,level,mix),left);return()=>clearTimeout(timer);
  },[view,running,vs]);
}

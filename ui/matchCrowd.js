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
// extreme = エクストリームの「発動中」が画面に出ている間。歓声を上げ、消えたら少し保ってから戻す（早送りで点滅しても揺れない）。
export function useMatchCrowd(view,running,vs=null,crowd,extreme=false){
  useMusicScene(vs==='official'?'vs':vs||null,1);
  const [mix]=useState(()=>crowd);
  const id=useRef(null);if(!id.current)id.current={hot:0,boost:0};
  useEffect(()=>()=>setCrowd(id.current,null),[]);
  useEffect(()=>{
    const key=id.current;if(vs){setCrowd(key,null);return;}
    const level=running?crowdLevel(view):0;
    if(level>=1)key.hot=Date.now()+HOLD_MS;
    if(running&&extreme&&!view?.finished)key.boost=Date.now()+HOLD_MS;
    const apply=()=>{
      const now=Date.now(),held=running&&key.hot>now,boost=running&&!view?.finished&&(extreme||key.boost>now);
      setCrowd(key,view?.finished&&!held?-1:held?1:level,mix,boost);
    };
    apply();
    if(!running)return;
    const ends=[level<1?key.hot:0,extreme?0:key.boost].map(at=>at-Date.now()).filter(left=>left>0);
    const timers=ends.map(left=>setTimeout(apply,left+10));
    return()=>timers.forEach(clearTimeout);
  },[view,running,vs,extreme]);
}

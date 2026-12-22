// ピッチの選手カードが重ならない位置を決める（高校の戦術・試合前）。入力は%、戻りは%とカードの大きさ
const SIZES=[[100,42],[88,42],[76,42],[66,42],[58,42],[52,42],[52,40]],GAP=2;
function settle(start,W,H,w,h,fixed){
  const clamp=(v,max)=>Math.min(max,Math.max(0,v));
  const bx=W-w,by=H-h,p=start.map(([x,y])=>[x/100*bx,y/100*by]);
  for(let n=0;n<600;n++){
    let hit=false;
    const push=(a,b,needX,needY,movable)=>{
      const ox=needX-Math.abs(a[0]-b[0]),oy=needY-Math.abs(a[1]-b[1]);
      if(ox<=0.01||oy<=0.01)return;
      hit=true;
      // 重なりの割合が小さい向きへ離す。詰まったときは交互に向きを変える
      let axis=ox/needX<oy/needY?0:1;
      if(n>150&&(n>>3)%2)axis=1-axis;
      const over=(axis?oy:ox)+0.5,max=axis?by:bx,dir=b[axis]>a[axis]||(b[axis]===a[axis]&&a[axis]<max/2)?1:-1;
      if(movable){a[axis]=clamp(a[axis]-dir*over/2,max);b[axis]=clamp(b[axis]+dir*over/2,max);}
      else a[axis]=clamp(a[axis]-dir*over,max);
    };
    for(let i=0;i<p.length;i++){
      for(let j=i+1;j<p.length;j++)push(p[i],p[j],w+GAP,h+GAP,true);
      for(const o of fixed)push(p[i],[o.x-w/2,o.y-h/2],(w+o.w)/2,(h+o.h)/2,false);
    }
    if(!hit)return p.map(([x,y])=>[bx>0?x/bx*100:50,by>0?y/by*100:50]);
  }
  return null;
}
// W×H はピッチの大きさ、fixed は避ける四角（中心と幅・高さ。ピッチの左上が原点）
export function layoutPins(points,W,H,fixed=[]){
  for(const [w,h] of SIZES){
    const out=settle(points,W-2,H-2,w,h,fixed);
    if(out)return {points:out,w,h};
  }
  const [w,h]=SIZES.at(-1);
  return {points,w,h};
}

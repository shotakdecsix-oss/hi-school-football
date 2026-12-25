// ピッチの選手カードが重ならない位置を決める（高校の戦術・試合前）。入力は%、戻りは%とカードの大きさ
const SIZES=[[100,42],[88,42],[76,42],[66,42],[58,42],[52,42],[52,40]],GAP=2;
// 顔つきカード（高校の戦術・試合前の横向きピッチ）の候補。高さ74以上は顔が上、低いものは顔が左。
// 並び（縦の列と、1列に重なる枚数）を崩さずに入る大きさを先に試し、入らないときだけ残りを順に試す
const FACE_SIZES=[[92,76],[84,76],[76,76],[72,90],[68,90],[68,76],[112,54],[104,52],[100,46],[92,48],[84,46],[76,46],[68,46],[60,46]];
export function facePinSizes(points,W,H){
  const stack=new Map();
  for(const [x] of points){const key=Math.round(x);stack.set(key,(stack.get(key)||0)+1);}
  const cols=stack.size,rows=Math.max(...stack.values());
  const keeps=([w,h])=>cols*(w+2)<=W&&rows*(h+2)<=H;
  return [...FACE_SIZES.filter(keeps),...FACE_SIZES.filter(s=>!keeps(s))];
}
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
export function layoutPins(points,W,H,fixed=[],sizes=SIZES){
  for(const [w,h] of sizes){
    const out=settle(points,W-2,H-2,w,h,fixed);
    if(out)return {points:out,w,h};
  }
  const [w,h]=sizes.at(-1);
  return {points,w,h};
}

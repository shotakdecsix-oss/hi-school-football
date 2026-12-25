// ピッチの選手カードが重ならないこと（全陣形と中央に人が多い配置）
import {layoutPins,facePinSizes} from '../../ui/pinLayout.js';
import {lineupPoints} from '../../ui/lineupCohesion.js';
import {FORMATIONS} from '../../data/formations.js';
// 中央に人が多い配置（2-1-4-1-2）
const crowded=[[0.03,0],[0.18,-0.27],[0.18,0.27],[0.34,0],[0.46,-0.5],[0.46,-0.17],[0.46,0.17],[0.46,0.5],[0.6,0],[0.74,-0.2],[0.74,0.2]];
const shapes={...FORMATIONS,'2-1-4-1-2':crowded};
const boxes=[[540,240],[495,200],[628,280],[360,250],[360,200],[378,380],[320,380]];
let bad=0;
for(const [name,shape] of Object.entries(shapes))for(const [W,H] of boxes){
  const base=lineupPoints(shape),r=layoutPins(base,W,H,[{x:W-106,y:H-17,w:212,h:34}]);
  const px=r.points.map(([x,y])=>[x/100*(W-2-r.w),y/100*(H-2-r.h)]);
  for(let i=0;i<px.length;i++)for(let j=i+1;j<px.length;j++)if(Math.abs(px[i][0]-px[j][0])<r.w&&Math.abs(px[i][1]-px[j][1])<r.h){bad++;console.log('NG pinLayout: 重なり',name,W,H,i,j);}
}
// 顔つきカード（高校の戦術・試合前）。844×390 の閉じた／開いた状態、667×375、390×844 の寸法
const faceBoxes=[[560,381],[560,337],[560,289],[560,240],[413,366],[413,275],[378,470]];
for(const [name,shape] of Object.entries(shapes))for(const [W,H] of faceBoxes){
  const base=lineupPoints(shape),r=layoutPins(base,W,H,[{x:W-106,y:H-17,w:212,h:34}],facePinSizes(base,W,H));
  const px=r.points.map(([x,y])=>[x/100*(W-2-r.w),y/100*(H-2-r.h)]);
  for(let i=0;i<px.length;i++)for(let j=i+1;j<px.length;j++)if(Math.abs(px[i][0]-px[j][0])<r.w&&Math.abs(px[i][1]-px[j][1])<r.h){bad++;console.log('NG pinLayout 顔: 重なり',name,W,H,r.w,r.h,i,j);}
}
if(bad){process.exitCode=1;throw new Error(`pinLayout: ${bad} 件の重なり`);}
console.log(`OK pinLayout: ${Object.keys(shapes).length}配置×${boxes.length}寸法で重なり0`);

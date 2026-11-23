// 倒れは表示中のコマの離散状態。未来のコマの倒れを先取りせず、実時間のタイマーを使わない。
export function downAt(prev,cur,u,index) {
  const f=u>=1?cur:prev;
  return f?.dn?!!f.dn[index]:null;
}
export function applyDownPose(p,index) {
  p.pose=null;p.kick=0;p.touch=0;
  p.body.rotation.set(index%2?1.45:-1.45,0,0);p.root.position.y=.22;
  p.pelvis.rotation.set(0,0,0);p.chest.rotation.set(0,0,0);
  for(const leg of [p.legL,p.legR])leg.rotation.set(0,0,0);
  for(const knee of [p.kneeL,p.kneeR])knee.rotation.set(0,0,-.9);
  p.armL.rotation.set(0,0,.7);p.armR.rotation.set(0,0,.5);
  p.elbL.rotation.set(0,0,.3);p.elbR.rotation.set(0,0,.3);
  p.footL.rotation.set(0,0,0);p.footR.rotation.set(0,0,0);
}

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

const smooth = x => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

// 遷移の基準は表示tick。大きな時刻飛びでは到着先の dn だけを使う。
export function updateDownPose(p, index, down, tick, reset) {
  let state = p.downMotion;
  if (!down && (reset || !state)) {
    p.downMotion = null;
    return true;
  }
  if (!state) state = p.downMotion = { down, start: tick };
  if (reset) { state.down = down; state.start = tick - 10; }
  if (down !== state.down) {
    state.down = down;
    state.start = tick;
  }
  const age = tick - state.start;
  if (down && age >= 6) {
    applyDownPose(p, index);
    return false;
  }
  if (!down && age >= 10) { p.downMotion = null; return true; }

  // 腰が倒れ始める前に膝を折る。復帰は手を突き、片膝を立ててから胸を戻す。
  const grounded = down ? smooth((age - 1) / 5) : 1 - smooth(age / 5);
  const kneel = down ? smooth(age / 2.5) : 1 - smooth((age - 4) / 6);
  const rise = down ? 0 : Math.sin(Math.PI * smooth(age / 8));
  const side = index % 2 ? 1 : -1;
  const kneeUp = side > 0 ? p.kneeL : p.kneeR;
  const hand = side > 0 ? p.armR : p.armL;
  const mix = (base, target, weight) => base + (target - base) * weight;
  p.body.rotation.x = mix(p.body.rotation.x, side * 1.45, grounded);
  p.body.rotation.z = mix(p.body.rotation.z, -.25 * (1 - grounded), kneel);
  p.root.position.y = mix(p.root.position.y, .22 * grounded - .17 * (1 - grounded), kneel);
  p.chest.rotation.z = mix(p.chest.rotation.z, -.18 * rise, kneel);
  p.legL.rotation.z = mix(p.legL.rotation.z, .38 * (1 - grounded), kneel);
  p.legR.rotation.z = mix(p.legR.rotation.z, .38 * (1 - grounded), kneel);
  p.kneeL.rotation.z = mix(p.kneeL.rotation.z, -.9, kneel);
  p.kneeR.rotation.z = mix(p.kneeR.rotation.z, -.9, kneel);
  kneeUp.rotation.z -= .5 * rise;
  hand.rotation.z = mix(hand.rotation.z, .5 + .8 * rise, kneel);
  hand.rotation.x -= side * .42 * rise;
  return !down && age >= 8;
}

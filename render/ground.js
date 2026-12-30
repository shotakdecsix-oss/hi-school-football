// 接地: 倒れる・膝をつく・飛びつくなどの姿勢で、人形のどこかが地面（y=0）より下へ行くときは、その分だけ体を持ち上げる（見た目だけ）。
// 姿勢ごとの高さの定数に頼らず、実際の形から測るので、体格（拡大率）・画質（形の分け方）が違っても同じに効く。
import { DIM } from './looks.js';

// 形ごとの「外側の点」: 多くの向きについて、その向きにいちばん出ている頂点を集める（どう回しても、いちばん低い点の近似になる）
const DIRS = [];
for (let i = 0, n = 96; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; DIRS.push(r * Math.cos(a), y, r * Math.sin(a)); }
function hullPoints(geo) {
  let pts = geo.userData.hull;
  if (pts) return pts;
  const P = geo.attributes.position, best = new Set();
  for (let d = 0; d < DIRS.length; d += 3) {
    let m = -Infinity, at = 0;
    for (let i = 0; i < P.count; i++) { const v = P.getX(i) * DIRS[d] + P.getY(i) * DIRS[d + 1] + P.getZ(i) * DIRS[d + 2]; if (v > m) { m = v; at = i; } }
    best.add(at);
  }
  pts = geo.userData.hull = new Float32Array([...best].flatMap((i) => [P.getX(i), P.getY(i), P.getZ(i)]));
  return pts;
}

// 人形のいちばん低い点の高さ（世界座標）。meshes = 体の形（影は含めない）
export function lowestY(p) {
  p.root.updateWorldMatrix(true, true);
  return lowestOf(p.meshes);
}
function lowestOf(meshes) {
  let low = Infinity;
  for (const m of meshes) {
    const e = m.matrixWorld.elements, v = hullPoints(m.geometry);
    for (let i = 0; i < v.length; i += 3) { const y = e[1] * v[i] + e[5] * v[i + 1] + e[9] * v[i + 2] + e[13]; if (y < low) low = y; }
  }
  return low;
}

// 腰を支点に上体を前へ倒す（a>0。脚は地面に対してそのまま）。body は足元が支点なので、そのまま回すと、膝を曲げた姿勢では腰が地面の下へ振れる
export function bendAtHips(p, a) {
  const h = DIM.hip * p.body.scale.y;
  p.body.rotation.z -= a; p.legL.rotation.z += a; p.legR.rotation.z += a;
  p.body.position.x -= h * Math.sin(a); p.body.position.y += h * (1 - Math.cos(a));
}

// 膝をついた姿勢でつま先が地面へ刺さる足は、つま先を後ろへ寝かせる（体ごと持ち上げると膝が浮くため）。刺さる深さと膝の曲がりに応じてなめらかに
function layFeet(p) {
  for (const [foot, knee] of [[p.footL, p.kneeL], [p.footR, p.kneeR]]) {
    if (!(knee.rotation.z < -0.8) || !foot.children.length) continue;
    foot.updateWorldMatrix(true, true);
    // 足首が膝に近い高さ（すねが寝ている＝膝つき）のときだけ。しゃがみ（足首が膝よりずっと下）は足の裏で立つ
    const up = foot.matrixWorld.elements[13] - knee.matrixWorld.elements[13];
    const bend = Math.min(1, Math.max(0, (-knee.rotation.z - 0.8) / 0.8)) * Math.min(1, Math.max(0, (up + 0.15) / 0.15));
    if (!(bend > 0)) continue;
    const w = bend * Math.min(1, Math.max(0, -lowestOf(foot.children) / 0.08));
    if (w > 0) foot.rotation.z += (-1.3 - foot.rotation.z) * w;
  }
}

// 地面より下なら持ち上げる。root ではなく body を動かす（影は地面に残す。body.position は毎コマ runPose が戻す）。持ち上げた量を返す
export function groundFigure(p) {
  p.root.updateWorldMatrix(true, true);
  layFeet(p);
  const low = lowestY(p);
  if (!(low < 0)) return 0;
  p.body.position.y -= low;
  return -low;
}

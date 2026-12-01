// 目印を付ける1人（サクセスの主人公）の「光の柱」と足元の輪。見た目だけで、試合の結果には影響しない。
// 追加する描画は2回分（筒と輪）。影・光源は増やさない。
const COLOR = '#ffd23a';

export function createHeroMark(T, scene) {
  const group = new T.Group();
  const material = (opacity) => new T.MeshBasicMaterial({ color: COLOR, transparent: true, opacity, side: T.DoubleSide, depthWrite: false });
  const pillar = new T.Mesh(new T.CylinderGeometry(0.42, 0.62, 7, 16, 1, true), material(0.38));
  pillar.position.y = 3.5;
  const ring = new T.Mesh(new T.RingGeometry(1.0, 1.35, 32), material(0.85));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
  group.add(pillar, ring); group.visible = false; scene.add(group);
  return {
    // figure は { x, z }（view3d の人形）。無ければ消す。
    update(figure) { group.visible = !!figure; if (figure) group.position.set(figure.x, 0, figure.z); },
    dispose() { for (const m of [pillar, ring]) { m.geometry.dispose(); m.material.dispose(); } scene.remove(group); },
  };
}

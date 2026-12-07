// エクストリームの演出: 発動中の始まりと終わりで尾・オーラが出入りする。発動していないときは何も描かない。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createExtremeTrail, XF } from '../../render/extremefx.js';
import { auraClass } from '../../ui/extremeAura.js';

class Geo { attributes = {}; setAttribute(k, v) { this.attributes[k] = v; } setDrawRange(a, n) { this.count = n; } }
class Attr { constructor(array) { this.array = array; } }
class Mat { constructor(o) { Object.assign(this, o); } }
class Mesh { constructor(g, m) { this.geometry = g; this.material = m; } }
const T = { BufferGeometry: Geo, BufferAttribute: Attr, MeshBasicMaterial: Mat, Mesh, DoubleSide: 2 };
for (const quality of [0, 1, 2]) {
  const fx = createExtremeTrail(T, { add() {} }, { camera: { position: { x: 0, y: 20, z: 40 } }, quality });
  let t = 0;
  const run = (n) => { for (let i = 0; i < n; i++) { t += 0.05; fx.step(t * 10, 0.2, 0, t, 0.05); } };
  run(20);
  assert.equal(fx.mesh.visible, false, '発動していないときは出ない');
  fx.set(true); run(20);
  assert.equal(fx.mesh.visible, true);
  assert.equal(fx.info().level, 1);
  assert.ok(fx.mesh.geometry.count > 0 && fx.mesh.geometry.count <= XF.N[quality] * 6);
  assert.ok(fx.mesh.geometry.attributes.position.array.every(Number.isFinite));
  fx.set(false); run(10);
  assert.equal(fx.mesh.visible, false, '終わると消える');
  assert.equal(fx.info().points, 0);
}
assert.equal(auraClass(false, 1), 'extreme-aura');
assert.equal(auraClass(true, 1), 'extreme-aura on');
assert.equal(auraClass(true, 0), 'extreme-aura on lite');
const src = await readFile(new URL('../../ui/match3d.js', import.meta.url), 'utf8');
assert.match(src, /extremeOn = Boolean\(extreme\) && xfx === 'on' && !rp/);
console.log('OK エクストリームの演出の出入り');

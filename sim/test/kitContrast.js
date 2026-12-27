import assert from 'node:assert/strict';
import { KIT_PALETTE, KIT_PRESETS, matchKits } from '../../data/kits.js';
import { CLUB_KITS, NATION_KITS } from '../../data/teamKits.js';
import { CLUB_COLORS, clubKit } from '../../data/clubColors.js';
import { NATIONS } from '../../data/nations.js';
import { colorsClash2d, blendsIntoPitch2d, displayKits2d } from '../../ui/kitContrast.js';

const teams = [
  ...Object.entries(CLUB_KITS), ...Object.keys(CLUB_COLORS).map(name => [name, clubKit(name)]).filter(([, kit]) => kit),
  ...NATIONS.map(n => [n.name, NATION_KITS[n.id] ?? { main:n.color[0], alt:n.color[1] }]),
  ...KIT_PALETTE.flatMap(main => KIT_PALETTE.map(alt => [`高校 ${main}/${alt}`, {main,alt}])),
  ...KIT_PRESETS.map(p => [p.name, p.kit]),
];
for (const [nameA, a] of teams) for (const [nameB, b] of teams) {
  const original = matchKits([a, b]);
  const snapshot = structuredClone(original);
  const result = displayKits2d(original);
  assert.deepEqual(original, snapshot, '元の色を変えない');
  const shirts = [result[0].shirt, result[1].shirt, result[0].gk.shirt, result[1].gk.shirt];
  assert.ok(shirts.every(c => !blendsIntoPitch2d(c)), `芝にかぶる ${nameA} / ${nameB}`);
  for (let i=0; i<shirts.length; i++) for (let j=i+1; j<shirts.length; j++)
    assert.ok(!colorsClash2d(shirts[i], shirts[j]), `色がかぶる ${nameA} / ${nameB}: ${shirts[i]} ${shirts[j]}`);
}
assert.ok(colorsClash2d('#ffffff', '#c5c5c5'), '白とライトグレー');
for (const c of ['#2fa84f', '#9acd32']) assert.ok(blendsIntoPitch2d(c), `芝と ${c}`);
console.log(`OK 2Dの表示色 ${teams.length}チーム素材・${teams.length ** 2}組`);
const { pitch2d } = await import('../../ui/matchView.js');
const { nationalDisplayKits } = await import('../../ui/nationalArt.js');
const prepared = { kits: [NATION_KITS.jpn, NATION_KITS.ksa], fixture: { isHome: true } };
const colors = matchKits(prepared.kits, 0), shown = nationalDisplayKits(prepared);
const frame = { xy: Array.from({length:44}, (_, i) => i), ball:[0,0,0], own:-1 };
const svg = pitch2d(frame, colors, () => '1');
for (const kit of shown) assert.ok(svg.includes(`fill="${kit.shirt}"`), '紹介の色が2Dに出る');

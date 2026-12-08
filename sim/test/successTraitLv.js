// サクセスの特性レベル制 L1（B41 第2段）: 境目（Lv2=100・Lv3=250）・任意項目・古いセーブ・入力の加点と上限20・習得の速さ。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSuccess, joinClub, setTraining, advanceWeek } from '../success/state.js';
import { addGauge, drillTrait, sparkHit, traitLevel } from '../success/practice.js';
import { prepareMatch } from '../success/match.js';
import { matchAbilities } from '../success/matchInput.js';
import { weekFeel } from '../../ui/successFeel.js';
import { traitProgress } from '../../ui/successText.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { engineAbilities } from '../friendly.js';
import { TRAIT_TIERS } from '../../data/traitTiers.js';
import { SCENES } from '../success/scenes.js';
import { AB } from '../../engine/abil.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { LV_GAUGE, SPARK, VERSION } from '../success/consts.js';
import { skipCamp } from './successJoin.js';

// 表は特性系の場面と同じ11種で、能力の名前が正しい
assert.deepEqual(Object.keys(TRAIT_TIERS).sort(), Object.values(SCENES).filter((s) => s.kind === 'trait').map((s) => s.id).sort());
for (const t of Object.values(TRAIT_TIERS)) assert.ok(AB[t.main] !== undefined && AB[t.sub] !== undefined && t.main !== t.sub);
assert.deepEqual(LV_GAUGE, [100, 250]);

const joined = () => { const s = newSuccess(3); return joinClub(s, s.offers[0].id); };
const base = setTraining(skipCamp(joined()), { scene: 'cut_in' });
base.hero.play.traits = ['cut_in', 'one_touch', 'long_shot'];
base.hero.gauge = {};
base.hero.play.cond.injury = null;

// 今のセーブ（任意項目なし・版7）は読めて全部 Lv1
const old = deserialize(serialize(base));
assert.equal(VERSION, 7);
assert.ok(!Object.hasOwn(old.hero, 'traitLv') && !Object.hasOwn(old.hero, 'lvGauge'));
assert.deepEqual(checkSuccess(old), []);
for (const id of old.hero.play.traits) assert.equal(traitProgress(old.hero, id).text, 'Lv1 0/100');

// ゲージの振り分け: 習得済みはレベルのゲージ（満タンで止まる）、3/3 の未習得は増えない
const h = structuredClone(base.hero);
addGauge(h, 'clutch', 5);
assert.deepEqual([h.gauge, h.lvGauge], [{}, undefined]);
addGauge(h, 'cut_in', 150);
assert.deepEqual([h.gauge, h.lvGauge], [{}, { cut_in: 100 }]);
h.traitLv = { cut_in: 3 }; delete h.lvGauge;
addGauge(h, 'cut_in', 5); drillTrait(h, 1, 'cut_in', 1);
assert.deepEqual([h.lvGauge, h.traitDrills], [undefined, base.hero.traitDrills]);

// 境目: 99 / 249 では上がらず、1 足して上がる。余りは持ち越さない
const quiet = (s) => { // ひらめかない回にして、練習ぶんを入れない
  let n = s.hero.traitDrills ?? 0; while (sparkHit(s.seed, n + 1)) n++; s.hero.traitDrills = n; return s;
};
const lucky = (s) => { let n = s.hero.traitDrills ?? 0; while (!sparkHit(s.seed, n + 1)) n++; s.hero.traitDrills = n; return s; };
// エンジンを回さない1週（sim/test/success.js の quick と同じ形）
const quick = (s) => { const q = prepareMatch(s); return advanceWeek(s, { season: q.season, round: q.round, plan: q.plan, score: [0, 1],
  hero: { status: q.status, min: 0, stats: null, cues: [] }, replay: { engine: ENGINE_VERSION, check: 'quick', input: q.input, events: [] } }); };
for (const [lv, max] of [[1, 100], [2, 250]]) {
  const s = structuredClone(base);
  if (lv > 1) s.hero.traitLv = { cut_in: lv };
  s.hero.lvGauge = { cut_in: max - SPARK.mult };
  const no = quick(quiet(structuredClone(s))), yes = quick(lucky(structuredClone(s)));
  assert.equal(traitLevel(no.state.hero, 'cut_in'), lv);
  assert.equal(no.state.hero.lvGauge.cut_in, max - SPARK.mult);
  assert.deepEqual(no.week.leveled, []);
  assert.deepEqual(yes.week.leveled, [{ id: 'cut_in', lv: lv + 1 }]);
  assert.equal(traitLevel(yes.state.hero, 'cut_in'), lv + 1);
  assert.equal(yes.state.hero.lvGauge, undefined);
  assert.ok(!Object.hasOwn(yes.state.matches.at(-1).report, 'leveled')); // 試合の記録の形は変えない
  assert.deepEqual(checkSuccess(yes.state), []);
  assert.deepEqual(deserialize(serialize(yes.state)), yes.state);
  assert.deepEqual(weekFeel(s.hero, yes.state.hero, yes.week.gains, yes.state.clock.day, s.seed, 'cut_in').leveled, [{ id: 'cut_in', lv: lv + 1 }]);
}
// 書き出し → 読み込みで残る
const kept = structuredClone(base);
kept.hero.traitLv = { cut_in: 2 }; kept.hero.lvGauge = { cut_in: 40, one_touch: 7 };
const file = await readSuccessFile(await exportSuccess(kept));
assert.deepEqual([file.hero.traitLv, file.hero.lvGauge], [kept.hero.traitLv, kept.hero.lvGauge]);
// 不正な値は検査で落ちる
for (const bad of [{ traitLv: { clutch: 2 } }, { traitLv: { cut_in: 4 } }, { traitLv: { cut_in: 1 } }, { lvGauge: { clutch: 3 } },
  { lvGauge: { cut_in: 0 } }, { lvGauge: { cut_in: 101 } }, { traitLv: { cut_in: 3 }, lvGauge: { cut_in: 1 } }])
  assert.ok(checkSuccess({ ...base, hero: { ...base.hero, ...bad } }).length > 0, JSON.stringify(bad));

// 入力の加点: Lv1 は今までと同じ値。Lv2 は主+1、Lv3 は主+2・副+1。上限20。保存の能力は変えない
const p = structuredClone(base.hero), pos = p.play.mainPosition;
const plain = engineAbilities(p, pos).map((v) => Math.min(20, Math.round(v * 1000) / 1000));
assert.deepEqual(matchAbilities(p, pos), plain);
const diff = (q) => matchAbilities(q, pos).map((v, i) => Math.round((v - plain[i]) * 1000) / 1000).map((v, i) => [i, v]).filter(([, v]) => v);
p.traitLv = { cut_in: 2 };
assert.deepEqual(diff(p), [[AB.DRI, 1]]);
p.traitLv = { cut_in: 3 };
assert.deepEqual(diff(p), [[AB.DRI, 2], [AB.AGI, 1]].sort((a, b) => a[0] - b[0]));
assert.deepEqual(p.play.ab, base.hero.play.ab);
p.play.ab[AB.DRI] = 200;
assert.equal(matchAbilities(p, pos)[AB.DRI], 20);
// 主人公以外は加点しない
assert.deepEqual(matchAbilities({ ...p, id: 'x' }, pos), engineAbilities(p, pos).map((v) => Math.min(20, Math.round(v * 1000) / 1000)));

// 試合の入力: Lv だけが違うと、主人公の能力だけが変わる（固定の種）
const lv3 = structuredClone(base);
lv3.hero.traitLv = { cut_in: 3, one_touch: 3, long_shot: 3 };
const a = prepareMatch(base).input, b = structuredClone(prepareMatch(lv3).input);
let changed = 0;
for (const k of [0, 1]) for (const key of ['players', 'bench']) b.teams[k][key].forEach((q, i) => {
  if (q.id !== base.hero.id) return;
  assert.ok(q.ab.some((v, j) => v !== a.teams[k][key][i].ab[j]));
  q.ab = a.teams[k][key][i].ab; changed++;
});
assert.equal(changed, 1);
assert.deepEqual(a, b);
console.log('OK サクセスの特性レベル制 L1');

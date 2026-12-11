// サクセスのひらめき（B71 PR2）: 10回目は必ず発生・任意項目が無いセーブは0回・書き出しと読み込みで回数が残る・読み直しで引き直せない。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSuccess, joinClub, setCampFocus, setTraining, advanceCamp } from '../success/state.js';
import { sparkHit } from '../success/practice.js';
import { practiced } from '../success/week.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { SPARK, VERSION } from '../success/consts.js';
import { skipCamp } from './successJoin.js';
import { ARC } from '../arc.js';

// 無発生は最長でも pity-1 回。間隔はスイッチ off で 1800（約4.82回に1回）、on で 1600（約5.15回に1回。B79-A5a）
const sparkStats = () => {
  let longest = 0, hits = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let miss = 0;
    for (let n = 1; n <= 200; n++) {
      if (sparkHit(seed, n)) { miss = 0; hits++; } else longest = Math.max(longest, ++miss);
    }
  }
  return { longest, gap: 200 * 200 / hits };
};
for (const [on, gap] of [[false, 4.82], [true, 5.15]]) {
  const was = ARC.enabled; ARC.enabled = on;
  try {
    const r = sparkStats();
    assert.equal(r.longest, SPARK.pity - 1);
    assert.ok(Math.abs(r.gap - gap) < 0.15, `発生の間隔（スイッチ ${on ? 'on' : 'off'}） ${r.gap}`);
  } finally { ARC.enabled = was; }
}

const joined = () => { const s = newSuccess(3); return joinClub(s, s.offers[0].id); };
const camp = () => setTraining(setCampFocus(joined(), 'trait'), { scene: 'cut_in' });
// 項目が無いセーブ（今のセーブ）は読めて、0回から数える
const old = deserialize(serialize(camp()));
assert.equal(old.version, VERSION);
assert.ok(!Object.hasOwn(old.hero, 'traitDrills'));
assert.deepEqual(checkSuccess(old), []);
const one = advanceCamp(old).state;
assert.equal(one.hero.traitDrills, 1);
assert.deepEqual(checkSuccess(one), []);
for (const bad of [-1, 1.5, '3']) assert.ok(checkSuccess({ ...one, hero: { ...one.hero, traitDrills: bad } }).length > 0);

// 書き出し → 読み込みで回数が保たれる
const season = setTraining(skipCamp(joined()), { scene: 'cut_in' });
season.hero.traitDrills = 7;
const file = await readSuccessFile(await exportSuccess(season));
assert.equal(file.hero.traitDrills, 7);

// 読み直して進めても同じ。別の特性に変えても、強度を変えても、その回の当たり外れは同じ（練習ぶんだけ進める practiced で見る）
const week = (s, plan) => practiced(setTraining(s, plan));
let checked = 0, lucky = 0;
for (let n = 0; n < 40; n++) {
  const s = structuredClone(season);
  s.hero.traitDrills = n; s.hero.play.cond.injury = null; s.hero.gauge = {};
  const a = week(s, { scene: 'cut_in' }), b = week(deserialize(serialize(s)), { scene: 'cut_in' });
  assert.deepEqual([a.hero.gauge, a.hero.traitDrills], [b.hero.gauge, b.hero.traitDrills]);
  for (const plan of [{ scene: 'cut_in' }, { scene: 'one_touch' }, { scene: 'cut_in', intensity: 'light' }]) {
    const c = week(s, plan);
    if (c.hero.traitDrills !== n + 1) continue; // 怪我で1日も練習できなかった週は数えない
    assert.equal(c.hero.gauge[plan.scene] ?? 0, sparkHit(s.seed, n + 1) ? SPARK.mult : 0, `回 ${n + 1} ${plan.scene}`);
    checked++; if (c.hero.gauge[plan.scene]) lucky++;
  }
}
assert.ok(checked > 90 && lucky > 0 && lucky < checked, `確認 ${checked} 当たり ${lucky}`);
console.log('OK successSpark: 必ず発生・旧セーブは0回・書き出し/読み込み・読み直しで引き直せない');

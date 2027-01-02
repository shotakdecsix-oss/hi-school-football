// 成長の月ごとの記録（B94）。無いセーブが読める・書き出して読み込むと残る・結果が変わらない・保存の増え方。
import assert from 'node:assert/strict';
import { newSuccess, joinClub, setCampFocus, setTraining, advanceCamp, advanceWeek } from '../success/state.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { growthSeries } from '../../ui/successGrowth.js';
import { connectedSegments } from '../../ui/growthChart.js';
import { NAB } from '../../engine/abil.js';

// 3週のキャンプを進める。strip: 毎週、記録を消してから進める
function camp(strip) {
  let s = newSuccess(3); s = joinClub(s, s.offers[0].id); s = setCampFocus(s, 'tech');
  for (let i = 0; i < 3; i++) {
    if (strip) delete s.growth;
    s = advanceCamp(setTraining(s, { scene: 'cut_in' })).state;
  }
  return s;
}
const kept = camp(false), stripped = camp(true);
assert.equal(kept.growth.length, 1); // 3週とも2月なので1行（上書き）
assert.deepEqual(kept.growth[0].slice(0, 2), [1, 2]);
assert.deepEqual(kept.growth[0].slice(4), kept.hero.play.ab);
const rest = ({ growth, ...s }) => s;
assert.deepEqual(rest(kept), rest(stripped)); // 記録の有無で、結果は変わらない

// 項目が無いセーブ（版は7のまま）は読め、次の週から記録が始まる。過去は作らない
const old = deserialize(serialize(rest(kept)));
assert.equal(old.growth, undefined);
assert.equal(old.version, 8); // B79-A5a で版8
// 書き出し→読み込みで残る
assert.deepEqual((await readSuccessFile(await exportSuccess(kept))).growth, kept.growth);
// 開幕の週（簡易でない場合はエンジンを回す）を1節進めると、同じ2月の行のまま
const week = advanceWeek(setTraining(old, { scene: 'cut_in' })).state;
assert.deepEqual(week.growth.map((r) => r.slice(0, 2)), [[1, 2]]);
// 壊れた記録は拒否する
assert.ok(checkSuccess({ ...kept, growth: [[1, 2, 18]] }).length > 0);
assert.ok(checkSuccess({ ...kept, growth: [...kept.growth, ...kept.growth] }).length > 0);
// 現役の最長（18〜38歳の21季 × 12か月）でも 100KB 未満
const full = Array.from({ length: 21 * 12 }, () => [21, 12, 38, 199.9, ...Array(NAB).fill(200)]);
const bytes = JSON.stringify(full).length;
assert.ok(bytes < 100000, `${bytes}`);
// グラフ: 記録が無い季は history の季末の値（総合力だけ）。クラブが変わった季に印
const view = { hero: kept.hero, season: 3, club: { name: 'B' }, growth: [[3, 2, 20, 100, ...kept.hero.play.ab]],
  history: [{ season: 1, age: 18, club: 'A', ovr: 90 }, { season: 2, age: 19, club: 'A', ovr: 95 }] };
const g = growthSeries(view);
assert.deepEqual([g.past.map((p) => p.v), g.months.map((p) => p.v), g.moves], [[9, 9.5], [10], [{ season: 3, from: 'A', to: 'B' }]]);
assert.equal(growthSeries(view, 0).past.length, 0);
assert.deepEqual(connectedSegments([{x:1},{x:2},{x:4},{x:5}], (a,b)=>b.x-a.x===1).map(s=>s.map(p=>p.x)), [[1,2],[4,5]]);
assert.deepEqual(connectedSegments([], (a,b)=>true), []);
console.log(`OK successGrowth: 月の記録・旧セーブ・書き出し・結果不変（最長の増え方 ${Math.round(bytes / 1000)}KB）`);

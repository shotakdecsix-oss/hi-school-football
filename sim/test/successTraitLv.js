// サクセスの特性のレベル（B41 第2段）: レベルが上がる・3/3 でも習得済みは数える・未習得は上限のまま・古いセーブ・書き出し→読み込み・加点と上限20・習得の速さ。最後の1本だけ実試合。
import assert from 'node:assert/strict';
import { AB } from '../../engine/abil.js';
import { newSuccess, joinClub, setTraining, advanceCamp, setCampFocus, advanceWeek } from '../success/state.js';
import { addGauge, drillTrait, sparkHit } from '../success/practice.js';
import { finishCampWeek, practiced } from '../success/week.js';
import { matchAbilities, inputPlayer } from '../success/matchInput.js';
import { engineAbilities } from '../friendly.js';
import { checkSuccess } from '../success/check.js';
import { serialize, deserialize } from '../success/save.js';
import { exportSuccess, readSuccessFile } from '../success/file.js';
import { LV_GAUGE, LV_MAX, GAUGE_MAX, SPARK, VERSION } from '../success/consts.js';
import { TRAIT_TIERS } from '../../data/traitTiers.js';
import { SCENES } from '../success/scenes.js';
import { skipCamp } from './successJoin.js';

// 表は特性系の場面とそろっている
assert.deepEqual(Object.keys(TRAIT_TIERS).sort(), Object.values(SCENES).filter((x) => x.kind === 'trait').map((x) => x.id).sort());
assert.ok(Object.values(TRAIT_TIERS).every((t) => Object.hasOwn(AB, t.main) && Object.hasOwn(AB, t.sub)));

const s0 = newSuccess(3), base = skipCamp(joinClub(s0, s0.offers[0].id));
const three = () => { const s = structuredClone(base); s.hero.play.traits = ['cut_in', 'long_shot', 'one_touch']; s.hero.gauge = {}; s.hero.play.cond.injury = null; return s; };

// 古いセーブ（2項目なし）はそのまま通り、全部 Lv1
const old = three();
assert.equal(VERSION, 8); // B79-A5a で版8
assert.deepEqual(checkSuccess(old), []);
assert.deepEqual(matchAbilities(old.hero, 'CM'), engineAbilities(old.hero, 'CM').map((v) => Math.min(20, Math.round(v * 1000) / 1000)));

// 3/3: 習得済みは数えてレベルのゲージへ。未習得は上限のまま
const hero = three().hero;
addGauge(hero, 'clutch', 5);
drillTrait(hero, 1, 'clutch', 3);
assert.deepEqual([hero.gauge, hero.lvGauge, hero.traitDrills], [{}, undefined, undefined]);
addGauge(hero, 'cut_in', 2);
let n = 0; while (!sparkHit(1, ++n)); // 最初に当たる回
for (let i = 0; i < n; i++) drillTrait(hero, 1, 'cut_in', 1);
assert.deepEqual([hero.traitDrills, hero.lvGauge], [n, { cut_in: 2 + SPARK.mult }]);
addGauge(hero, 'cut_in', 9999);
assert.equal(hero.lvGauge.cut_in, LV_GAUGE[0]);

// 満タンで Lv が上がり、ゲージは 0。Lv3 のあとは入らず、回数にも数えない
let s = three();
for (let lv = 1; lv < LV_MAX; lv++) {
  s.hero.lvGauge = { cut_in: LV_GAUGE[lv - 1] };
  assert.deepEqual(checkSuccess(s), []);
  const w = structuredClone(s), out = finishCampWeek(Object.assign(w, { hero: { ...w.hero, points: w.hero.bank.map(() => 0) } }));
  assert.deepEqual(out.leveled, [{ id: 'cut_in', lv: lv + 1 }]);
  assert.deepEqual([w.hero.traitLv.cut_in, w.hero.lvGauge.cut_in], [lv + 1, undefined]);
  s = w; delete s.hero.points;
}
addGauge(s.hero, 'cut_in', 5); drillTrait(s.hero, 1, 'cut_in', 5);
assert.deepEqual([s.hero.lvGauge, s.hero.traitDrills], [{}, undefined]);

// キャンプの週でも上がる（重点=特性の上乗せはひらめいた週に入る）
let camp = joinClub(s0, s0.offers[0].id);
camp.hero.play.traits = ['cut_in']; camp.hero.lvGauge = { cut_in: LV_GAUGE[0] };
const adv = advanceCamp(setTraining(setCampFocus(camp, 'trait'), { scene: 'cut_in', intensity: 'normal' }));
assert.deepEqual(adv.week.leveled, [{ id: 'cut_in', lv: 2 }]);
assert.deepEqual(checkSuccess(adv.state), []);

// 書き出し→読み込みで残る。不正な値は弾く
const keep = three(); keep.hero.traitLv = { cut_in: 2, long_shot: 3 }; keep.hero.lvGauge = { cut_in: 40, one_touch: 5 };
assert.deepEqual(checkSuccess(keep), []);
for (const back of [deserialize(serialize(keep)), await readSuccessFile(await exportSuccess(keep))]) {
  const h = (back.state ?? back).hero;
  assert.deepEqual([h.traitLv, h.lvGauge], [keep.hero.traitLv, keep.hero.lvGauge]);
}
for (const bad of [{ traitLv: { clutch: 2 } }, { traitLv: { cut_in: 1 } }, { traitLv: { cut_in: 4 } }, { lvGauge: { clutch: 5 } },
  { lvGauge: { cut_in: LV_GAUGE[0] + 1 } }, { lvGauge: { cut_in: 0 } }, { traitLv: { cut_in: LV_MAX }, lvGauge: { cut_in: 5 } }]) {
  const x = three(); Object.assign(x.hero, bad);
  assert.notDeepEqual(checkSuccess(x), [], JSON.stringify(bad));
}

// 加点: Lv2 主+1、Lv3 主+2・副+1。上限20。保存の能力は変えない。主人公だけ
const h = three().hero;
h.play.ab = h.play.ab.map(() => 100);
const plain = engineAbilities(h, 'CM'), ab0 = [...h.play.ab];
const round = (v) => Math.round(v * 1000) / 1000;
h.traitLv = { cut_in: 2, long_shot: 3 };
const got = inputPlayer(h, 'CM').ab;
assert.equal(got[AB.DRI], round(plain[AB.DRI] + 1));
assert.equal(got[AB.AGI], round(plain[AB.AGI]));
assert.equal(got[AB.SHT], round(plain[AB.SHT] + 2));
assert.equal(got[AB.CMP], round(plain[AB.CMP] + 1));
assert.deepEqual(h.play.ab, ab0);
assert.equal(matchAbilities({ ...h, id: 'other' }, 'CM')[AB.DRI], round(plain[AB.DRI]));
h.play.ab = h.play.ab.map(() => 200); h.play.pos.CM = 20; h.play.cond.form = 3; h.play.cond.fatigue = 0;
assert.ok(inputPlayer(h, 'CM').ab.every((v) => v <= 20));
assert.equal(inputPlayer(h, 'CM').ab[AB.SHT], 20);

// 習得の速さは不変: 未習得の特性の練習は、レベルの有無に関係なく同じゲージになる
const a = three(), b = three();
for (const x of [a, b]) { x.hero.play.traits = ['cut_in']; x.hero.gauge = { clutch: GAUGE_MAX - 50 }; x.hero.traitDrills = 4; }
b.hero.traitLv = { cut_in: LV_MAX };
const plan = { scene: 'clutch', intensity: 'normal' };
const pa = practiced(setTraining(a, plan)).hero, pb = practiced(setTraining(b, plan)).hero;
assert.deepEqual([pa.gauge, pa.traitDrills, pa.lvGauge], [pb.gauge, pb.traitDrills, undefined]);

// リーグ戦の週: 戻り値の report に leveled が出て、保存する記録には入れない（実試合を1本回す）
const league = three(); league.hero.lvGauge = { cut_in: LV_GAUGE[0] };
const wk = advanceWeek(setTraining(league, { scene: 'cut_in', intensity: 'normal' }));
assert.deepEqual(wk.report.leveled, [{ id: 'cut_in', lv: 2 }]);
assert.equal(wk.state.matches.at(-1).report.leveled, undefined);
assert.deepEqual(checkSuccess(wk.state), []);

// 回帰（サクセス 試合後クラッシュ修正）: レベルが上がらない週の戻り値は report.leveled が undefined。UI（successApp.js complete）と同じ (leveled ?? []).map で落ちない
const flat = three();
const wk2 = advanceWeek(setTraining(flat, { scene: 'cut_in', intensity: 'normal' }));
assert.equal(wk2.report.leveled, undefined);
assert.deepEqual((wk2.report.leveled ?? []).map((entry) => ({ ...entry, when: '第1節' })), []);
assert.ok(Array.isArray(wk2.report.learned) && Array.isArray(wk2.report.gains));
assert.deepEqual(checkSuccess(wk2.state), []);

console.log('success trait levels OK');

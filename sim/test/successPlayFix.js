// サクセス「線を引いてプレー」の実プレー不具合（2026-12-31）の再発防止。画面の worker をそのまま動かす。
import assert from 'node:assert/strict';
import { newSuccess } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { prepareMatch } from '../success/match.js';
import { aimPlan } from '../../engine/decide.js';
import { aimOfLine } from '../../ui/drawShot.js';
import { shotCellPoints } from '../../ui/successChoice.js';
import { HL, GOAL_H } from '../../engine/consts.js';
import { calculateToMinute } from '../../ui/matchCalculation.js';
import { seedWhere } from './seedSearch.js';

const sent = [], self0 = globalThis.self;
globalThis.self = { postMessage: (m) => sent.push(m) };
await import('../../ui/successWorker.js');
let id = 0;
const call = (type, args = {}) => {
  self.onmessage({ data: { id: ++id, type, ...args } });
  const r = sent.at(-1); assert.equal(r.id, id); if (r.error) throw new Error(r.error); return r.value;
};

// 1: フル＋プレーする: 選んだ直後の watch（先読み）が snapshot の例外にならず、試合が続く
// 2: 前半終了・試合終了の演出が読む shots が worker の戻り値にある
{
  const joined = (sd) => { const s = newSuccess(sd); return joinClub(s, s.offers[0].id); };
  const stops = (p) => { if (p.status !== 'start') return false; call('live', { prepared: p }); return !!call('advance', { until: Infinity }).choice; };
  const seed = seedWhere(7, (sd) => stops(prepareMatch(joined(sd))), { max: 60, label: '決定的場面' });
  const prepared = prepareMatch(joined(seed));
  let v = call('live', { prepared }), picks = 0, halves = 0;
  while (!v.finished) {
    v = call('watch', { speed: 60, until: v.frame.t + 1200 });
    assert.equal(v.shots?.length, 2, 'shots が無いと前半終了・試合終了で落ちる');
    if (v.choice) {
      const c = ['pass', 'dribble', 'shot'].find((k) => v.choice.cands[k]) ?? 'auto', t = v.frame.t;
      call('choose', { choice: c }); picks++;
      v = call('watch', { speed: 1, until: t + 1200 });
      assert.ok(v.frame.t > t, '選んだあと試合が進む');
    }
    halves = Math.max(halves, v.frame.half);
  }
  assert.ok(picks > 0 && halves >= 2);
  assert.equal(call('result').score.length, 2);
  console.log('OK successPlayFix: フルで選んで最後まで進む・shots がある');
}
// 4: プレーするのまま「指定分まで計算」（後半の分）: 前半の決定的場面（守備を含む）で止まる。「試合の区間を進められませんでした」にしない
{
  const joined = (sd) => { const s = newSuccess(sd); return joinClub(s, s.offers[0].id); };
  const advance = async (opts) => call('advance', { ...opts, trail: 0 });
  // 攻撃の場面はおまかせで通し、最初の守備の場面まで指定分の計算を繰り返す
  const toDefense = async (prepared) => {
    let v = call('live', { prepared });
    const minute = v.input.rules.half + 5;
    for (let i = 0; i < 40 && !v.finished && v.frame.half === 1; i++) {
      v = await calculateToMinute(v, v.input.rules, minute, advance);
      if (v.defense) return v;
      if (!v.choice) break;
      call('choose', { choice: 'auto' });
    }
    return null;
  };
  let hit = null;
  for (let sd = 1; sd <= 60 && !hit; sd++) {
    const prepared = prepareMatch(joined(sd));
    if (prepared.status === 'start') hit = await toDefense(prepared);
  }
  assert.ok(hit, '前半の守備の場面が出る種が無い');
  assert.equal(hit.frame.half, 1);
  console.log('OK successPlayFix: 指定分まで計算が守備の場面で止まる');
}
globalThis.self = self0;
// 3: 線を引いた側の隅を狙う（engine の aimPlan の向きと同じ）。攻める向きが左右どちらでも
for (const gs of [1, -1]) for (const y of [-3, 3]) for (const h of [0.5, 2]) {
  const aim = aimOfLine(y, h, gs);
  const p = aimPlan({ x: gs * 40, y: 0, dir: gs, sht: 12, fin: 0, press: 0, oE: 1, hi: false, kr: 1, wd: null }, aim, 0);
  assert.equal(Math.sign(p.ay), Math.sign(y), `gs=${gs} y=${y}`);
  assert.equal(aim >= 3, h > 1.22);
}
console.log('OK successPlayFix: シュートは線を引いた側へ狙う');

// 4: 光る升の中心と実際に決まる狙いが一致する（前後半・2D/3D）。
for (const gs of [1, -1]) for (const is3d of [true, false]) for (let aim = 0; aim < 6; aim++) {
  const corners = shotCellPoints(aim, gs, is3d), mean = k => corners.reduce((n, p) => n + p[k], 0) / corners.length;
  const h = is3d ? mean(2) : (mean(0) - gs * HL) * gs > 1 ? GOAL_H * 0.75 : GOAL_H * 0.25;
  assert.equal(aimOfLine(mean(1), h, gs), aim, `gs=${gs} is3d=${is3d} aim=${aim}`);
}
console.log('OK successPlayFix: 狙いの升の表示と選択は前後半・2D/3Dで一致');

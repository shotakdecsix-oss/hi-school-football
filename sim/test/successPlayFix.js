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
  const first = call('result').replay.input.changes.find((c) => c.type === 'choice' && c.choice !== 'auto');
  const got = call('choiceOutcome', { t: first.t });
  assert.ok([1, 0, -1].includes(got.out) && typeof got.fact.saved === 'boolean' && got.fact.sot !== undefined);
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

// 5: 選んだ向きの名前は画面の左右と同じ（前後半・2D/3D）。画面の右は y×攻める向き が正の側（3D はカメラが攻める向き、2D は真上から）
{
  const { SHOT_CELLS, DRIBBLE_DIRS, choiceResultText } = await import('../../ui/successChoice.js');
  const { dribbleFromLine, fitPassCam, inCam, orbitCam, passFromLine } = await import('../../ui/drawShot.js');
  const name = (aim) => SHOT_CELLS.find(([i]) => i === aim)[1];
  for (const gs of [1, -1]) {
    assert.equal(name(aimOfLine(-gs * 3, 2, gs)), '左上');
    assert.equal(name(aimOfLine(gs * 3, 2, gs)), '右上');
    assert.equal(name(aimOfLine(-gs * 3, 0.5, gs)), '左下');
    assert.equal(name(aimOfLine(gs * 3, 0.5, gs)), '右下');
    // 向きの番号は engine の CD と同じ（1 = 前で y×gs が正 = 画面の右）。線の座標は右が攻める向き・上が画面の左
    const s = Math.SQRT1_2, cd = [[1, 0], [s, s], [s, -s], [0, 1], [0, -1], [-s, s], [-s, -s]];
    const dirs = cd.map(([x, y], aim) => ({ aim, x: x * 10, y: -y * 10 }));
    const pick = (x, right) => DRIBBLE_DIRS[dribbleFromLine({ x: 0, y: 0 }, { x, y: -right }, dirs).aim];
    assert.equal(pick(8, 8), '前右');
    assert.equal(pick(8, -8), '前左');
    assert.equal(pick(0, 8), '右');
    assert.equal(pick(-8, -8), '後左');
  }
  console.log('OK successPlayFix: 狙い・向きの名前は画面の左右と同じ');

  // 6: 結果の言葉は事実を書く（採点の値は使わない）
  assert.equal(choiceResultText({ out: 1, fact: { sot: 1, saved: true } }), '枠内！ GKが止めた');
  assert.equal(choiceResultText({ out: 1, fact: { sot: 1 } }), '枠内！');
  assert.equal(choiceResultText({ out: 1, fact: { goals: 1, sot: 1 } }), 'ゴール！');
  assert.equal(choiceResultText({ out: 1, fact: { pasOk: 1 } }), '成功！');
  assert.equal(choiceResultText({ out: -1, fact: {} }), '失敗…');

  // 7: 何もない芝は選ばない。画面の外の味方が2人以上なら視点を引いて入れる
  const mates = [{ to: 5, x: 0, y: 0, kinds: [{ kind: 'foot', p: 0.8 }, { kind: 'space', p: 0.5 }] }];
  assert.equal(passFromLine({ x: 20, y: 0 }, mates, false), null);
  assert.equal(passFromLine({ x: 0, y: 14 }, mates, false), null);
  assert.equal(passFromLine({ x: 12, y: 0 }, mates, false).kind, 'space');
  const hero = { x: 0, y: 0 }, view = { yaw: 0, pitch: 0.6, dist: 22 }, far = [{ x: 5, y: 30 }, { x: 5, y: -30 }];
  const next = fitPassCam(hero, view, far, 2);
  assert.ok(far.every((t) => !inCam(orbitCam(hero, view), t.x, t.y, 2)));
  assert.ok(far.every((t) => inCam(orbitCam(hero, next), t.x, t.y, 2)) && inCam(orbitCam(hero, next), 0, 0, 2));
  assert.equal(fitPassCam(hero, view, [far[0], { x: 10, y: 0 }], 2), view);
  console.log('OK successPlayFix: 何もない芝は選ばない・パスの候補が入る視点・結果の言葉');
}

// 8: 本人のシュートを相手 GK が止めたかは記録から読む
{
  const { keeperSaved } = await import('../success/match.js');
  const { EVENT } = await import('../matchSession.js');
  const shot = (t, k, p) => [t, EVENT.SHOT, k, p], save = (t, k) => [t, EVENT.SAVE, k, 0];
  assert.equal(keeperSaved([shot(10, 0, 9), save(20, 1)], 9, 0, 160), true);
  assert.equal(keeperSaved([shot(10, 0, 8), save(20, 1)], 9, 0, 160), false); // 味方のシュート
  assert.equal(keeperSaved([shot(10, 0, 9), shot(15, 0, 8), save(20, 1)], 9, 0, 160), false);
  assert.equal(keeperSaved([shot(10, 0, 9), save(200, 1)], 9, 0, 160), false);
  console.log('OK successPlayFix: GK のセーブを記録から読む');
}

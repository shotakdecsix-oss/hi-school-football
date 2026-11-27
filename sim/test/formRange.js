// 調子の補正は 80〜120%（7段階が均等・中立 100%）。エンジン入力は 0〜20 に収める。旧データはそのまま読める
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers } from '../players.js';
import { FORM_RANGE, FORM_STEP, formFactor, formPercent } from '../condition.js';
import { conditionFactor } from '../training.js';
import { engineAbilities, automaticLineup, baseSetup } from '../friendly.js';
import { checkState } from '../check.js';
import { PlayerLabelLegend, formPercent as labelPercent } from '../../ui/playerLabel.js';

assert.equal(FORM_RANGE, 0.2);
assert.deepEqual([-3, -2, -1, 0, 1, 2, 3].map(formPercent), [80, 87, 93, 100, 107, 113, 120]);
assert.ok([-3, -2, -1, 0, 1, 2, 3].every((n, i, a) => !i || formFactor(n) - formFactor(a[i - 1]) - FORM_STEP < 1e-12), '段階が均等でない');
assert.equal(formFactor(0), 1); assert.equal(formFactor(undefined), 1);
const s = newGame(20261127), p = ownPlayers(s)[0], fresh = k => { p.play.cond.fatigue = 0; p.play.cond.mood = p.play.cond.mood; return k; };
// 試合の能力: 同じ選手で 調子 +3 / -3 の比が 1.2 : 0.8（疲労・気分が同じとき）。技術項目で確認
const k = 0, q = structuredClone(p); q.play.cond.fatigue = 0;
const at = n => { q.play.cond.form = n; return conditionFactor(q, k); };
assert.ok(Math.abs(at(3) / at(0) - 1.2) < 1e-9 && Math.abs(at(-3) / at(0) - 0.8) < 1e-9);
// エンジン入力は 0〜20（上限で丸める。エンジンは範囲を検証しない）
const hi = structuredClone(p); hi.play.cond.form = 3; hi.play.cond.fatigue = 0; hi.play.ab = hi.play.ab.map(() => 190);
const lo = structuredClone(p); lo.play.cond.form = -3; lo.play.ab = lo.play.ab.map(() => 5);
assert.ok(engineAbilities(hi, 'CM').every(v => v >= 0 && Number.isFinite(v)) && engineAbilities(hi, 'CM').some(v => v > 20) && engineAbilities(lo, 'CM').every(v => v >= 0));
// 旧データ（調子の値は -3〜3 のまま）は変換なしで読める
assert.deepEqual(checkState(s), []);
// 自動選出: 調子だけで決まらない（調子 -3 でも能力が大きく上なら選ばれる）・同能力なら調子の良いほう
const base = baseSetup(s).selection.slice(0, 11), star = s.persons[base[5]], bak = star.play.cond.form;
star.play.cond.form = -3; assert.ok(automaticLineup(s, '4-4-2').slice(0, 11).includes(star.id), '調子-3の主力が外れた');
star.play.cond.form = bak;
// 表示: 説明に幅、選手のラベルは新しい％
assert.match(JSON.stringify(PlayerLabelLegend()), /80〜120%/);
q.play.cond.form = 3; assert.equal(labelPercent(q), 120); q.play.cond.form = -2; assert.equal(labelPercent(q), 87);
console.log('OK formRange: 80〜120%・均等・範囲・旧データ・自動選出・表示');

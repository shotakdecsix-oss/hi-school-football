// B183: 高校の試合の蓄積疲労は、出場時間×ポジション×スタミナで増える
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { prepareFriendly, completeFriendly, baseSetup, slotPositions } from '../friendly.js';
import { MatchSession } from '../matchSession.js';
import { matchPlayerStats, matchFatigueIncrease, POSITION_LOAD, staminaLoad, STAMINA_REF } from '../training.js';
import { AB } from '../../engine/abil.js';

assert.equal(matchFatigueIncrease(90), 44);
assert.equal(staminaLoad(STAMINA_REF), 1);
assert.ok(staminaLoad(5) > 1 && staminaLoad(12) < 1);
assert.ok(POSITION_LOAD.GK < POSITION_LOAD.CB && POSITION_LOAD.CB < POSITION_LOAD.CM);
const state = newGame(842), session = prepareFriendly(state, baseSetup(state)), match = new MatchSession(session.input);
match.advance(Infinity, {});
const result = match.result(), done = completeFriendly(state, session, result);
const lineup = session.input.teams[0].players, positions = slotPositions(session.input.teams[0].formation, session.input.teams[0].shape);
const stats = matchPlayerStats(session.input, result.events);
lineup.forEach(({ id }, slot) => {
  const before = state.persons[id].play.cond.fatigue, row = stats.get(id);
  if (result.events.some(e => e[1] === 10 || e[1] === 18)) return;
  const want = Math.min(100, before + matchFatigueIncrease(row.ticks / 1200, POSITION_LOAD[positions[slot]] * staminaLoad(state.persons[id].play.ab[AB.STM] / 10)));
  assert.equal(done.persons[id].play.cond.fatigue, want, `${positions[slot]} の蓄積疲労`);
});
const gain = slot => done.persons[lineup[slot].id].play.cond.fatigue - state.persons[lineup[slot].id].play.cond.fatigue;
assert.ok(gain(0) < gain(positions.indexOf('CM')), 'GK は CM より増えない');
console.log('OK B183 蓄積疲労: ポジション×スタミナ', lineup.map((p, i) => `${positions[i]}+${gain(i)}`).join(' '));

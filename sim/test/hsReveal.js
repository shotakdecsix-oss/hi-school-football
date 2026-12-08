// 高校の発表のカード（ui/hsReveal.js）。報告から作るだけで状態を変えないこと。エンジンは回さない。
import assert from 'node:assert/strict';
import { newSeasonState, openState } from '../session.js';
import { revealCards } from '../../ui/hsReveal.js';
import { TRAITS } from '../../data/traits.js';

const s = openState(newSeasonState(5)), [a, b] = s.schools[s.ownSchool].roster, keep = JSON.stringify(s);
const cards = (kind, params) => revealCards(s, { id: 'e1', day: s.clock.day, kind, params });
assert.deepEqual(cards('camp', { players: [a], gains: { [a]: [[0, 15]] } }).map((c) => c.tone), ['gold']);
assert.deepEqual(cards('monthly', { traits: [{ id: a, trait: TRAITS[0].id, day: 1 }] }).map((c) => c.head), [TRAITS[0].name]);
assert.deepEqual(cards('generation', { entrants: [a, b], recruited: [b] }).map((c) => c.tone), ['plain', 'gold']);
assert.equal(cards('alumni', { year: 2026, items: [{ id: a, note: 'gradpro', to: 1, age: 18 }, { id: b, note: 'retire', to: 0, age: 30 }] }).length, 1);
assert.deepEqual([cards('camp', { players: [] }), cards('growth', {}), cards('injury', {})], [[], [], []]);
assert.equal(JSON.stringify(s), keep);
console.log('OK hsReveal: 発表のカード（状態を変えない）');

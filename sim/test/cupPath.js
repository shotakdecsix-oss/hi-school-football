// B168・B196: 大会表の「自校の山」と、日程に出す先の出来事。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { createSeason, seasonCompetitions, resolveOtherMatches, winnerOf } from '../competitions.js';
import { ownPath, hillNodes, ownEntryRound } from '../cupPath.js';
import { seasonMilestones } from '../yearCycle.js';
import { calendar, dayFromDate } from '../clock.js';

const state = createSeason(newGame(20260401));
const cup = () => seasonCompetitions(s).find(c => c.code === 'championship');
let s = structuredClone(state);
const inNode = (node, id) => node.bye === id || [s.matches[node.match]?.home, s.matches[node.match]?.away].includes(id);
let first = ownPath(s, cup());
if (first[0] >= 0) assert.ok(hillNodes(cup(), 0, first[0]).some(n => inNode(n, s.ownSchool)), '自校の山に自校がいる');
else assert.ok(ownEntryRound(s, cup()) > 0, '後の段から登場する');

// 自校の試合を全部勝ち／全部負けにして、大会の終わりまで進める
for (const win of [true, false]) {
  s = structuredClone(state);
  s.clock.day = dayFromDate(2026, 11, 30);
  for (let i = 0; i < 20; i++) {
    for (const m of Object.values(s.matches)) if (!m.res && (m.home === s.ownSchool || m.away === s.ownSchool))
      m.res = (m.home === s.ownSchool) === win ? { h: 1, a: 0, pk: null, et: false } : { h: 0, a: 1, pk: null, et: false };
    resolveOtherMatches(s);
  }
  const comp = cup(), path = ownPath(s, comp);
  comp.bracket.forEach((nodes, r) => {
    const hill = hillNodes(comp, r, path[r]);
    assert.ok(path[r] < 0 ? !hill.length : hill.length > 0 && hill.length <= 8 && hill.includes(nodes[path[r]]));
  });
  if (win) {
    assert.equal(comp.champion, s.ownSchool);
    assert.equal(path.at(-1), 0);
  } else {
    // 敗れた後は勝ち上がった相手を追う（決勝まで山が続く）
    const from = path.findIndex(i => i >= 0);
    assert.ok(from >= 0 && path.slice(from).every(i => i >= 0));
    assert.notEqual(winnerOf(s.matches[comp.bracket.at(-1)[0].match]), s.ownSchool);
    assert.deepEqual(seasonMilestones(s), [], '敗退後は冬の大会も引退も出さない');
  }
}
console.log('OK cupPath: 自校の山（勝ち進み・敗退後）');

s = structuredClone(state);
const list = seasonMilestones(s), before = JSON.stringify(s);
assert.deepEqual(list.map(x => x.id), ['retirement', 'national']);
assert.deepEqual(calendar(list[1].day), calendar(dayFromDate(2026, 12, 29)));
assert.ok(list[0].note.includes('1/11') && list[1].label.includes('1/11'));
seasonMilestones(s);
assert.equal(JSON.stringify(s), before, '状態を変えない');
console.log('OK cupPath: 冬の大会と引退の予定');

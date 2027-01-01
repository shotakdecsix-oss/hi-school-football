// B236: 観戦で動きの少ない時間を飛ばす。見方（観戦・ハイライト・結果だけ・全部見る）で試合の結果が変わらないこと、見せる所の選び方。
import assert from 'node:assert/strict';
import { sampleInput } from '../../engine/sample.js';
import { RULES } from '../../data/rules.js';
import { MatchSession, EVENT } from '../matchSession.js';
import { MatchPlayback } from '../matchPlayback.js';
import { calculateToMinute } from '../../ui/matchCalculation.js';
import { CHANCE_XG } from '../matchReview.js';

const mk = (seed, rules) => {
  const i = sampleInput(seed, { rules });
  for (const team of i.teams) { team.bench = team.bench.slice(0, 7); [...team.players, ...team.bench].forEach((p, n) => Object.assign(p, { name: p.id, no: n + 1 })); }
  return new MatchSession(i, { day: 0 });
};
const finish = s => { const v = s.result(); return { score: v.frame.score, check: v.check, log: JSON.stringify(v.events), input: JSON.stringify(v.input) }; };

for (const [seed, rules] of [[100001, RULES.sensyuken], [100002, RULES.interhigh]]) {
  // 結果だけ（画面と同じ経路。自動交代なし）
  const r = mk(seed, rules);
  await calculateToMinute(r.view(), rules, null, async ({ until, stops }) => r.advance(until, stops));
  const ref = finish(r);
  // 観戦（飛ばす）。画面と同じ要求を最後まで
  const s = mk(seed, rules), p = new MatchPlayback(s), seen = new Set();
  let v, calls = 0, jumps = 0, last = 0;
  do {
    v = p.advance({ speed: 5, chanceSpeed: 2, stops: {}, trail: 16, observe: true, skip: true });
    calls++;
    assert.ok(v.frame.t > last || v.finished, '止まらない'); 
    if (v.skipped) jumps++;
    else for (let t = last + 1; t <= v.frame.t; t++) seen.add(t);
    last = v.frame.t;
  } while (!v.finished && calls < 40000);
  assert.deepEqual(finish(s), ref, `観戦でも同じ（seed ${seed}）`);
  for (const e of JSON.parse(ref.log)) if (e[1] === EVENT.GOAL || e[1] === EVENT.SHOT && e[4] >= CHANCE_XG) {
    for (let t = e[0] - 60; t <= e[0]; t++) if (t > 0) assert.ok(seen.has(t), `得点・決定機の3秒前からは飛ばさない（seed ${seed} tick ${e[0]}）`);
  }
  const minutes = calls * .05 / 60; // 1回 50ms。v72: 8試合の平均 10.9→12.7分（最長 15.7）
  assert.ok(jumps > 0 && minutes > 6 && minutes < 17, `観戦の長さの目安 ${minutes.toFixed(1)}分`);
  // 自動追従を切った観戦（advance）でも、ハイライトでも同じ
  const a = mk(seed, rules), pa = new MatchPlayback(a);
  for (let n = 0; n < 40000; n++) { v = pa.advance({ until: a.match.t + 5, stops: {}, skip: true }); if (v.finished) break; }
  assert.deepEqual(finish(a), ref, 'チャンス低速なし');
  const h = mk(seed, rules), ph = new MatchPlayback(h);
  for (let n = 0; n < 40000; n++) { v = ph.advance({ highlight: true, stops: {}, observe: true }); if (v.finished) break; }
  assert.deepEqual(finish(h), ref, 'ハイライト');
  console.log(`seed ${seed}: 観戦 約${minutes.toFixed(1)}分・飛ばし ${jumps}回`);
}

// 途中で指示を変えても、記録の通し再生と同じ
{
  const rules = RULES.interhigh, s = mk(100003, rules), p = new MatchPlayback(s);
  let v, n = 0;
  do {
    v = p.advance({ speed: 5, chanceSpeed: 2, stops: {}, skip: true });
    if (++n === 300) p.intervene('tactics', { tactics: { line: 1 } });
    if (n === 600) p.intervene('sub', { slot: 9, bench: 2 });
  } while (!v.finished && n < 40000);
  const got = finish(s), re = new MatchSession(JSON.parse(got.input), { day: 0 });
  re.advance(Infinity);
  assert.equal(re.result().check, got.check, '記録の再生と一致');
}
console.log('watchSkip OK');

// B79-A5b 続きもの（サクセス）の画面の表示データ（ui/successArc.js の純関数）。スイッチは試験の中だけ on。
import assert from 'node:assert/strict';
import { newSuccess, advanceWeek, prepareMatch, talkOffer, answerTalk, arcOffer, answerArc } from '../success/state.js';
import { joinClub } from './successJoin.js';
import { sweepHeroArc } from '../success/arc.js';
import { ARC, ARC_TYPES, arcChoices } from '../arc.js';
import { ARC_LINES } from '../../data/arcLines.js';
import { TALK, ARC_SX } from '../success/consts.js';
import { ENGINE_VERSION } from '../../engine/consts.js';
import { sxArcView, sxArcResultView, sxArcCut, SX_ARC_TITLES } from '../../ui/successArc.js';

let passed = 0;
const test = (name, fn) => { fn(); console.log(`OK successArcUi: ${name}`); passed++; };
const on = (fn) => { const a = ARC.enabled, t = TALK.chance; ARC.enabled = true; TALK.chance = 100; try { return fn(); } finally { ARC.enabled = a; TALK.chance = t; } };
function week(s) {
  const p = prepareMatch(s);
  return advanceWeek(s, { season: p.season, round: p.round, plan: p.plan, score: [1, 1], hero: { status: 'start', min: 90, stats: null, cues: [] },
    replay: { engine: ENGINE_VERSION, check: 'quick', input: p.input, events: [] } }).state;
}
function base() {
  let s = newSuccess(5); s = joinClub(s, s.offers.at(-1).id);
  while (s.round < 8) s = week(s);
  s.hero.play.ab = s.hero.play.ab.map(() => 200);
  s.hero.play.development.ceiling = s.hero.play.development.ceiling.map((c) => Math.max(c, 200)); s.hero.pot = Math.max(s.hero.pot, 200);
  Object.assign(s.hero.play.cond, { fatigue: 0, concerns: { playingTime: 0, workload: 0, missedWeeks: 0 } });
  s.hero.contract.until = s.season + 5;
  for (const m of s.matches) m.report.rating = null;
  return s;
}
const B = base();
const untilDue = (s) => { for (let i = 0; i < 12 && !arcOffer(s); i++) { s = week(s); s.hero.play.cond.concerns.playingTime = 0; } return s; };
const manager = () => { const s = structuredClone(B); s.hero.play.cond.concerns.playingTime = 40; return untilDue(answerTalk(s, 'challenge').state); };
const rival = () => { const s = structuredClone(B); s.hero.play.ab = s.hero.play.ab.map(() => 1); assert.equal(talkOffer(s).topic, 'rival'); return untilDue(answerTalk(s, 'bond').state); };
const chars = (v) => [v.title, v.partner.name, v.text, ...(v.choices ?? []).map((c) => c.label), v.choiceLabel, v.fit, v.ending].filter(Boolean).join('').length;

test('文面: 監督と・ライバルとの全話・全道・全応じ方に選択肢と結果の文がある（A3 と A1 の応じ方が一致）', () => {
  for (const type of Object.keys(SX_ARC_TITLES)) {
    assert.equal(ARC_TYPES[type].mode, 'success');
    for (let ep = 1; ep <= ARC.episodes; ep++) for (const path of ep === 1 ? ['start'] : ['bold', 'careful']) {
      const scene = ARC_LINES[type].episodes[ep][path];
      assert.ok(scene, `${type} ${ep} ${path}`);
      for (const c of arcChoices(type, ep)) assert.equal(scene.choices[c]?.length, 2, `${type} ${ep} ${path} ${c}`);
      if (ep === ARC.episodes) assert.ok(scene.ending.success && scene.ending.failure);
    }
  }
});

test('スイッチ off: 届く話なし・途切れの知らせなし（画面は従来と同じ）', () => {
  const arcWas = ARC.enabled; ARC.enabled = false; try {
  assert.equal(sxArcView(B, arcOffer(B)), null);
  assert.equal(sxArcCut(B, week(B)), null);
  } finally { ARC.enabled = arcWas; }
});

test('届いた話: 題・話数・相手・導入（監督は standard）・応じ方（あとで は別）・250字以内', () => on(() => {
  for (const s of [manager(), rival()]) {
    const o = arcOffer(s), v = sxArcView(s, o);
    assert.equal(v.title, SX_ARC_TITLES[o.type]); assert.equal(v.ep, 1); assert.equal(v.partner, o.partner);
    assert.deepEqual(v.choices.map((c) => c.id), o.choices.filter((c) => c !== 'later'));
    assert.ok(v.text.length > 0 && !v.text.includes('{'), v.text);
    assert.ok(chars(v) <= 250, `${chars(v)}字`);
    if (o.type === 'manager') assert.equal(v.text, ARC_LINES.manager.episodes[1].start.intro.standard);
  }
}));

test('結果: 1・2話目は次の話の案内、3話目は結末とゲージ（成功・場面あり）／失敗は1行・250字以内', () => on(() => {
  const m = ARC.minChance;
  for (const [min, want] of [[1000, true], [0, null]]) {
    ARC.minChance = min;
    try {
      let s = manager();
      for (let ep = 1; ep <= 3; ep++) {
        const o = arcOffer(s), { state, result } = answerArc(s, 'challenge'), r = sxArcResultView(s, o, 'challenge', result);
        assert.equal(r.final, ep === 3); assert.ok(chars(r) <= 250, `${chars(r)}字`); assert.ok(!r.text.includes('{'));
        if (ep === 3) {
          if (want) { assert.equal(r.ok, true); assert.ok(r.ending); if (result.scene) assert.deepEqual([r.gauge.scene, r.gauge.n], [result.scene, ARC.successGauge]); }
          else if (!result.ok) { assert.equal(r.ok, false); assert.equal(r.gauge, null); }
        }
        s = ep < 3 ? untilDue(state) : state;
      }
    } finally { ARC.minChance = m; }
  }
}));

test('あとで: 結果は終わったときだけ・途切れ（応じずに中断）は1行の知らせ', () => on(() => {
  let s = manager();
  for (let i = 1; i < ARC_SX.laterMax; i++) { const a = answerArc(s, 'later'); assert.equal(a.result.ended, undefined); s = week(a.state); }
  const o = arcOffer(s), end = answerArc(s, 'later'), r = sxArcResultView(s, o, 'later', end.result);
  assert.deepEqual([r.later, r.ended], [true, true]);
  // 週の更新で途切れた
  const t = manager(), cut = structuredClone(t); cut.club.name = 'よそ'; sweepHeroArc(cut);
  assert.equal(sxArcCut(t, cut), '続きもの「監督と」は途切れた。');
  assert.equal(sxArcCut(t, t), null);
  assert.equal(sxArcCut(t, answerArc(t, 'challenge').state), null, '応じて進んだときは出さない');
}));

console.log(`successArcUi: ${passed} 件 OK`);

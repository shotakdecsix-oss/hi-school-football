// B79-A4 続きもの（高校）の表示データ（sim/arcView.js）の試験。
// スイッチを強制オンにして 2種×3話×2道を通しで回し、各話の場面・結果・結末・進行の見え方と、途中の保存→再読込を確かめる。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { checkState } from '../check.js';
import { serialize, deserialize } from '../save.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { ARC, ARC_TYPES, arcStart } from '../arc.js';
import { respondToArc, openArcNotices } from '../arcClub.js';
import { addGenerationNotice } from '../generation.js';
import { arcScene, arcResultView, arcProgress, arcEnding, arcTraitSource, openArcScenes, ARC_TITLES } from '../arcView.js';
import { interruptMode } from '../interrupts.js';

let passed = 0;
const test = (name, fn) => { fn(); console.log(`OK arcView: ${name}`); passed++; };
const withArc = fn => { const prev = { ...ARC }; ARC.enabled = true; try { return fn(); } finally { Object.assign(ARC, prev); } };
const strip = t => t.replace(/\s/g, '');

// 先輩と後輩の組（同じポジション・学年差1〜2）。先輩には渡せる特性を持たせる。
function setup(seed, type) {
  const s = newGame(seed), list = ownPlayers(s);
  let a, b = 'coach';
  if (type === 'mentor') {
    for (const j of list) { const sr = list.find(p => p.grade - j.grade >= 1 && p.grade - j.grade <= 2 && primaryPosition(p) === primaryPosition(j)); if (sr) { a = j.id; b = sr.id; break; } }
  } else a = list[0].id;
  assert.ok(a, '組が見つかる');
  s.club.arcs.run.push(arcStart({ type, a, b, at: s.clock.day }));
  return { s, a, b };
}
const pushNotice = (s, r) => addGenerationNotice(s, 'arc', { type: r.type, a: r.a, b: r.b, ep: r.ep, expires: s.clock.day + ARC.expiresAfter }, false);
const choiceFor = (type, ep, path) => Object.entries(ARC_TYPES[type].choices[ep - 1]).find(([, p]) => p === path)[0];

for (const type of ['mentor', 'wall']) for (const path of ['bold', 'careful']) {
  test(`${ARC_TITLES[type]}・${path}: 3話を通す（場面・結果・進行・結末・保存→再読込）`, () => withArc(() => {
    let { s, a } = setup(41, type);
    for (let ep = 1; ep <= 3; ep++) {
      const run = s.club.arcs.run[0];
      pushNotice(s, run);
      const notice = openArcNotices(s).at(-1), scene = arcScene(s, notice);
      assert.ok(scene, `${ep}話目の場面`); assert.equal(scene.ep, ep);
      assert.equal(scene.path, ep === 1 ? null : path);
      assert.ok(scene.choices.length >= 2); assert.ok(!/\{/.test(scene.text));
      assert.equal(interruptMode(notice), 'popup');
      const prog = arcProgress(s);
      assert.equal(prog.length, 1); assert.equal(prog[0].done, ep - 1); assert.equal(prog[0].notice, notice.id);
      assert.deepEqual(openArcScenes(s).map(e => e.id), [notice.id]);
      // 1画面の文字（見出し・台詞・選択肢）は 250字以内
      const shown = scene.title + scene.text + scene.choices.map(c => c.label).join('') + 'あとで';
      assert.ok(strip(shown).length <= 250, `字数 ${strip(shown).length}`);
      // 途中で保存→再読込しても同じ場面
      const re = deserialize(serialize(s));
      assert.deepEqual(re, s); assert.deepEqual(checkState(re), []);
      assert.equal(arcScene(re, re.inbox.find(e => e.id === notice.id)).text, scene.text);
      const choice = choiceFor(type, ep, path), r = respondToArc(s, notice.id, choice);
      const view = arcResultView(s, notice, choice, r.result);
      assert.ok(view.text && !/\{/.test(view.text));
      assert.equal(view.final, ep === 3);
      s = r.state;
      assert.deepEqual(checkState(s), []);
      if (ep < 3) {
        const p = arcProgress(s)[0];
        assert.equal(p.done, ep); assert.equal(p.notice, null); assert.ok(p.next > s.clock.day);
      } else {
        assert.ok(view.ending && !/\{/.test(view.ending));
        assert.equal(arcProgress(s).length, 0);
        const ending = arcEnding(s, s.inbox.find(e => e.id === notice.id));
        assert.ok(ending, '結末がニュースに出る'); assert.equal(ending.ok, view.ok);
        assert.equal(ending.trait, view.trait);
        if (view.trait) {
          assert.ok(view.reward.includes(view.trait) || view.reward.length > 0);
          assert.match(arcTraitSource(s, a, s.clock.day), type === 'mentor' ? /先輩から/ : /壁を越える/);
        }
        const re2 = deserialize(serialize(s));
        assert.deepEqual(arcEnding(re2, re2.inbox.find(e => e.id === notice.id)), ending);
      }
    }
  }));
}

test('結末は応じたものだけ（1・2話目や期限切れは出ない）', () => withArc(() => {
  const { s } = setup(41, 'wall');
  pushNotice(s, s.club.arcs.run[0]);
  const n = openArcNotices(s)[0];
  assert.equal(arcEnding(s, n), null);
  n.done = true; assert.equal(arcEnding(s, n), null);
}));

test('スイッチ off: 続きものは画面に出ない', () => {
  const arcWas = ARC.enabled; ARC.enabled = false; try {
  const s = newGame(41);
  assert.deepEqual(arcProgress(s), []); assert.deepEqual(openArcScenes(s), []);
  } finally { ARC.enabled = arcWas; }
});

console.log(`arcView: ${passed}件 OK`);

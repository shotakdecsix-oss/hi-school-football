import assert from 'node:assert/strict';
import { ARC_LINES, formatArcLine } from '../../data/arcLines.js';
import { ARC, ARC_PATHS, ARC_TYPES, arcChoices } from '../arc.js';

const display = {
  name: '架空選手表示名見本',
  grade: '1年',
  position: 'センターバック',
  opponent: '架空の対戦校名',
  partner: '架空選手表示名見本',
  trait: '架空の特性表示名見本',
};
const checkKeys = (map, keys, label) =>
  assert.deepEqual(Object.keys(map).sort(), [...keys].sort(), label);
const used = new Map();
const counts = { intro: 0, choice: 0, result: 0, ending: 0, fit: 0, reward: 0 };

function checkLine(line, limit, kind, label) {
  assert.equal(typeof line, 'string', label);
  assert.ok(line && line === line.trim() && !/[\r\n]/.test(line), label);
  for (const [, key] of line.matchAll(/\{([a-z]+)\}/g)) {
    assert.ok(Object.hasOwn(display, key), `${label}: 未定義の差し込み {${key}}`);
    const missing = { ...display };
    delete missing[key];
    assert.equal(formatArcLine(line, missing), null, label);
  }
  const rendered = formatArcLine(line, display);
  assert.equal(typeof rendered, 'string', label);
  assert.doesNotMatch(rendered, /[{}｛｝]/, label);
  assert.ok([...rendered].length <= limit, `${label}: ${limit}字を超過「${rendered}」`);
  const normalized = rendered.normalize('NFKC').replace(/[\s\p{P}]/gu, '');
  assert.ok(!used.has(normalized), `${label}: ${used.get(normalized)} と重複「${rendered}」`);
  used.set(normalized, label);
  counts[kind]++;
}

checkKeys(ARC_LINES, Object.keys(ARC_TYPES), '種類');
const episodes = Array.from({ length: ARC.episodes }, (_, index) => index + 1);
for (const [type, { mode }] of Object.entries(ARC_TYPES)) {
  const script = ARC_LINES[type];
  const roles = mode === 'hs' ? ['a', 'coach'] : ['b', 'a'];
  assert.deepEqual([script.speaker, script.listener], roles, type);
  checkKeys(script, ['speaker', 'listener', 'fit', 'episodes', ...(mode === 'hs' ? ['reward'] : [])], type);
  checkKeys(script.fit, ['good', 'poor'], `${type}/fit`);
  for (const [fit, line] of Object.entries(script.fit)) checkLine(line, 30, 'fit', `${type}/fit/${fit}`);
  if (mode === 'hs') {
    assert.match(script.reward, /\{trait\}/, type);
    checkLine(script.reward, 30, 'reward', `${type}/reward`);
  }
  checkKeys(script.episodes, episodes.map(String), type);
  for (const ep of episodes) {
    const paths = ep === 1 ? ['start'] : ARC_PATHS;
    const last = ep === ARC.episodes;
    checkKeys(script.episodes[ep], paths, `${type}/${ep}`);
    for (const path of paths) {
      const label = `${type}/${ep}/${path}`;
      const scene = script.episodes[ep][path];
      checkKeys(scene, last ? ['intro', 'choices', 'ending'] : ['intro', 'choices'], label);
      checkKeys(scene.intro, type === 'manager' ? ['standard'] : ['polite', 'lively', 'blunt'], label);
      for (const [tone, intro] of Object.entries(scene.intro)) {
        checkLine(intro, 40, 'intro', `${label}/${tone}`);
        assert.ok((intro.match(/[。！？](?=.+)/g) ?? []).length <= 1, label);
      }
      assert.deepEqual(Object.keys(scene.choices), arcChoices(type, ep), label);
      for (const [choice, lines] of Object.entries(scene.choices)) {
        assert.ok(Array.isArray(lines) && lines.length === 2, `${label}/${choice}`);
        checkLine(lines[0], 15, 'choice', `${label}/${choice}/選択肢`);
        checkLine(lines[1], 30, 'result', `${label}/${choice}/結果`);
      }
      if (last) {
        checkKeys(scene.ending, ['success', 'failure'], label);
        for (const [outcome, line] of Object.entries(scene.ending)) {
          checkLine(line, 30, 'ending', `${label}/${outcome}`);
        }
      }
    }
  }
}
console.log(`OK B79 文面 ${used.size}本（導入${counts.intro}・選択肢${counts.choice}・結果${counts.result}・結末${counts.ending}・相性${counts.fit}・特性${counts.reward}）`);

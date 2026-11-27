// 能力が 20 を超えて渡されても（調子 +20% など）エンジンは壊れない: NaN なし・決定性・保存→復元の一致（上限の丸めを外した根拠）
import assert from 'node:assert/strict';
import { createMatch, run, snapshot, restore, digestMatch } from '../../engine/match.js';
import { sampleInput } from '../../engine/sample.js';
import { RULES } from '../../data/rules.js';

const mk = seed => { const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
  for (const [k, v] of [[0, 24], [1, 10]]) for (const p of [...inp.teams[k].players, ...inp.teams[k].bench]) p.ab = Array.from({ length: 32 }, () => v); return inp; };
const finite = m => [m.F, m.N, m.ab, m.vmax, m.acc].every(a => [...a].every(Number.isFinite));
const END = 3600 * 3; // 先頭の約3分（試合の長さの一部）。全試合 20 本は /tmp の確認で実施済み
const a = createMatch(mk(9001)); run(a, END); assert.ok(finite(a), 'NaN・非有限が出た');
const snap = snapshot(a); run(a); const d = digestMatch(a);
const b = createMatch(mk(9001)); run(b); assert.equal(digestMatch(b), d, '決定性');
const c = createMatch(mk(9001)); restore(c, snap); run(c); assert.equal(digestMatch(c), d, '保存→復元の一致');
console.log('OK abilityOver20: 能力24でも NaN なし・決定性・復元一致');

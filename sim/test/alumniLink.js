// B69 段階4: プロ入りの報告の「サクセスで育てる」の対象（状態を直接作る。年送りの抽選に頼らない）。
import assert from 'node:assert/strict';
import { newGame } from '../state.js';
import { ownPlayers, primaryPosition } from '../players.js';
import { startAlumni, advanceAlumni } from '../careers.js';
import { successTargets } from '../../ui/seasonReview.js';
import { seedWhere } from './seedSearch.js';

const s = newGame(62, { pref: 'kanagawa', schoolKind: 'public', level: 'strong' });
const field = ownPlayers(s).find((p) => primaryPosition(p) !== 'GK'), keeper = ownPlayers(s).find((p) => primaryPosition(p) === 'GK');

// 大学経由のプロ入りの年に、押さなくても進むお知らせ（need:false）が出る
field.play.ab = field.play.ab.map((v) => Math.min(200, Math.round(v * 3))); field.pers.amb = 10;
field.play.development.ceiling = field.play.ab.map((v) => Math.min(200, v + 40));
startAlumni(s, field, 2026);
assert.equal(s.archive.alumni[field.id].grad.role, 'universityFootball');
field.status = 'graduate'; field.school = null; field.grade = null; field.life.now = { kind: 'graduate', org: null, role: 'universityFootball' };
// 大学経由のプロ入りは確率（B107）なので、起きる種を探して使う
const run = (state) => { for (let year = 2027; year <= 2030; year++) advanceAlumni(state, year); };
s.meta.seed = seedWhere(1, (seed) => { const t = structuredClone(s); t.meta.seed = seed; run(t); return t.archive.alumni[field.id].log.at(-1)[4] === 'turnpro'; }, { max: 200, label: '大学からのプロ入り' });
run(s);
const notice = s.inbox.find((e) => e.kind === 'alumni' && e.params.items.some((i) => i.note === 'turnpro'));
assert.ok(notice, 'プロ入りのお知らせがない');
assert.equal(notice.need, false);
assert.deepEqual(successTargets(s, notice), [field.id]);

// 高卒プロも対象。GK・プロ入り以外の出来事・別の種類の報告は対象外
const report = (items, kind = 'alumni') => ({ kind, params: { year: 2030, items } });
assert.deepEqual(successTargets(s, report([{ id: field.id, note: 'gradpro' }])), [field.id]);
assert.deepEqual(successTargets(s, report([{ id: keeper.id, note: 'gradpro' }])), []);
assert.deepEqual(successTargets(s, report([{ id: field.id, note: 'up' }, { id: field.id, note: 'retire' }])), []);
assert.deepEqual(successTargets(s, report([{ id: field.id, note: 'gradpro' }], 'suspension')), []);
console.log('OK B69 段階4: プロ入りのお知らせとサクセスの対象（高卒・経由・GK除外）');

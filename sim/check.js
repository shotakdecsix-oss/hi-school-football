import { calendar } from './clock.js';
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export function checkState(s) {
  const errors = [];
  if (!object(s)) return ['状態がオブジェクトではありません'];
  for (const key of ['meta', 'clock', 'manager', 'persons', 'schools', 'ext', 'jhs', 'club', 'comps', 'matches', 'recruit', 'archive']) {
    if (!object(s[key])) errors.push(`${key}がありません`);
  }
  for (const key of ['inbox', 'arcs']) if (!Array.isArray(s[key])) errors.push(`${key}が配列ではありません`);
  if (errors.length) return errors;
  if (!Number.isInteger(s.meta.schemaVersion) || s.meta.schemaVersion < 1) errors.push('版が不正です');
  if (!Number.isInteger(s.meta.seed) || s.meta.seed < 0 || s.meta.seed > 0xffffffff) errors.push('種が不正です');
  if (!Number.isFinite(s.meta.playSec) || s.meta.playSec < 0) errors.push('プレイ時間が不正です');
  if (!object(s.meta.nextId) || ['p', 's', 'c', 'm', 'e'].some(k => !Number.isSafeInteger(s.meta.nextId[k]) || s.meta.nextId[k] < 1)) errors.push('採番が不正です');
  if (s.meta.start?.pref !== 'kanagawa' || s.meta.start?.schoolKind !== 'public' || s.meta.start?.level !== 'weak') errors.push('開始条件が不正です');
  try { calendar(s.clock.day); } catch { errors.push('日数が不正です'); }
  const ref = (table, id, label, nullable = false) => {
    if (nullable && id === null) return;
    if (typeof id !== 'string' || !Object.hasOwn(table, id)) errors.push(`${label}の参照先がありません`);
  };
  ref(s.schools, s.ownSchool, '自校', true);
  ref(s.persons, s.manager.person, '監督', true);
  for (const [id, school] of Object.entries(s.schools)) {
    if (!object(school) || school.id !== id || !Array.isArray(school.roster)) { errors.push(`学校${id}が不正です`); continue; }
    for (const p of school.roster) ref(s.persons, p, '部員');
    if (school.mgr != null) ref(s.persons, school.mgr, '学校監督');
  }
  for (const [id, p] of Object.entries(s.persons)) {
    if (!object(p) || p.id !== id) { errors.push(`人物${id}が不正です`); continue; }
    if (p.school != null) ref(s.schools, p.school, '所属学校');
  }
  for (const [id, c] of Object.entries(s.comps)) {
    if (!object(c) || c.id !== id || !Array.isArray(c.teams) || !Array.isArray(c.rounds)) { errors.push(`大会${id}が不正です`); continue; }
    for (const team of c.teams) ref(s.schools, team, '大会参加校');
    for (const round of c.rounds) {
      if (!Array.isArray(round)) errors.push('大会の回戦が不正です');
      else for (const m of round) ref(s.matches, m, '大会の試合');
    }
  }
  for (const [id, m] of Object.entries(s.matches)) {
    if (!object(m) || m.id !== id || !Number.isSafeInteger(m.day) || m.day < 0) { errors.push(`試合${id}が不正です`); continue; }
    ref(s.comps, m.comp, '試合の大会');
    ref(s.schools, m.home, 'ホーム校'); ref(s.schools, m.away, 'アウェイ校');
  }
  if (!object(s.club.lineup) || !object(s.club.lineup.starters) || !Array.isArray(s.club.lineup.subs) ||
      !Array.isArray(s.club.tactics) || !object(s.club.training) || !object(s.club.actions)) errors.push('部の構造が不正です');
  else {
    for (const id of [...Object.values(s.club.lineup.starters), ...s.club.lineup.subs]) ref(s.persons, id, '出場選手');
  }
  if (!Array.isArray(s.recruit.pool) || !Array.isArray(s.archive.seasons) ||
      !object(s.archive.records) || !object(s.archive.numbers) || !object(s.archive.growth) || !object(s.archive.replays)) errors.push('未使用の入れ物が不正です');
  for (const item of s.inbox) {
    if (!object(item) || !Number.isSafeInteger(item.day) || item.day < 0 || typeof item.need !== 'boolean' || typeof item.done !== 'boolean') errors.push('通知が不正です');
  }
  return errors;
}
export function assertState(state) {
  const errors = checkState(state);
  if (errors.length) throw new Error(`セーブの整合性エラー：${errors.join('、')}`);
  return state;
}

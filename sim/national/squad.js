// B23 D-4: 招集した名簿の条件（SHO 2026-12-12: 23〜26人・GK 2人以上・同じ人は1枚まで）。サクセスの状態は知らない。
import { poolPlayers } from './pool.js';
import { cardById, personKey } from './cards.js';

export const CALL_MIN = 23, CALL_MAX = 26, GK_MIN = 2;
const cache = new WeakMap();
const infoOf = (pool) => { // プールの選手の ID → 選手（プールごとに1回だけ作る）
  if (!cache.has(pool)) cache.set(pool, new Map(poolPlayers(pool).map((p) => [p.id, p])));
  return cache.get(pool);
};
const keyOf = (id) => { const card = cardById(id); return card ? personKey(card) : null; };

// 名簿として確定できないとき理由（文）、よければ null。
export function squadProblem(pool, ids) {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) return '名簿の形が不正です';
  if (new Set(ids).size !== ids.length) return '同じ選手が重複しています';
  const info = infoOf(pool);
  if (ids.some((id) => !info.has(id))) return 'プールにいない選手がいます';
  const keys = ids.map(keyOf).filter(Boolean);
  if (new Set(keys).size !== keys.length) return '同じ人を2枚招集できません';
  if (ids.length < CALL_MIN) return `あと${CALL_MIN - ids.length}人（${CALL_MIN}人以上）`;
  if (ids.length > CALL_MAX) return `${CALL_MAX}人までです`;
  if (ids.filter((id) => info.get(id).play.mainPosition === 'GK').length < GK_MIN) return `GKが${GK_MIN}人以上必要です`;
  return null;
}
// いまの選択 ids に id を加えられないとき理由、よければ null（選んだ時点で同じ人の別カードを選べなくする）。
export function pickBlock(pool, ids, id) {
  if (ids.includes(id)) return null;
  if (ids.length >= CALL_MAX) return `${CALL_MAX}人まで`;
  const key = keyOf(id);
  if (key && ids.some((other) => keyOf(other) === key)) return '同じ人を選択済み';
  return null;
}

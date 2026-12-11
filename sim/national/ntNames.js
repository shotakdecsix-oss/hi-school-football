// 代表の相手国の選手の表示名（B93）。生成済みの選手の name・kana だけを差し替える（能力などは触らない）。
// 乱数は専用の用途（NP.ntName）。同じシード・季・国なら同じ顔ぶれ。同じチームに同名は作らない。相手の名簿は保存しない。
// 姓だけの言語圏は name が [姓] の1要素（join(' ') に余分な空白が出ない。名札は姓になる）。
import { NAME_POOLS, NATION_LANG } from '../../data/nation-names.js';
import { NP, rand } from './rng.js';

export function nameList(nationId) {
  const pool = NAME_POOLS[NATION_LANG[nationId]];
  if (!pool) throw new Error(`名前の素材がありません: ${nationId}`);
  if (pool.s) return pool.s.flatMap((s) => pool.e.map((e) => [s + e]));
  return pool.f.flatMap((f) => pool.a.flatMap((a) => pool.b.map((b) => [f, a + b])));
}
export function renameForeign(seed, season, nationId, players) {
  const list = nameList(nationId), key = `${nationId}:${season}`;
  if (players.length > list.length) throw new Error('名前の素材が足りません');
  players.forEach((p, i) => {
    const j = rand(seed, NP.ntName, key, i, i, list.length - 1), name = list[j];
    list[j] = list[i];
    p.name = [...name]; p.kana = [...name];
  });
  return players;
}

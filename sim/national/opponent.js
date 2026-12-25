// B23 段2: 対戦国の実在メンバー（data/nationSquads.js）を試合の相手にする。データの無い国は null（従来の自動生成）。
// 顔・性格などは自動生成の選手を型として借り、背番号・名前・ポジション・能力32・身長・利き足だけを差し替える。名簿は保存しない。
import { NATION_SQUADS } from '../../data/nationSquads.js';
import { NATION_SQUAD_NAMES, REAL_NAMES } from '../../data/nationSquadNames.js';
import { renameForeign } from './ntNames.js';

// A代表の対戦国の目標総合（内部値。SHO 2026-12-25）: 強さ50以上 14.0+0.04×(強さ−50)、50未満 14.0−0.06×(50−強さ)。データのある国の値も同じ式で作ってある。
export const nationTarget = (a) => (a >= 50 ? 140 + 0.4 * (a - 50) : 140 - 0.6 * (50 - a));
const POS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'FW'];
export function nationOpponent(seed, season, nationId, templates) {
  const rows = NATION_SQUADS[nationId];
  if (!rows) return null;
  const byPos = new Map(), used = new Map();
  for (const p of templates) { const k = p.play.mainPosition; if (!byPos.has(k)) byPos.set(k, []); byPos.get(k).push(p); }
  const players = rows.map(([no, main, apt, ab, h, foot]) => {
    const list = byPos.get(main) ?? templates.filter((p) => p.play.mainPosition !== 'GK');
    const n = used.get(main) ?? 0; used.set(main, n + 1);
    const t = structuredClone(list[n % list.length]);
    t.id = `m${no}`;
    t.face = { ...t.face, seed: (t.face.seed + no * 7919) % 2147483647 };
    t.play = { ...t.play, no, mainPosition: main, pos: Object.fromEntries(POS.map((k, i) => [k, apt[i]])), ab: [...ab],
      body: { ...t.play.body, ...(h ? { h } : {}), ...(foot ? { foot } : {}) } };
    return t;
  });
  const names = NATION_SQUAD_NAMES[nationId];
  if (!REAL_NAMES) return renameForeign(seed, season, nationId, players);
  for (const p of players) { p.name = [names[p.play.no]]; p.kana = [names[p.play.no]]; }
  return players;
}

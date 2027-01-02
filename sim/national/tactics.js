// B23 戦術設定（SHO 2026-12-12: 高校モードと同じように。ベース戦術＋試合戦術）。
// 高校の戦術の関数・画面をそのまま使うため、代表の名簿を「高校の state の形」に写す（写しは保存しない）。
// 保存するのはベース戦術だけ: hsf-national 版1の任意項目 tactics = { presets: 高校の club.tactics, lineup: 高校の club.lineup }。
// 設定していないセーブは項目が無く、試合の入力は今まで（4-4-2・標準）と同じ。簡易の結果は戦術を使わない。
import { normTactics } from '../../data/tactics.js';
import { baseSetup, saveBaseSetup, deleteTacticPreset, prepareFriendly,  tacticSlotNo, TACTIC_PRESET_LIMIT } from '../friendly.js';

const OWN = 'jpn';
const clone = (v) => structuredClone(v);
// 既定のベース戦術: 今まで試合で使っていた自動の先発（4-4-2・標準）
// l = 代表戦の自動の先発（sim/national は sim/success を読まないので、呼ぶ側が渡す）
function defaults(l) {
  return { presets: [{ id: 'base', name: '基本戦術', shape: { atk: l.formation, def: l.formation }, roles: {}, team: normTactics(), setp: {}, plan: [] }],
    lineup: { tactic: 'base', starters: Object.fromEntries(l.starters.map((p, i) => [i, p.id])), subs: l.bench.map((p) => p.id) } };
}
// players = いまの名簿（招集した選手）。lineup = その自動の先発 { formation, starters, bench }
export function schoolView(seed, players, tactics, lineup) {
  const base = tactics ?? defaults(lineup);
  return {
    national: true, ownSchool: OWN, schools: { [OWN]: { id: OWN, name: '日本', kind: 'public', roster: players.map((p) => p.id) } },
    persons: Object.fromEntries(players.map((p) => [p.id, { ...clone(p), school: OWN, status: 'student' }])),
    club: { tactics: clone(base.presets), lineup: clone(base.lineup) },
    clock: { day: 0 }, matches: {}, comps: {}, archive: {}, meta: { seed, nextId: { m: 0 } },
  };
}
// いまの名簿でのベース戦術（招集し直して外れた選手は、控え→ほかの招集選手で埋める）
export const baseTactics = (view) => baseSetup(view, () => true);
const keep = (view) => ({ presets: view.club.tactics, lineup: view.club.lineup });
// 個人指示は選手個人に付く。今回招集していない選手の指示は消さない
function withAbsent(view, next) {
  for (const t of next.club.tactics) {
    const old = view.club.tactics.find((x) => x.id === t.id);
    const absent = Object.entries(old?.instr ?? {}).filter(([id]) => !view.persons[id]);
    if (absent.length) t.instr = { ...Object.fromEntries(absent), ...t.instr };
  }
  return next;
}
export const saveTactics = (view, setup) => keep(withAbsent(view, saveBaseSetup(view, setup)));
export const removeTactics = (view, id) => keep(deleteTacticPreset(view, id));
// 枠だけの書き換え（枠の保存・名前）。change は高校と同じ関数（state → state）
export const editTactics = (view, change) => keep(withAbsent(view, change(view)));

// エンジンへ渡す自チーム。能力は代表戦の入力（inputPlayer）と同じく 20 で切り、小数3桁にそろえる
const cap = (ab) => ab.map((v) => Math.min(20, Math.round(v * 1000) / 1000));
export function teamInput(view, setup) {
  const team = prepareFriendly(view, setup).input.teams[0];
  for (const p of [...team.players, ...team.bench]) { p.ab = cap(p.ab); p.bySlot = p.bySlot.map(cap); }
  return { team, ids: { starters: setup.selection.slice(0, 11), bench: setup.selection.slice(11).filter(Boolean) } };
}

// 保存の検査。名簿に無い選手 ID は許す（招集し直しで外れるため）。known = プールの選手 ID
export function tacticsProblem(t, known) {
  const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!obj(t) || !Array.isArray(t.presets) || !t.presets.length || t.presets.length > TACTIC_PRESET_LIMIT || !obj(t.lineup)) return '形';
  const ids = new Set();
  for (const p of t.presets) {
    if (!obj(p) || !(tacticSlotNo(p.id) >= 1) || ids.has(p.id) || typeof p.name !== 'string' || !p.name || p.name.length > 24 || !obj(p.shape) || !obj(p.team)) return '枠';
    ids.add(p.id);
    if (p.instr !== undefined && (!obj(p.instr) || Object.keys(p.instr).some((id) => !known.has(id)))) return '個人指示';
  }
  const { tactic, starters, subs } = t.lineup;
  if (!ids.has(tactic) || !obj(starters) || !Array.isArray(subs) || [...Object.values(starters), ...subs].some((id) => !known.has(id))) return '先発';
  return null;
}

// 試合後データ（追J）。engine/stats.js の getStats() を、試合の記録に添える圧縮要約へ変換し、画面用に展開する。
// 試合の結果・保存形式の既存項目は変えない（record.own.stats は任意項目。無い古い記録はそのまま読める）。
import { STAT_KEYS, HM_W, HM_H } from '../engine/stats.js';

export const STATS_VERSION = 1;
export const STATS_MAX_BYTES = 24000; // 1試合ぶんの上限（実測は 約8〜10KB。validMatchStats が検査）
const KEYS = STAT_KEYS.filter(k => k !== 'tick');
// 統計版1の保存時の並び。エンジン側で項目が増えても、旧記録の並びは固定する。
const LEGACY_KEYS = ['dist', 'hsr', 'spr', 'nspr', 'top', 'tch', 'pas', 'pasOk', 'fwd', 'fwdOk', 'key', 'cross',
  'shots', 'sot', 'xg', 'goals', 'ast', 'og', 'tkl', 'tklW', 'disp', 'int', 'clr', 'air', 'airW', 'fouls',
  'fouled', 'yel', 'red', 'offs', 'saves', 'ga', 'corners'];
const CONTACT_KEYS = [...LEGACY_KEYS, 'bc', 'bcW'];
const HM = HM_W * HM_H;
const r2 = n => Number.isInteger(n) ? n : Math.round(n * 100) / 100;

// 滞在時間の升（260）を、その升の最大値 mx（秒）で割った平方根を 0〜35 にして、1升1文字（36進）にする。濃淡の見た目に十分で、1人 約260バイト。
function packHeat(ticks) {
  const sec = ticks.map(t => t / 20), mx = Math.max(0, ...sec);
  if (!(mx > 0)) return null;
  return { h: sec.map(s => s <= 0 ? '0' : Math.max(1, Math.round(35 * Math.sqrt(s / mx))).toString(36)).join(''), mx: Math.round(mx) };
}
function unpackHeat(p) {
  if (!p || typeof p.h !== 'string') return null;
  return Array.from(p.h, c => { const lv = parseInt(c, 36); return (lv / 35) ** 2 * p.mx; });
}

// getStats(m) の戻り値 → 保存用の要約（JSONにできる）。
export function compactStats(S) {
  return {
    v: STATS_VERSION, keys: KEYS, poss: S.poss.map(r2),
    teams: S.teams.map(T => ({
      s: Object.fromEntries(Object.entries(T.stats).map(([k, v]) => [k, r2(v)])),
      heat: packHeat(T.heat),
      p: T.players.filter(p => p.tin >= 0 && p.min > 0).map(p => ({
        id: p.id, r: p.ref.slot !== undefined ? 's' + p.ref.slot : 'b' + p.ref.bench, m: r2(p.min), tin: p.tin, tout: p.tout,
        v: KEYS.map(k => r2(p[k])), heat: packHeat(p.heat),
      })),
    })),
  };
}

// 保存形式の検査（読込時）。形と大きさだけ見る。
export function validMatchStats(c, input) {
  if (c === undefined) return true;
  if (!c || c.v !== STATS_VERSION || !Array.isArray(c.keys) || !Array.isArray(c.poss) || c.poss.length !== 2 || !Array.isArray(c.teams) || c.teams.length !== 2) return false;
  const keys = c.keys.length === LEGACY_KEYS.length ? LEGACY_KEYS : CONTACT_KEYS;
  if (c.keys.length !== keys.length || !keys.every((key, i) => c.keys[i] === key)) return false;
  if (JSON.stringify(c).length > STATS_MAX_BYTES) return false;
  const heat = h => h === null || h === undefined || (typeof h.h === 'string' && h.h.length === HM && /^[0-9a-z]+$/.test(h.h) && Number.isFinite(h.mx) && h.mx >= 0);
  return c.teams.every((T, k) => T && T.s && typeof T.s === 'object' && heat(T.heat) && Array.isArray(T.p) && T.p.length <= 26 && T.p.every(p =>
    p && typeof p.id === 'string' && /^[sb]\d+$/.test(p.r) && Number.isFinite(p.m) && Array.isArray(p.v) &&
    p.v.length === keys.length && !p.v.includes(undefined) && p.v.every(Number.isFinite) && heat(p.heat)) &&
    (!input || T.p.every(p => [...input.teams[k].players, ...input.teams[k].bench].some(q => q.id === p.id))));
}

// 画面の「枠内シュート」= 相手GKのセーブ + 自分の得点（オウンゴールは除く）。B132。
// エンジンの sot は撃った瞬間の直進の見積もりで、「枠内2本で2失点・セーブ2」のように合わないことがある。保存する値と評価に使う値は変えない。
const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0);
const onTarget = (s, scored, oppSaves) => Math.min(s.shots ?? Infinity, scored + oppSaves);
// 保存形式のまま数える（試合後のまとめ用）。必要な項目が無い記録は s.sot を使う
export function compactOnTarget(c, k) {
  const T = c?.teams?.[k], saves = c?.teams?.[1 - k]?.s?.saves, g = c?.keys?.indexOf('goals') ?? -1;
  return g >= 0 && Number.isFinite(saves) && T?.p ? onTarget(T.s, sum(T.p, p => p.v[g]), saves) : T?.s?.sot;
}
// 展開した統計の枠内を画面用に置き換える。選手別は、得点した本数より少なくならないようにする
export function displayStats(e) {
  if (!e) return e;
  return { ...e, teams: e.teams.map((T, k) => ({ ...T,
    stats: { ...T.stats, sot: onTarget(T.stats, sum(T.players, p => p.goals), e.teams[1 - k].stats.saves) },
    players: T.players.map(p => ({ ...p, sot: Math.max(p.sot, p.goals) })),
  })) };
}

// 保存形式 → 画面用。heat は秒の配列（260。そのチームの攻める向き＝列0が自陣ゴール側）。
export function expandStats(c) {
  if (!c) return null;
  return {
    poss: c.poss,
    teams: c.teams.map(T => ({
      stats: T.s, heat: unpackHeat(T.heat),
      players: T.p.map(p => ({ id: p.id, ref: p.r, min: p.m, tin: p.tin, tout: p.tout, ...Object.fromEntries(c.keys.map((k, i) => [k, p.v[i]])), heat: unpackHeat(p.heat) })),
    })),
  };
}

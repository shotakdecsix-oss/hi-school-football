// 役割の選択（設計書 docs/設計/役割の選択.md。S1: データと純関数。S2: エンジン入力 teams[k].roles）。
// 役割は11種。陣形の各スロット（1〜10）に標準の役割があり、ユーザーは同じグループの役割へ変えられる（GK・CB は固定）。
// エンジンは今の8クラス（G C S D M W A F。data/formations.js の ROLE）を動きの土台にしたまま、新しい役割は「クラス＋位置・ゾーンの差分」に写す。
// このファイルは画面・sim・エンジンのどこからも使える純関数だけ（DOM・乱数・時刻なし）。入力が無ければ（roles 省略）従来と同じ動き。
import { FORMATIONS, ROLE } from './formations.js';
import { ZONES } from './zones.js';
import { shapeClasses, shapeRows, exactFormation, shapeForm } from './shape.js';
import { HL, HW } from '../engine/consts.js';

export const ROLES = ['GK', 'CB', 'SB', 'WB', 'DM', 'CM', 'AM', 'SMF', 'WG', 'SS', 'CF'];
export const ROLE_NAME = { GK: 'GK', CB: 'センターバック', SB: 'サイドバック', WB: 'ウイングバック', DM: '守備的MF', CM: 'MF', AM: '攻撃的MF', SMF: 'サイドMF', WG: 'ウイング', SS: 'セカンドトップ', CF: 'センターフォワード' };
// 役割 → エンジンのクラス（動きの土台）。WB は S（SB と同じ上がり・絞り）、SMF・WG は W、SS は A。
export const ROLE_CLS = { GK: 'G', CB: 'C', SB: 'S', WB: 'S', DM: 'D', CM: 'M', AM: 'A', SMF: 'W', WG: 'W', SS: 'A', CF: 'F' };
// 選手評・自動選出の「大事な能力」。新しい3役割だけ（他は従来の位置の IMPORTANT）。数値は S5 で測って決める案
export const ROLE_IMPORTANT = { WB: ['SPD', 'STM', 'CRS', 'TCK'], SMF: ['STM', 'PAS', 'CRS', 'DRI'], SS: ['DRI', 'SHT', 'OFF', 'VIS'] };

// 陣形ごとの標準の役割（スロット 1〜10）。いまの data/formations.js の写し（クラスと一致することを tools/role.js が検査する）。
// 3バックのウイングバック（WB）は、動きのクラスは従来のまま W（表示だけ WB）。
const sr = (s) => s.split(' ');
export const STD_ROLES = {
  '4-4-2': sr('SB CB CB SB SMF CM CM SMF CF CF'),
  '4-3-3': sr('SB CB CB SB CM DM CM WG CF WG'),
  '4-2-3-1': sr('SB CB CB SB DM DM WG AM WG CF'),
  '3-5-2': sr('CB CB CB WB CM DM CM WB CF CF'),
  '4-4-1-1': sr('SB CB CB SB SMF CM CM SMF SS CF'),
  '4-1-4-1': sr('SB CB CB SB DM SMF CM CM SMF CF'),
  '4-3-1-2': sr('SB CB CB SB CM DM CM AM CF CF'),
  '3-4-3': sr('CB CB CB WB CM CM WB WG CF WG'),
  '3-4-2-1': sr('CB CB CB WB CM CM WB SS SS CF'),
  '5-3-2': sr('WB CB CB CB WB CM DM CM CF CF'),
  '5-4-1': sr('WB CB CB CB WB SMF CM CM SMF CF'),
};

const SIDE_G = ['SB', 'WB', 'SMF', 'WG'];
const SIDE_OPT = ['SB', 'WB', 'SMF', 'WG', 'SS'], CENTER_OPT = ['DM', 'CM', 'AM', 'SS', 'CF'];
// 枠の種類: side（大外のスロット）／center（中央・ハーフスペース）／shadow（標準が SS で横が ±0.25 以上＝3-4-2-1 のシャドー。中央の役割に加えて WG も選べる）／fixed（CB）
export function slotKind(formation, slot) {
  const std = STD_ROLES[formation] && STD_ROLES[formation][slot - 1];
  if (!std) throw new Error('陣形 ' + formation + ' のスロット ' + slot + ' は選べません');
  if (std === 'CB') return 'fixed';
  if (SIDE_G.includes(std)) return 'side';
  if (std === 'SS' && Math.abs(FORMATIONS[formation][slot][1]) >= 0.25) return 'shadow';
  return 'center';
}
export function roleOptions(formation, slot) {
  const k = slotKind(formation, slot);
  return k === 'fixed' ? [STD_ROLES[formation][slot - 1]] : k === 'side' ? SIDE_OPT.slice() : k === 'center' ? CENTER_OPT.slice() : CENTER_OPT.concat(['WG']);
}

// 役割ごとの標準の位置づけ（設計書 §3.4。攻撃時・守備時の奥行の差 m。前が＋）。実際に動かすのは「選んだ役割 − 標準の役割」の差。測定で調整する案の値
export const ROLE_DELTA = {
  side: { SB: [0, 0], WB: [8, 4], SMF: [12, 6], WG: [22, 10], SS: [22, 8] },
  center: { DM: [-7, -5], CM: [0, 0], AM: [9, 6], SS: [14, 8], CF: [20, 10] },
};
ROLE_DELTA.shadow = { ...ROLE_DELTA.center, WG: [22, 10] };
// 横の倍率（内側へ。WG→SS は中へ入る 0.4 倍。シャドーが WG になるときはその逆数）。標準の役割に対する比で使う
const LAT_F = { side: { SS: 0.4 }, shadow: { WG: 2.5 } };
const LAT_MAX = 0.9; // 横の位置の上限（ピッチの端に出ない）

// 標準の役割 → 役割 r に変えたときの動き: { dd: [攻撃時, 守備時]（m）, lf: 横の倍率 }。標準と同じなら null
export function roleShift(formation, slot, role) {
  const std = STD_ROLES[formation][slot - 1];
  if (role === std) return null;
  const sh = kindShift(slotKind(formation, slot), std, role);
  if (!sh) throw new Error('この枠（' + formation + ' の ' + slot + '）では ' + role + ' を選べません');
  return sh;
}
// 枠の種類 kind・標準の役割 std → 役割 role の動き（roleShift の中身。配置でも使う）。選べない組は null
export function kindShift(kind, std, role) {
  const D = ROLE_DELTA[kind], LF = LAT_F[kind] || {};
  if (!D || !D[role]) return null;
  const a = D[std] || [0, 0], b = D[role];
  return { dd: [b[0] - a[0], b[1] - a[1]], lf: (LF[role] || 1) / (LF[std] || 1) };
}

// 入力 teams[k].roles = { '5': 'WG', … }（スロット 1〜10 → 役割 id。省略した枠は標準）を検証する。不正は例外。変更のあった枠だけ { slot, role, std, cls, shift } の配列で返す（なければ空）
export function resolveRoles(formation, roles) {
  if (roles === undefined || roles === null) return [];
  if (typeof roles !== 'object' || Array.isArray(roles)) throw new Error('roles は { スロット番号: 役割 } の形です');
  if (!STD_ROLES[formation]) throw new Error('未知の陣形: ' + formation);
  const out = [];
  for (const key of Object.keys(roles).sort((a, b) => a - b)) {
    const slot = Number(key), role = roles[key];
    if (!Number.isInteger(slot) || slot < 1 || slot > 10 || String(slot) !== key) throw new Error('roles のキーはスロット番号（1〜10）: ' + key);
    if (!ROLES.includes(role)) throw new Error('未知の役割: ' + role);
    if (!roleOptions(formation, slot).includes(role)) throw new Error(formation + ' のスロット ' + slot + '（標準 ' + STD_ROLES[formation][slot - 1] + '）では ' + role + ' を選べません');
    const shift = roleShift(formation, slot, role);
    if (shift) out.push({ slot, role, std: STD_ROLES[formation][slot - 1], cls: ROLE[ROLE_CLS[role]], shift });
  }
  return out;
}

// 役割を反映した陣形（[奥行, 横, クラス]×11）。変更が無ければ元の配列そのもの（従来と同じ動き）。
// 動きのクラスは、標準の役割のままの枠は陣形のまま（3バックの WB は W）、変えた枠は役割から。奥行・横は役割の差分だけ動かす（ゾーンを使わない zones:0 用の持ち場）
export function formWithRoles(formation, roles) {
  const ch = resolveRoles(formation, roles), base = FORMATIONS[formation];
  if (!ch.length) return base;
  const out = base.map((r) => r.slice());
  for (const c of ch) {
    const r = out[c.slot];
    r[0] = Math.min(0.95, Math.max(0.05, r[0] + (c.shift.dd[0] + c.shift.dd[1]) / 2 / (2 * HL)));
    r[1] = Math.max(-LAT_MAX, Math.min(LAT_MAX, r[1] * c.shift.lf));
    r[2] = c.cls;
  }
  return out;
}

// ---- 配置（teams[k].shape）の役割（B2′。設計 docs/design/shape-roles.md・SHO 2026-12-10）----
// 配置では、置いた点にそのまま立つ（持ち場・ゾーン表は位置から作る shapeForm・shapeZones のまま。ROLE_DELTA・横の倍率は付けない）。
// 役割は、動きの土台（クラス。ROLE_CLS）と適性の名前だけを決める。位置の違いはゾーンポジショニング（6局面）で作る。
const CLS_STD = ['GK', 'CB', 'SB', 'DM', 'CM', 'SMF', 'AM', 'CF']; // クラス（ROLE の数値）→ 標準の役割（W は最前列なら WG）
// 配置の各位置（1〜10。0=GK は空き）の { std: 標準の役割, kind: 枠の種類, opts: 選べる役割 }。既存の陣形と同じ位置・同じ順なら、その陣形の STD_ROLES・slotKind をそのまま使う
export function shapeSlots(shape) {
  const ex = exactFormation(shape), out = [null];
  if (ex && STD_ROLES[ex]) { for (let s = 1; s <= 10; s++) out.push({ std: STD_ROLES[ex][s - 1], kind: slotKind(ex, s), opts: roleOptions(ex, s) }); return out; }
  const cls = shapeClasses(shape), rows = shapeRows(shape), last = rows[rows.length - 1];
  for (let s = 1; s <= 10; s++) {
    const c = cls[s];
    let std = CLS_STD[c];
    if (c === ROLE.W && last.includes(s)) std = 'WG';
    const kind = c === ROLE.G || c === ROLE.C ? 'fixed' : c === ROLE.S || c === ROLE.W ? 'side' : 'center';
    out.push({ std, kind, opts: kind === 'fixed' ? [std] : kind === 'side' ? SIDE_OPT.slice() : CENTER_OPT.slice() });
  }
  return out;
}
// 入力 teams[k].roles（shape があるとき。番号は shape の順番 1〜10）を検証する。不正は例外。標準と違う位置だけ { slot, role, std, cls, shift } の配列で返す
// （shift = 役割らしい表の雛形用の { dd, lf }。エンジンの持ち場・表には使わない＝B2′）
export function resolveShapeRoles(shape, roles) {
  if (roles === undefined || roles === null) return [];
  if (typeof roles !== 'object' || Array.isArray(roles)) throw new Error('roles は { 番号: 役割 } の形です');
  const keys = Object.keys(roles);
  if (!keys.length) return [];
  const S = shapeSlots(shape), out = [];
  for (const key of keys.sort((a, b) => a - b)) {
    const slot = Number(key), role = roles[key];
    if (!Number.isInteger(slot) || slot < 1 || slot > 10 || String(slot) !== key) throw new Error('roles のキーは配置の番号（1〜10）: ' + key);
    if (!ROLES.includes(role)) throw new Error('未知の役割: ' + role);
    if (!S[slot].opts.includes(role)) throw new Error('配置の ' + slot + '（標準 ' + S[slot].std + '）では ' + role + ' を選べません');
    if (role !== S[slot].std) out.push({ slot, role, std: S[slot].std, cls: ROLE[ROLE_CLS[role]], shift: kindShift(S[slot].kind, S[slot].std, role) || { dd: [0, 0], lf: 1 } });
  }
  return out;
}
// 役割を反映した配置の持ち場（[奥行, 横, クラス]×11）。位置は shape のまま、変えた位置のクラスだけ役割から。変更が無ければ shapeForm そのもの（従来と同じ動き）
export function shapeFormWithRoles(shape, roles) {
  const base = shapeForm(shape), ch = resolveShapeRoles(shape, roles);
  if (!ch.length) return base;
  const out = base.map((r) => r.slice());
  for (const c of ch) out[c.slot][2] = c.cls;
  return out;
}

// ---- 適性（案A: 保存は従来の10個のまま、新しい役割は計算で出す）----
// pos = { GK, CB, LB, RB, DM, CM, AM, LW, RW, FW }（0〜20）。lat = 枠の横の符号（負=左・正=右。サイド系の左右の選択に使う）
export function roleAptitude(role, pos, lat = 1) {
  const L = lat < 0, g = (k) => pos[k] || 0;
  const sb = L ? g('LB') : g('RB'), wg = L ? g('LW') : g('RW');
  switch (role) {
    case 'GK': return g('GK');
    case 'CB': return g('CB');
    case 'SB': return sb;
    case 'WB': return Math.round(0.6 * sb + 0.4 * wg);
    case 'DM': return g('DM');
    case 'CM': return g('CM');
    case 'AM': return g('AM');
    case 'SMF': return Math.round(0.5 * wg + 0.5 * g('CM'));
    case 'WG': return wg;
    case 'SS': return Math.round(0.5 * g('AM') + 0.5 * g('FW'));
    case 'CF': return g('FW');
    default: throw new Error('未知の役割: ' + role);
  }
}

// ---- ゾーンと役割のずれ（警告）----
const LANES = 'abcde', ZR_ = 2 * HL / 6, ZL_ = 2 * HW / 5;
function cellCenter(str) { // '2b 3b' → [中心の奥行(-HL..HL), 中心の横(-HW..HW)]
  let sf = 0, sg = 0, n = 0;
  for (const c of str.trim().split(/\s+/)) { sf += -HL + (c.charCodeAt(0) - 48 + 0.5) * ZR_; sg += -HW + (LANES.indexOf(c[1]) + 0.5) * ZL_; n++; }
  return [sf / n, sg / n];
}
function tabCenters(T, slot) { // 攻撃・守備それぞれ3局面の中心の平均
  const m = (rows) => { let f = 0, g = 0; for (const row of rows) { const c = cellCenter(row[slot - 1]); f += c[0]; g += c[1]; } return [f / rows.length, g / rows.length]; };
  return { att: m(T.att), def: m(T.def) };
}
export const FIT_DD = 15, FIT_DL = 12; // 警告の目安: 奥行 15m・横 12m を超えたら
// 枠 slot の領域の表 tab（{att, def}。省略は標準の表）が、役割 role の標準からどれだけずれているか。
// 返り値: { dd, dl（選んだ役割とのずれ m）, warn, nearest（いちばん近い役割）, near: [{role, dd, dl, d}…] }。標準の表がない陣形は null
export function roleZoneFit(formation, slot, role, tab) {
  const Z0 = ZONES[formation];
  if (!Z0 || slotKind(formation, slot) === 'fixed') return null;
  const base = tabCenters(Z0, slot), cur = tabCenters(tab || Z0, slot), std = STD_ROLES[formation][slot - 1];
  const near = roleOptions(formation, slot).map((r) => {
    const sh = r === std ? { dd: [0, 0], lf: 1 } : roleShift(formation, slot, r);
    const eA = base.att[0] + sh.dd[0], eD = base.def[0] + sh.dd[1];
    const eg = (base.att[1] + base.def[1]) / 2 * sh.lf, cg = (cur.att[1] + cur.def[1]) / 2;
    const dd = Math.max(Math.abs(cur.att[0] - eA), Math.abs(cur.def[0] - eD)), dl = Math.abs(cg - eg);
    return { role: r, dd, dl, d: Math.max(dd / FIT_DD, dl / FIT_DL) };
  });
  const me = near.find((x) => x.role === role) || near.find((x) => x.role === std);
  const nearest = near.slice().sort((a, b) => a.d - b.d)[0].role;
  return { dd: me.dd, dl: me.dl, warn: me.dd > FIT_DD || me.dl > FIT_DL, nearest, near };
}

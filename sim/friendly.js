import { orderCheck } from '../engine/order.js';
import { lineBad } from '../engine/line.js';
import {INVITATION_GROUP_RULES,INVITATION_RANK_RULES} from './invitationCup.js';
import {copyState} from './cold.js';
import { prefCode } from './prefs.js';
import { TRAITS, MAX_TRAITS } from '../data/traits.js';
import { matchWeather } from './weather.js';
import { venueOf } from './venue.js';
import { resolveRoles, resolveShapeRoles, shapeSlots, roleAptitude, roleOptions as roleOptionsF, STD_ROLES } from '../data/roles.js';
import { FORMATIONS } from '../data/formations.js';
import { checkShape, nearestFormation, shapeForm, shapeZones } from '../data/shape.js';
import { shapeRoleZones } from '../engine/zones.js';
import { normTactics } from '../data/tactics.js';
import { RULES } from '../data/rules.js';
import { AB, NAB } from '../engine/abil.js';
import { ENGINE_VERSION, EV } from '../engine/consts.js';
import { hash4, hashStr } from '../engine/core/rng.js';
import {regPickFactor,regPosition} from './regPosition.js';
import { ownPlayers, roleScore, positionScore, primaryPosition, isActivePlayer, nextShirtNumber } from './players.js';
import { PURPOSE } from './rng.js';
import { calendar } from './clock.js';
import { conditionFactor, recordTrainingMatch, matchPlayerStats, emptyMatchStats } from './training.js';
import {ZONE_ROWS} from './zoneLayout.js';
import {matchAvailable} from './injuries.js';
import { schoolKit, matchKits } from '../data/kits.js';
import {NATIONAL_RULES} from './seasonProfile.js';
import {moodMatchFactor,fmgrBoostOf,teamMoodBoostOf} from './playerMood.js';
// 自動選出での調子の重み（試合での効き FORM_STEP の約半分。調子だけで決まらないよう旧のまま 3%/段階）
const FORM_SELECT=.03;
import {validSetPieces,validTenZones,matchPlanFields} from './matchPlans.js';
import {opponentTraits} from './traits.js';
import {cohesionInput,tacticKey} from './cohesion.js';

// FORMATIONSの役割・左右から、保存済みplay.posの位置へ変換する。
// 自由な配置（shape。自由なフォーメーション 段2）: 近い陣形（nearestFormation）の名前とスロットの対応。同じ配置は1回だけ計算する
const NEAR = new Map();
export function shapeNearest(shape) {
  const key = JSON.stringify(shape);
  let v = NEAR.get(key);
  if (!v) { checkShape(shape); v = nearestFormation(shape); if (NEAR.size > 200) NEAR.clear(); NEAR.set(key, v); }
  return v;
}
// 配置が正しければその配置、不正・省略なら undefined（保存済みの配置の読み込み用）
export const validShape = shape => { if (shape === undefined) return undefined; try { shapeNearest(shape); return shape; } catch { return undefined; } };
// 枠ごとの位置名（クラスと横の位置から。左が負）
const posName = ([, side, role]) => ['GK', 'CB', side < 0 ? 'LB' : 'RB', 'DM', 'CM', side < 0 ? 'LW' : 'RW', 'AM', 'FW'][role];
// 枠ごとの位置名（浸透率・適性・控えとの比較・交代の提案・位置の経験はこの位置名で引く）。
// shape があれば、配置の位置から決まるクラス（エンジンと同じ data/shape.js の shapeForm）の名前（2026-12-10 SHO。以前は近い陣形の枠の名前で、同じ列の2人が CB と CM に分かれた）
export function slotPositions(formation, shape) {
  if (shape !== undefined) { shapeNearest(shape); return shapeForm(shape).map(posName); }
  if (!Object.hasOwn(FORMATIONS, formation)) throw new Error('陣形が不正です');
  return FORMATIONS[formation].map(posName);
}
// 枠 slot（1〜10）の標準の役割と横の位置（左が負）。shape（自由な配置）なら配置の位置から（data/roles.js の shapeSlots。B2′: エンジンと同じ関数）
const SLOTS = new Map();
function shapeSlotsOf(shape) { const key = JSON.stringify(shape); let v = SLOTS.get(key); if (!v) { v = shapeSlots(shape); if (SLOTS.size > 200) SLOTS.clear(); SLOTS.set(key, v); } return v; }
export function stdRoleAt(formation, slot, shape) { return slot < 1 || slot > 10 ? undefined : shape !== undefined ? shapeSlotsOf(shape)[slot].std : STD_ROLES[formation]?.[slot - 1]; }
export function roleChoicesAt(formation, slot, shape) { return slot < 1 || slot > 10 ? [] : shape !== undefined ? shapeSlotsOf(shape)[slot].opts.slice() : roleOptionsOf(formation, slot); }
const roleOptionsOf = (formation, slot) => { try { return roleOptionsF(formation, slot); } catch { return []; } };
const latAt = (formation, slot, shape) => (shape !== undefined ? shape[slot][1] : FORMATIONS[formation][slot][1]);
// 枠 slot（0=GK〜10）の適性。選んだ役割（roles[slot]）があればその役割の適性（roleAptitude）、標準のままなら従来の位置の適性（並びは従来と同じ）
// shape（自由な配置）のときも同じ（標準の役割は配置の位置から。標準のままなら位置名の適性）
export function slotAptitude(formation, slot, roles, player, shape) {
  return aptitudeAtRole(player.play.pos, formation, slot, slot >= 1 ? roles?.[slot] : undefined, shape);
}
// 持ち場 slot（1〜10）に、いま立っている役割。入力 teams[k].roles に、changes の zones の roles（時刻の順に、t 以前のもの）を重ねる。標準のままの枠は標準の役割
export function currentRoles(input, k = 0, t = Infinity, events = []) {
  const f = input.teams[k].formation, sh = input.teams[k].shape, out = {};
  for (let s = 1; s <= 10; s++) { const r = stdRoleAt(f, s, sh); if (r) out[s] = r; } // 自由な配置は配置の位置の標準の役割（B2′）
  const apply = roles => { if (roles) for (const [s, r] of Object.entries(roles)) out[s] = r; };
  apply(input.teams[k].roles);
  const red = events.find(e => e[0] <= t && e[1] === EV.CARD && e[2] === k && e[4] >= 2);
  const changes = input.changes.filter(c => c.type === 'zones' && c.k === k && c.t <= t && c.roles);
  if (red) changes.push({ t: red[0], roles: input.teams[k].zones10?.[red[3] % 11]?.roles });
  for (const c of changes.sort((a,b)=>a.t-b.t)) apply(c.roles);
  return out;
}
// 選手の位置ごとの適性 pos（0〜20）での、持ち場 slot（役割 role）の適性。標準の役割なら従来の位置の適性
export function aptitudeAtRole(pos, formation, slot, role, shape) {
  const std = stdRoleAt(formation, slot, shape);
  if (!role || role === std || slot < 1) return pos?.[slotPositions(formation, shape)[slot]] || 0;
  return roleAptitude(role, pos || {}, latAt(formation, slot, shape));
}
// 試合の入力の選手（bySlot・pos を持つ）が、持ち場 slot で役割 role を担うときの能力。標準の役割なら bySlot[slot] そのもの。
// 技術・判断の項目（AB.CON まで）は、適性の倍率（0.8 + 適性/100）の比で替える（調子・疲労の補正は bySlot に入っている）
export function abilityAtRole(player, formation, slot, role, shape) {
  const base = (player.bySlot?.[slot] ?? player.ab).slice();
  if (!player.pos || slot < 1) return base;
  const std = stdRoleAt(formation, slot, shape);
  if (!role || role === std) return base;
  const oldF = .8 + aptitudeAtRole(player.pos, formation, slot, std, shape) / 100, newF = .8 + aptitudeAtRole(player.pos, formation, slot, role, shape) / 100;
  return base.map((v, i) => i <= AB.CON ? v * newF / oldF : v);
}
// 控えの人数（SHO 2026-12-14）。高校監督 9・日本代表 15（招集した先発以外の全員）。サクセスは sim/success の BENCH_SIZE（7）
export const BENCH_SCHOOL = 9, BENCH_NATIONAL = 15;
export const benchSize = state => (state.national ? BENCH_NATIONAL : BENCH_SCHOOL);
// いま埋める人数（先発+控え）。部員が足りなければ出られる人数まで（下限は従来の 18）
export const selectionSize = (state, eligible = () => true) =>
  Math.max(18, Math.min(11 + benchSize(state), ownPlayers(state).filter(isActivePlayer).filter(eligible).length));
// 控え枠それぞれに任意で付けるポジション（保存は club.lineup.benchPos＝長さ7〜15。7 は版31以前。null・空＝未設定で従来どおり）
export const BENCH_POSITIONS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'LW', 'RW', 'AM', 'FW'];
export const normBenchPos = x => (Array.isArray(x) && x.length >= 7 && x.length <= BENCH_NATIONAL && x.every(v => v === null || v === undefined || BENCH_POSITIONS.includes(v))
  ? (x.some(Boolean) ? x.map(v => v || null) : undefined) : undefined);
// 枠のポジション pos に合う選手を pool から選ぶ。GKの枠はGK、それ以外はGK以外を優先し、適性（play.pos）の高い順
function benchPick(pool, pos, tie = () => 0) {
  const gkSlot = pos === 'GK', sp = pool.filter(p => (primaryPosition(p) === 'GK') === gkSlot), cand = sp.length ? sp : pool;
  return cand.slice().sort((a, b) => (b.play.pos[pos] || 0) * regPickFactor(b, pos) - (a.play.pos[pos] || 0) * regPickFactor(a, pos) || tie(b) - tie(a) || a.id.localeCompare(b.id))[0];
}
// 控え枠 i（0 始まり）のポジションを変えたとき、その枠にスタメン外の適性最上位の選手を置く（他の控え枠にいればその枠と入れ替える）
export function placeBench(state, selection, i, pos, eligible = () => true) {
  const next = Array.from({ length: Math.max(selectionSize(state, eligible), 12 + i) }, (_, n) => selection[n] ?? null);
  if (!pos) return next;
  const starters = new Set(next.slice(0, 11)), pool = ownPlayers(state).filter(isActivePlayer).filter(eligible).filter(p => !starters.has(p.id));
  const pick = pool.length ? benchPick(pool, pos, p => selectionScore(p, pos)) : null;
  if (!pick || next[11 + i] === pick.id) return next;
  const other = next.indexOf(pick.id, 11);
  if (other >= 0) next[other] = next[11 + i];
  next[11 + i] = pick.id;
  return next;
}
export function positionFactor(player, pos) { return .8 + (player.play.pos[pos] || 0) / 100; }
// 利き足・逆足精度（E3-a の入口）: body.foot（'left'/'right'）→ -1/+1、body.weak（1〜10。無ければ入れない）→ 0〜1。エンジンは E3-b まで使わない
export function footInput(p) {
  const b = p.play?.body, o = {};
  if (b?.foot === 'left') o.foot = -1; else if (b?.foot === 'right') o.foot = 1;
  if (Number.isFinite(b?.weak)) o.weak = Math.max(0, Math.min(1, b.weak / 10));
  return o;
}
export function engineAbilities(player, pos, boost = 0) {
  const factor = positionFactor(player, pos);
  // 上限は丸めない（調子 +20% で 20 超もそのまま渡す。エンジンは線形の実効値 effVec で受け、NaN・非決定・復元不一致が出ないことを24まで確認済み）。下限は 0。
  // 技術10項目と判断DEC/VIS/OFF/POS/ANT/CMP/CONのみ。運動量・気質・GK・身体は維持。
  return player.play.ab.map((value, i) => Math.max(0, value / 10 * (i <= AB.CON ? factor : 1) * conditionFactor(player,i,boost)));
}
// 位置の列（GK・守備・中盤・前線）。本職か登録位置が枠と2列以上違う配置は、代わりがいないときだけ
const LINE = { GK: 0, CB: 1, LB: 1, RB: 1, DM: 2, CM: 2, AM: 2, LW: 3, RW: 3, FW: 3 };
const farFrom = (p, pos) => [primaryPosition(p), regPosition(p)].every(x => !x || Math.abs(LINE[x] - LINE[pos]) >= 2);
// 全体で最良の11人（枠順のID）。優先は ①GK枠は本職・他の枠はGK以外 ②2列違いが少ない ③点数の合計
function assignStarters(pool, slots, score) {
  const players = pool.slice().sort((a, b) => a.id.localeCompare(b.id)), n = slots.length, full = (1 << n) - 1;
  const best = new Float64Array(full + 1).fill(-Infinity), from = [];
  best[0] = 0;
  for (const p of players) {
    const value = slots.map(pos => score(p, pos) - ((primaryPosition(p) === 'GK') !== (pos === 'GK') ? 1e8 : farFrom(p, pos) ? 1e5 : 0));
    const slotOf = new Int8Array(full + 1).fill(-1);
    for (let mask = full; mask >= 0; mask--) for (let i = 0; i < n; i++) {
      if (!(mask >> i & 1)) continue;
      const total = best[mask ^ 1 << i] + value[i];
      if (total > best[mask]) { best[mask] = total; slotOf[mask] = i; }
    }
    from.push(slotOf);
  }
  const out = Array(n);
  for (let k = players.length - 1, mask = full; k >= 0; k--) { const i = from[k][mask]; if (i >= 0) { out[i] = players[k].id; mask ^= 1 << i; } }
  return out;
}
export function automaticLineup(state, formation = '4-4-2', eligible = () => true, mode = 'base', benchPos, shape) {
  const score = (p,pos) => baseScore(p,pos)*regPickFactor(p,pos);
  const baseScore = (p,pos) => {
    const ability = positionScore(p,pos)*positionFactor(p,pos);
    if (mode==='base') return ability;
    const {fatigue}=p.play.cond;
    if (mode==='experience') return (1-fatigue/120)*(1+p.play.pos[pos]/20)/(1+p.play.season.min/180)*(1+(p.play.cond.concerns?.playingTime??0)/40);
    return selectionScore(p,pos);
  };
  const pool = ownPlayers(state).filter(isActivePlayer).filter(eligible), selected = [];
  if (pool.length < 11) throw new Error('出場可能な選手が11人未満です');
  // B135: 枠を順に埋めると先の枠が他の位置の本職を取るので、11枠をまとめて割り当てる
  selected.push(...assignStarters(pool, slotPositions(formation, shape), score));
  const rest = pool.filter(p => !selected.includes(p.id)).sort((a, b) =>
    (b.play.pos.GK === 20 ? 1 : 0) - (a.play.pos.GK === 20 ? 1 : 0) || baseScore(b,primaryPosition(b))-baseScore(a,primaryPosition(a)));
  const reserveGK = rest.find(p => p.play.pos.GK === 20), bp = normBenchPos(benchPos);
  // 日本代表の控えは招集した先発以外の全員なので、外野手のあとに残りのGK（第3GK）も入れる（SHO 2026-12-23）
  const moreGK = state.national ? rest.filter(p => p.play.pos.GK === 20 && p !== reserveGK).map(p => p.id) : [];
  if (!bp) return [...selected, ...(reserveGK ? [reserveGK.id] : []), ...rest.filter(p => p.play.pos.GK !== 20).map(p => p.id), ...moreGK].slice(0, 11 + benchSize(state));
  // 枠にポジションがあれば、残りの選手からその適性順に置く。ポジションのない枠は従来の並び（控えGK→能力順）
  const n = benchSize(state), bench = Array(n).fill(null), left = rest.slice();
  bp.slice(0, n).forEach((pos, i) => { if (!pos || !left.length) return; const pick = benchPick(left, pos, p => score(p, pos)); bench[i] = pick.id; left.splice(left.indexOf(pick), 1); });
  const gkIn = bench.some(id => id && state.persons[id].play.pos.GK === 20), seq = [...(!gkIn && left.includes(reserveGK) ? [reserveGK] : []), ...left.filter(p => p.play.pos.GK !== 20 && p !== reserveGK), ...left.filter(p => p.play.pos.GK === 20 && p !== reserveGK)];
  const seen = new Set(seq.map(p => p.id));
  const tail = [...seq, ...left.filter(p => !seen.has(p.id))];
  for (let i = 0; i < n; i++) if (!bench[i] && tail.length) bench[i] = tail.shift().id;
  return [...selected, ...bench.filter(Boolean)];
}
export const selectionScore=(p,pos)=>positionScore(p,pos)*positionFactor(p,pos)*(1-p.play.cond.fatigue/150)*(1+p.play.cond.form*FORM_SELECT)*moodMatchFactor(p);
// 保存済みのスタメン・控えを残し、出場できない席だけを入れ替える（保存データは書き換えない）。
// 先発の欠員は控え→ベンチ外の順に、その席（役割）の適性が高い選手で埋め、控えの欠員はベンチ外から補う。無理なら null（呼び出し側が自動選出）
export function repairLineup(state, formation, roles, saved, eligible, benchPos, shape) {
  const bp = normBenchPos(benchPos);
  const max = 11 + benchSize(state);
  if (saved.length < 18 || saved.length > max || new Set(saved).size !== saved.length) return null;
  const ok = id => { const p = state.persons[id]; return !!p && p.school === state.ownSchool && isActivePlayer(p) && eligible(p); };
  const sel = Array.from({ length: Math.max(saved.length, selectionSize(state, eligible)) }, (_, i) => (ok(saved[i]) ? saved[i] : null));
  const outside = () => ownPlayers(state).filter(isActivePlayer).filter(eligible).filter(p => !sel.includes(p.id));
  const isGK = p => primaryPosition(p) === 'GK';
  const at = slotPositions(formation, shape);
  const best = (pool, slot) => pool.slice().sort((a, b) => slotAptitude(formation, slot, roles, b, shape) * regPickFactor(b, at[slot]) - slotAptitude(formation, slot, roles, a, shape) * regPickFactor(a, at[slot]) || a.id.localeCompare(b.id))[0];
  for (let slot = 0; slot < 11; slot++) {
    if (sel[slot]) continue;
    const fit = pool => { const sp = pool.filter(p => (slot === 0) === isGK(p)); return sp.length ? sp : (slot === 0 ? [] : pool); };
    let pick = null, fromSub = -1;
    const subs = fit(sel.slice(11).filter(Boolean).map(id => state.persons[id]));
    if (subs.length) { pick = best(subs, slot); fromSub = sel.indexOf(pick.id); }
    else { const out = fit(outside()); if (out.length) pick = best(out, slot); }
    if (!pick) return null;
    if (fromSub >= 0) sel[fromSub] = null;
    sel[slot] = pick.id;
  }
  const rest = outside().sort((a, b) => (isGK(b) ? 1 : 0) - (isGK(a) ? 1 : 0) || selectionScore(b, primaryPosition(b)) - selectionScore(a, primaryPosition(a)) || a.id.localeCompare(b.id));
  for (let i = 11; i < sel.length; i++) {
    if (sel[i]) continue;
    const hasGK = sel.slice(11).some(id => id && isGK(state.persons[id]));
    const pick = (bp?.[i - 11] && rest.length ? benchPick(rest, bp[i - 11], p => selectionScore(p, bp[i - 11])) : null) || (hasGK ? rest.find(p => !isGK(p)) : null) || rest[0];
    if (!pick) { if (sel.filter(Boolean).length >= 18) break; return null; }
    rest.splice(rest.indexOf(pick), 1);
    sel[i] = pick.id;
  }
  return sel.filter(Boolean);
}
export function baseSetup(state, eligible = () => true) {
  const tactic = state.club.tactics.find(t => t.id === state.club.lineup.tactic);
  const preset = presetSetup(state, tactic), { formation, shape } = preset;
  const saved = [...Array.from({ length: 11 }, (_, i) => state.club.lineup.starters[i]), ...state.club.lineup.subs];
  const roles0 = preset.roles;
  const usable = saved.length >= 18 && saved.length <= 11 + benchSize(state) && new Set(saved).size === saved.length && saved.every(id => state.persons[id]?.school === state.ownSchool && isActivePlayer(state.persons[id]) && eligible(state.persons[id]));
  // 版31以前の控え7人は、並びを残して足りない控えだけを足す（repairLineup。保存は書き換えない）
  const selection = (usable && saved.length >= selectionSize(state, eligible) && saved) ||
    ((usable || arguments.length > 1) && repairLineup(state, formation, roles0, saved, eligible, state.club.lineup.benchPos, shape)) ||
    automaticLineup(state, formation, eligible, 'base', state.club.lineup.benchPos, shape);
  const benchPos = normBenchPos(state.club.lineup.benchPos);
  return { ...preset, selection, ...(benchPos ? { benchPos } : {}) };
}

// 保存済みの自由な配置（tactic.shape.pos。SCHEMA 24〜）。不正なら捨てて従来の陣形。陣形の名前は近い陣形にそろえる
// 表 zones は配置のときも持つ（SCHEMA 28〜。番号は配置の順番。L3-2）
function presetSetup(state, tactic) {
  const shape = validShape(tactic?.shape?.pos);
  const formation = shape ? shapeNearest(shape).name : tactic?.shape?.def || '4-4-2';
  const roles = savedRoles(formation, shape ? tactic?.shape?.roles : tactic?.roles, shape); // 自由な配置の役割は tactic.shape.roles（SCHEMA 27〜。番号は配置の順番）
  const instr = instrOf({ instr: Object.fromEntries(Object.entries(tactic?.instr || {}).filter(([id]) => state.persons[id])) });
  return { formation, tactics: normTactics(tactic?.team), ...matchPlanFields(tactic || {}),
    ...(tactic?.zones ? { zones: structuredClone(tactic.zones) } : {}), ...(instr ? { instr } : {}), ...(roles ? { roles } : {}), ...(shape ? { shape: structuredClone(shape) } : {}) };
}

// 層3 L3-2（docs/design/zones-layer3.md）: 自由な配置の局面の立ち位置（表 zones。番号は配置の順番）。
// 表が「位置から自動」（shapeZones）と同じなら undefined（保存しない）
const sameZones = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const orAuto = (z, shape) => (z && !sameZones(z, shapeZones(shape)) ? z : undefined);
function copyRows(dst, src, slots) {
  const out = { att: dst.att.map(q => q.slice()), def: dst.def.map(q => q.slice()) };
  for (const side of ['att', 'def']) for (let q = 0; q < 3; q++) for (const s of slots) out[side][q][s - 1] = src[side][q][s - 1];
  return out;
}
// 配置を動かしたとき: 動かした選手（位置が変わった番号）の行だけ「位置から自動」に戻す（SHO 2026-12-11）。表が無ければ undefined のまま
export function movedShapeZones(zones, prev, next) {
  if (!zones) return undefined;
  const moved = []; for (let s = 1; s <= 10; s++) if (!prev?.[s] || prev[s][0] !== next[s][0] || prev[s][1] !== next[s][1]) moved.push(s);
  return orAuto(moved.length ? copyRows(zones, shapeZones(next), moved) : zones, next);
}
// 「役割らしく」: 選んだ番号（slots。省略＝全員）の行を、位置から自動の行を役割の差だけずらした行（engine/zones.js の shapeRoleZones）にする。
// 何度押しても同じ。標準の役割の選手は位置から自動の行。ほかの選手の行は変えない
export function roleLikeZones(shape, zones, roles, slots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
  const auto = shapeZones(shape), full = shapeRoleZones(shape, auto, roles);
  return orAuto(copyRows(zones || auto, full, slots), shape);
}
// 1人を「位置から自動」に戻す
export function autoShapeZones(shape, zones, slots) { return zones ? orAuto(copyRows(zones, shapeZones(shape), slots), shape) : undefined; }

export function loadTacticPreset(state, { selection, benchPos }, tactic) {
  return { ...presetSetup(state, tactic), selection, ...(benchPos ? { benchPos } : {}) };
}
export const hasStartingEleven=selection=>selection.length>=11&&selection.slice(0,11).every(Boolean);

// 個人指示（試合ごと。setup.instr = {選手id: {stay, shoot, free, mark}}）と特性の、エンジン入力への変換
export const INSTR_KEYS = ['stay', 'shoot', 'free'];
const TRAIT_IDS = new Set(TRAITS.map(t => t.id));
export const playerTraits = p => (Array.isArray(p.play.traits) ? p.play.traits : []).filter((id, i, a) => TRAIT_IDS.has(id) && a.indexOf(id) === i).slice(0, MAX_TRAITS);
export function normInstr(x) {
  if (!x || typeof x !== 'object') return undefined;
  const o = {};
  for (const k of INSTR_KEYS) if (x[k]) o[k] = x[k];
  if (x.mark) o.mark = x.mark;
  return Object.keys(o).length ? o : undefined;
}
function validInstr(i) {
  return !!i && typeof i === 'object' && INSTR_KEYS.every(k => i[k] === undefined || (Number.isFinite(i[k]) && i[k] >= -1 && i[k] <= 1)) &&
    (i.mark === undefined || (Number.isInteger(i.mark) && i.mark >= 0 && i.mark <= 10));
}
// 個人指示は選手個人に付く（スタメンから外れても残る）。指示のある選手だけの表（なければ undefined）
export function instrOf(setup) {
  const o = {};
  for (const [id, x] of Object.entries(setup.instr || {})) { const i = normInstr(x); if (i) o[id] = i; }
  return Object.keys(o).length ? o : undefined;
}
// 役割の選択（setup.roles = {スロット番号: 役割}。標準の役割は持たない）。不正は例外。変えたスロットだけの表（なければ undefined）
// shape（自由な配置）があれば番号は配置の順番で、選べる役割は配置の位置から（B2′。エンジンの resolveShapeRoles と同じ）
export function normRoles(formation, roles, shape) {
  const o = {};
  for (const r of (shape !== undefined ? resolveShapeRoles(shape, roles) : resolveRoles(formation, roles))) o[r.slot] = r.role;
  return Object.keys(o).length ? o : undefined;
}
// 保存済みの役割は、陣形と合わなければ捨てる（旧セーブ・陣形変更の取りこぼし）
const savedRoles = (formation, roles, shape) => { try { return normRoles(formation, roles, shape); } catch { return undefined; } };
export function validateSetup(state, setup, match=false) {
  if (setup.shape !== undefined) {
    let n; try { n = shapeNearest(setup.shape); } catch (e) { throw new Error('配置が不正です: ' + e.message); }
    if (setup.formation !== n.name) throw new Error('配置と陣形の名前が合いません');
  }
  if (setup.roles !== undefined) { try { normRoles(setup.formation, setup.roles, setup.shape); } catch (e) { throw new Error('役割が不正です: ' + e.message); } }
  if(!validSetPieces(setup.setp)||!validTenZones(setup.zones10))throw new Error('セットプレー・退場時配置が不正です');
  if (setup.instr !== undefined && (!setup.instr || typeof setup.instr !== 'object' || Object.entries(setup.instr).some(([id, i]) => !state.persons[id] || !validInstr(i)))) throw new Error('個人指示が不正です');
  if (setup.benchPos !== undefined && !normBenchPos(setup.benchPos) && !(Array.isArray(setup.benchPos) && setup.benchPos.length >= 7 && setup.benchPos.length <= BENCH_NATIONAL && setup.benchPos.every(v => !v))) throw new Error('控えのポジションが不正です');
  slotPositions(setup.formation);
  if(!validZones(setup.zones,ZONE_ROWS))throw new Error('ゾーン配置が不正です');
  const min=match?11:18;
  if (!Array.isArray(setup.selection) || setup.selection.length<min || setup.selection.length>11+benchSize(state) || new Set(setup.selection).size!==setup.selection.length ||
      setup.selection.some(id=>state.persons[id]?.school!==state.ownSchool||!state.persons[id]?.play||!isActivePlayer(state.persons[id])||
        match&&!matchAvailable(state.persons[id],state.clock.day))) throw new Error(match?'出場可能なスタメン11人と控えを重複なく選んでください':`出場可能なスタメン11人・控え${benchSize(state)}人を重複なく選んでください`);
}
// 戦術プリセットの枠。枠 n の id（1=基本戦術。保存形式は従来のまま: club.tactics は id と name を持つ配列で、枠の番号は id から決まる）
export const TACTIC_PRESET_LIMIT = 12;
export const tacticSlotId = n => (n === 1 ? 'base' : `preset-${n}`);
export const tacticSlotNo = id => (id === 'base' ? 1 : /^preset-([2-9]|[1-9]\d)$/.test(id) ? Number(id.slice(7)) : 0);
const FULL_MSG = `戦術は${TACTIC_PRESET_LIMIT}つまで保存できます`;
export function saveBaseSetup(state, setup) {
  validateSetup(state, setup);
  const next = copyState(state), presets = next.club.tactics;
  const request = setup.preset;
  let id = request?.id ?? next.club.lineup.tactic ?? 'base';
  if (request?.add) {
    if (presets.length >= TACTIC_PRESET_LIMIT) throw new Error(FULL_MSG);
    id = Array.from({ length: TACTIC_PRESET_LIMIT }, (_, i) => tacticSlotId(i + 1)).find(candidate => !presets.some(t => t.id === candidate));
  }
  if (request?.id !== undefined && !presets.some(t => t.id === id) && (tacticSlotNo(id) < 1 || tacticSlotNo(id) > TACTIC_PRESET_LIMIT)) throw new Error('戦術の枠が不正です');
  const index = presets.findIndex(t => t.id === id);
  if (index === -1 && presets.length >= TACTIC_PRESET_LIMIT) throw new Error(FULL_MSG);
  const name = request?.name === undefined ? presets[index]?.name ?? '基本戦術' : request.name.trim();
  if (request?.name !== undefined && (!name || name.length > 24)) throw new Error('戦術名は1〜24文字で入力してください');
  if (request?.name !== undefined && presets.some(t => t.id !== id && t.name === name)) throw new Error('同じ名前の戦術があります');
  const free = setup.shape !== undefined; // 自由な配置: 位置を shape.pos・役割を shape.roles に（陣形の名前は近い陣形。SCHEMA 27〜）。陣形用の役割（tactic.roles）は持たない。表 zones は配置の番号で持つ（SCHEMA 28〜）
  const sroles = free ? normRoles(setup.formation, setup.roles, setup.shape) : undefined;
  const tactic = { id, name, shape: { atk: setup.formation, def: setup.formation, ...(free ? { pos: structuredClone(setup.shape), ...(sroles ? { roles: sroles } : {}) } : {}) }, roles: free ? {} : normRoles(setup.formation, setup.roles) || {},
    team: normTactics(setup.tactics), ...(setup.zones?{zones:structuredClone(setup.zones)}:{}), ...(instrOf(setup)?{instr:instrOf(setup)}:{}), setp: {}, ...matchPlanFields(setup), plan: [] };
  if (index === -1) presets.push(tactic);
  else presets[index] = tactic;
  next.club.lineup = { tactic: id, starters: Object.fromEntries(setup.selection.slice(0, 11).map((p, i) => [i, p])), subs: setup.selection.slice(11), ...(normBenchPos(setup.benchPos) ? { benchPos: normBenchPos(setup.benchPos) } : {}) };
  const previous = tacticKey(state);
  const changed = previous !== setup.formation ? state.clock.day : state.club.lineup.formationChangedDay;
  if (changed !== undefined) next.club.lineup.formationChangedDay = changed;
  return next;
}
// 枠だけを書く（便B）。試合用の枠・スタメン・控えは変えない。書く形は saveBaseSetup の club.tactics と同じ
export function saveTacticSlot(state, setup) {
  const next = saveBaseSetup(state, setup);
  next.club.lineup = structuredClone(state.club.lineup);
  return next;
}
// 枠の名前だけを変える（中身は変えない）
export function renameTacticSlot(state, id, value) {
  const name = String(value).trim();
  if (!name || name.length > 24) throw new Error('戦術名は1〜24文字で入力してください');
  if (state.club.tactics.some(t => t.id !== id && t.name === name)) throw new Error('同じ名前の戦術があります');
  const next = copyState(state), tactic = next.club.tactics.find(t => t.id === id);
  if (!tactic) throw new Error('その枠は空です');
  tactic.name = name;
  return next;
}
// プリセットの削除。使用中を消すときは、残りの先頭の戦術に切り替える（先発・控えはそのまま）。最後の1つは消せない
export function deleteTacticPreset(state, id) {
  const presets = state.club.tactics;
  if (!presets.some(t => t.id === id)) throw new Error('その枠は空です');
  if (presets.length <= 1) throw new Error('最後の1つは削除できません');
  const next = copyState(state);
  next.club.tactics = presets.filter(t => t.id !== id);
  if (state.club.lineup.tactic !== id) return next;
  const fallback = next.club.tactics[0];
  return saveBaseSetup(next, { ...loadTacticPreset(state, baseSetup(state), fallback), preset: { id: fallback.id } });
}
// 自校の試合の天候・風（日付と会場から。試合前の予報も同じ値）
export const highSchoolWeather = (state, day, venue) => matchWeather({ seed: state.meta.seed, month: calendar(day).month, day, venue });
export function prepareFriendly(state, setup) {
  validateSetup(state, setup,true);
  const id = `m${state.meta.nextId.m.toString(36)}`;
  const seed = hash4(state.meta.seed, PURPOSE.match, hashStr(id), state.clock.day);
  const free = setup.shape !== undefined, positions = slotPositions(setup.formation, setup.shape);
  const coh = cohesionInput(state, setup.selection, setup.tactics); // 戦術浸透（チーム指示のスタイル）・連携（古いセーブは無し＝従来どおり）
  const boost = teamMoodBoostOf(state); // 女性マネージャー＋主将の下駄（自校の選手だけ。B100 段2）
  const person = (id, pos) => {
    const p = state.persons[id];
    const traits = playerTraits(p), instr = normInstr(setup.instr?.[id]), fam = coh?.fam[id];
    return { id, name: p.name.join(' '), no: p.play.no, inj:p.pers.inj, ...footInput(p), ab: engineAbilities(p, pos, boost), ...(traits.length ? { traits } : {}), ...(instr ? { instr } : {}), ...(fam !== undefined ? { fam } : {}),
      // 控えをどの位置へ投入しても、その位置の適性を反映できる。元の能力は保存状態で不変。
      bySlot: positions.map(pos => engineAbilities(p, pos, boost)), pos: { ...p.play.pos } };
  };
  // 自由な配置: teams[0].shape に位置、formation は近い陣形の名前。編集した表（zones。配置の番号）があれば渡す（L3-2）。退場時の表（zones10）は入れない。役割は shape の番号で roles に（B2′）
  const plan = matchPlanFields(setup,true); if (free) delete plan.zones10;
  const roles = normRoles(setup.formation, setup.roles, setup.shape);
  const home = { formation: setup.formation, ...(free ? { shape: structuredClone(setup.shape) } : {}), tactics: normTactics(setup.tactics), ...plan, ...(setup.zones?{zones:structuredClone(setup.zones)}:{}), ...(roles?{roles}:{}),
    players: setup.selection.slice(0, 11).map((id, i) => person(id, positions[i])),
    bench: setup.selection.slice(11).map(id => person(id, 'CM')), ...(coh?.link.length ? { link: coh.link } : {}) };
  // 仮相手。こちらの各位置の能力を土台にした固定の揺らぎ。実在校や未照合の校名は作らない。
  // 保存済みの架空名の素材を組み替える。Workerも読むこのモジュールに非同期I/Oを持ち込まない。
  const namePool=ownPlayers(state);
  const opponent = (p, index) => ({ id: `op${index}`, name: [namePool[hash4(seed,PURPOSE.opponent,index,1001)%namePool.length].name[0],
    namePool[hash4(seed,PURPOSE.opponent,index,1002)%namePool.length].name[1]].join(' '), no: index + 1,
    inj:50, ab: p.ab.map((a, k) => Math.max(1, Math.min(20, a + (hash4(seed, PURPOSE.opponent, index, k) % 11 - 5) / 10))) });
  const away = { formation: setup.formation, tactics: normTactics(),
    // 仮相手は下駄なしの能力を土台にする（女性マネージャーの効果は自校だけ）
    players: home.players.map((p, i) => opponent({ ab: engineAbilities(state.persons[p.id], positions[i]) }, i)), bench: home.bench.map((p, i) => opponent({ ab: engineAbilities(state.persons[p.id], 'CM') }, i + 11)) };
  for(const [i,p] of [...away.players,...away.bench].entries()){
    const traits=opponentTraits(seed,`practice:${id}:${i}`,i<11?positions[i]:i===11?'GK':positions[(i-11)%10+1],p.ab);
    if(traits.length)p.traits=traits;
  }
  const awayKit = schoolKit(null, `practice-${id}`); // ユニフォームの色（見た目だけ）
  return { id, day: state.clock.day, home: state.ownSchool, homeName: state.schools[state.ownSchool].name,
    awayName: '練習相手（仮）', awayKit: awayKit, venue: venueOf(state, null, 1, state.ownSchool), colors: matchKits([schoolKit(state.schools[state.ownSchool]), awayKit], 0), input: { seed, teams: [home, away], changes: [], rules: { ...RULES.league,injury:true }, ...highSchoolWeather(state, state.clock.day, venueOf(state, null, 1, state.ownSchool)) } };
}
export function completeFriendly(state, session, result) {
  if (session.day !== state.clock.day || session.home !== state.ownSchool || session.id !== `m${state.meta.nextId.m.toString(36)}` || state.matches[session.id]) throw new Error('試合の保存先が変わりました');
  if (!result.finished || result.engine !== ENGINE_VERSION || typeof result.check !== 'string') throw new Error('試合結果が未確定です');
  const next = copyState(state);
  const away = `s${next.meta.nextId.s.toString(36)}`, comp = `c${next.meta.nextId.c.toString(36)}`;
  next.meta.nextId.s++; next.meta.nextId.c++; next.meta.nextId.m++;
  next.meta.engineVersion = result.engine;
  next.schools[away] = { id: away, name: session.awayName, area: prefCode(next), kind: 'public', detail: 'lazy', roster: [], power: 0, ...(session.awayKit ? { kit: session.awayKit } : {}) };
  next.comps[comp] = { id: comp, kind: 'league', code: 'friendly', season: calendar(session.day).season, level: 0,
    teams: [next.ownSchool, away], rounds: [[session.id]], table: [], status: 'complete' };
  next.matches[session.id] = { id: session.id, comp, round: 1, day: session.day, home: session.home, away, venue: '練習場',
    res: { h: result.score[0], a: result.score[1], pk: null, et: false },
    own: { ...matchRecord(result), ...(session.colors ? { colors: structuredClone(session.colors) } : {}), ...(session.venue ? { venue: session.venue } : {}) } };
  recordTrainingMatch(next,result,session.id);
  return next;
}
export function matchRecord(result) {
  const input = structuredClone(result.input);
  for (const t of input.teams) for (const p of [...t.players, ...t.bench]) { delete p.bySlot; delete p.pos; }
  return { seed: input.seed, engine: result.engine, check: result.check,
    input: { lineups: input.teams.map(({ tactics, ...team }) => team), tactics: input.teams.map(t => t.tactics),
      changes: input.changes.map(({ t, ...action }) => [t, action]), rules: input.rules,
      ...weatherFields(input),
      ...(input.importance !== undefined ? { importance: input.importance } : {}) }, // 試合の重要度（気質の特性に効く。無いと再生で digest がずれる）
    // JSONは-0を0にする。保存前から揃え、生ログや試合計算には触れない。
    sum: { ev: result.events.map(e => e.map(n=>n===0?0:n)), st: { shots: result.shots, passes: null, possession: null }, pl: [] },
    ...(result.stats ? { stats: structuredClone(result.stats) } : {}),
    ...(result.extreme ? { extreme: structuredClone(result.extreme) } : {}) }; // 試合後データ（任意項目。古い記録には無い）
}
// 天候・風は任意項目（無い記録は無いまま＝従来と同じ再生）
const weatherFields = input => ({ ...(input.weather !== undefined ? { weather: input.weather } : {}), ...(input.wind !== undefined ? { wind: [...input.wind] } : {}) });
export function validRules(rules) {
  return !!rules && (rules.injury===undefined||typeof rules.injury==='boolean') && [...Object.values(RULES),...NATIONAL_RULES,INVITATION_GROUP_RULES,INVITATION_RANK_RULES].some(r => ['half','et','pk','ko','subs','subTimes'].every(k => r[k] === rules[k]));
}
export function replayInput(record) {
  const input = record?.own?.input;
  // 初期のローカル検証用記録も読める。配布済みv2セーブのmatchesは空。
  if (input?.teams) return withReplayNumbers(input);
  if (!Array.isArray(input?.lineups) || !Array.isArray(input.tactics) || !Array.isArray(input.changes) ||
      input.changes.some(c => !Array.isArray(c) || c.length !== 2 || !c[1] || typeof c[1] !== 'object')) return null;
  return withReplayNumbers({ seed: record.own.seed, teams: input.lineups.map((t, i) => ({ ...t, tactics: input.tactics[i] })),
    changes: input.changes.map(([t, action]) => ({ ...action, t })), rules: input.rules, ...weatherFields(input),
    ...(input.importance !== undefined ? { importance: input.importance } : {}) });
}
function withReplayNumbers(input) {
  if (!Array.isArray(input.teams)) return input;
  const teams = input.teams.map(t => {
    if (!Array.isArray(t?.players) || !Array.isArray(t.bench)) return t;
    const lineup = [...t.players, ...t.bench];
    if (!lineup.some(p => p && p.no === undefined)) return t;
    // 当時の記録だけから補う。現在の所属や登録番号には依存しない。
    const used = new Set(lineup.map(p => p?.no));
    const fill = (p, i) => {
      if (!p || p.no !== undefined) return p;
      const no = i < 11 && !used.has(i + 1) ? i + 1 : nextShirtNumber(used);
      used.add(no);
      return { ...p, no };
    };
    return { ...t, players: t.players.map(fill), bench: t.bench.map(p => fill(p, 11)) };
  });
  return { ...input, teams };
}
export function officialPlayerStats(state,year=null) {
  const totals=new Map();
  for(const record of Object.values(state.matches)) {
    const comp=state.comps[record.comp];
    if(!comp?.profile||!record.res||!record.own?.sum?.ev||(year!==null&&comp.season!==year))continue;
    const input=replayInput(record);
    if(!input?.rules)continue;
    for(const [id,stats] of matchPlayerStats(input,record.own.sum.ev)) {
      const sum=totals.get(id)||emptyMatchStats();
      for(const key of Object.keys(sum))sum[key]+=stats[key];
      totals.set(id,sum);
    }
  }
  return totals;
}
export function validMatchSummary(sum, input) {
  return !!sum && Array.isArray(sum.ev) && sum.ev.every(e => Array.isArray(e) && e.length >= 2 &&
    e.every(Number.isFinite) && Number.isInteger(e[0]) && e[0] >= 0 &&
    (e[1] !== 10 || (e.length === 6 || e.length===7&&e[6]===1&&e[5]===1) && [0, 1].includes(e[2]) && Number.isInteger(e[3]) && e[3] >= 0 && e[3] < 11 &&
      Number.isInteger(e[4]) && e[4] >= 0 && e[4] < input.teams[e[2]].bench.length && [0, 1].includes(e[5])) &&
    (e[1]!==17||e.length===6&&[0,1].includes(e[2])&&Number.isInteger(e[3])&&e[3]>=e[2]*11&&e[3]<e[2]*11+11&&[1,2,3].includes(e[4])&&[0,1,2].includes(e[5])) &&
    (e[1]!==2||e.length===4||e.length===9&&[0,1].includes(e[2])&&e[4]>=0&&e[4]<=1&&[0,1,2].includes(e[7])&&e[8]>=0&&e[8]<=1)) &&
    Array.isArray(sum.st?.shots) && sum.st.shots.length === 2 && sum.st.shots.every(n => Number.isInteger(n) && n >= 0);
}
// 読込時の検査。過去版の入力も同じ基本形式を使う。engine版が違う記録は要約だけ表示する。
// 調子の上乗せ（+20%まで）で 20 を超える値がある（engineAbilities は丸めない。エンジンは 24 まで確認済み）。
// 20 で弾くと試合が始められなかった（2026-12-26、長期の自動進行で「試合入力が不正です」）。
export const ABILITY_MAX = 24;
export function validMatchInput(input,engine=ENGINE_VERSION,checkRules=validRules) {
  return !!input && Number.isInteger(input.seed) && Array.isArray(input.teams) && input.teams.length === 2 &&
    input.teams.every(t => Object.hasOwn(FORMATIONS, t?.formation) && (t.shape===undefined||!!validShape(t.shape)) && (t.roles===undefined||!!savedRoles(t.formation,t.roles,t.shape)) && validSetPieces(t.setp) && validTenZones(t.zones10) && validZones(t.zones,engine<23?10:ZONE_ROWS) && Array.isArray(t.players) && t.players.length === 11 &&
      Array.isArray(t.bench) && t.bench.length <= BENCH_NATIONAL && [...t.players, ...t.bench].every(p =>
        typeof p?.id === 'string' && typeof p.name === 'string' && Number.isInteger(p.no) && p.no > 0 &&
        (p.inj===undefined||Number.isFinite(p.inj)&&p.inj>=0&&p.inj<=100) &&
        Array.isArray(p.ab) && p.ab.length === NAB && p.ab.every(a => Number.isFinite(a) && a >= 0 && a <= ABILITY_MAX)&&
        (p.traits===undefined||Array.isArray(p.traits)&&p.traits.length<=MAX_TRAITS&&new Set(p.traits).size===p.traits.length&&p.traits.every(id=>TRAIT_IDS.has(id))))) &&
    (input.weather===undefined||input.weather===0||input.weather===1) &&
    (input.wind===undefined||Array.isArray(input.wind)&&input.wind.length===2&&input.wind.every(v=>Number.isFinite(v)&&Math.abs(v)<=20)) &&
    checkRules(input.rules) && Array.isArray(input.changes) &&
    input.changes.every(c => Number.isSafeInteger(c.t) && c.t >= 0 && (c.k === 0 || c.k === 1) && validChange(c, input, engine)); // 試合中の変更（交代・指示・配置・入れ替え）
}
const validAb = x => Array.isArray(x) && x.length === NAB && x.every(Number.isFinite);
// 決定的場面の選択（B29・E4-a）。engine/match.js の choiceCheck と同じ範囲（保存形式は変えず、検査だけ aim・kind・push に対応）
const SHOT_KIND = ['normal', 'power', 'place'], PASS_KIND = ['foot', 'space', 'lob']; // 'curve' は選べない（S-c）
function validChoiceChange(c) {
  if (!(Number.isInteger(c.slot) && c.slot >= 1 && c.slot <= 10 && ['shot', 'pass', 'dribble', 'auto'].includes(c.choice))) return false;
  if (c.push !== undefined && c.push !== 1) return false;
  if (c.line !== undefined) return c.aim === undefined && c.kind === undefined && lineBad(c.choice, c.line) === null; // 引いた線（検査はエンジンと同じ関数）
  if (c.aim === undefined && c.kind === undefined) return true;
  if (c.choice === 'auto') return false;
  if (c.aim !== undefined && !Number.isInteger(c.aim)) return false;
  if (c.choice === 'shot') return (c.aim === undefined || c.aim >= 0 && c.aim <= 5) && (c.kind === undefined || SHOT_KIND.includes(c.kind));
  if (c.choice === 'pass') return (c.aim === undefined || c.aim >= 0 && c.aim <= 10) && (c.kind === undefined || PASS_KIND.includes(c.kind));
  return (c.aim === undefined || c.aim >= 0 && c.aim <= 6) && c.kind === undefined; // dribble
}
function validChange(c, input, engine) {
  if (c.type === 'tac') return true;
  if (c.type === 'order') { try { orderCheck(c); return true; } catch { return false; } } // サクセスの守備の場面の指示（E4-b。検査はエンジンと同じ式。古い記録には無い）
  if (c.type === 'choice') return validChoiceChange(c); // 決定的場面の選択（B29。engine/match.js の setChoice。E4-a の aim・kind・push を含む）
  if (c.type === 'zones') { // 試合中の配置の変更。zones は省ける（役割だけの変更。E2）。roles・abs はエンジンの入力の形（{スロット: 役割}・{スロット: 能力}）
    const f = input.teams[c.k].formation, sh = input.teams[c.k].shape; // 自由な配置のチームも役割を変えられる（番号は配置の順番。B2′）
    if (!(c.gone === undefined || Number.isInteger(c.gone) && c.gone >= 0 && c.gone <= 10)) return false;
    if (c.zones === undefined ? c.roles === undefined || c.roles === null : !c.zones || !validZones(c.zones, engine < 23 ? 10 : ZONE_ROWS)) return false;
    if (c.roles !== undefined && c.roles !== null) { try { if (sh !== undefined) resolveShapeRoles(sh, c.roles); else resolveRoles(f, c.roles); } catch { return false; } }
    if (c.abs !== undefined && c.abs !== null && !(typeof c.abs === 'object' && Object.entries(c.abs).every(([k, a]) => Number.isInteger(+k) && +k >= 1 && +k <= 10 && validAb(a)))) return false;
    return true;
  }
  if (c.type === 'sub' || c.type === 'injsub') return Number.isInteger(c.slot) && c.slot >= 0 && c.slot < 11 && Number.isInteger(c.bench) && c.bench >= 0 && c.bench < input.teams[c.k].bench.length;
  if (c.type === 'swap') return [c.a, c.b].every(n => Number.isInteger(n) && n >= 0 && n <= 10) && c.a !== c.b && // 入れ替え（E2）。ab = [a に立つ選手の能力, b に立つ選手の能力]
    (c.ab === undefined || c.ab === null || Array.isArray(c.ab) && c.ab.length === 2 && c.ab.every(x => x === null || validAb(x)));
  return c.type === 'instr' && Number.isInteger(c.slot) && c.slot >= 0 && c.slot < 11 && (c.instr === null || validInstr(c.instr)); // 試合中の個人指示の変更（null = 指示なし）
}
export function validExtremeRecap(scenes) {
  return scenes === undefined || Array.isArray(scenes) && scenes.every(e =>
    e && (e.k === 0 || e.k === 1) && Number.isSafeInteger(e.n) && e.n > 0 &&
    Number.isSafeInteger(e.start) && e.start >= 0 && Number.isSafeInteger(e.shot) && e.shot >= e.start &&
    ['T', 'C', 'TC'].includes(e.kind) && Number.isSafeInteger(e.tier) && e.tier >= 0 && typeof e.goal === 'boolean' &&
    Array.isArray(e.combos) && e.combos.every(Number.isSafeInteger) &&
    Array.isArray(e.players) && e.players.every(p => p && typeof p.id === 'string'));
}
export function validZones(zones,rows=ZONE_ROWS) {
  return zones===undefined || !!zones && ['att','def'].every(key=>Array.isArray(zones[key])&&zones[key].length===3&&
    zones[key].every(phase=>Array.isArray(phase)&&phase.length===10&&phase.every(s=>typeof s==='string'&&/^[0-9][a-e]( [0-9][a-e]){0,2}$/.test(s)&&s.split(' ').every(c=>+c[0]<rows)&&new Set(s.split(' ')).size===s.split(' ').length)));
}

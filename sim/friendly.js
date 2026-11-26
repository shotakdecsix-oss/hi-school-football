import { TRAITS, MAX_TRAITS } from '../data/traits.js';
import { venueOf } from './venue.js';
import { resolveRoles, roleAptitude, STD_ROLES } from '../data/roles.js';
import { FORMATIONS } from '../data/formations.js';
import { normTactics } from '../data/tactics.js';
import { RULES } from '../data/rules.js';
import { AB, NAB } from '../engine/abil.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import { hash4, hashStr } from '../engine/core/rng.js';
import { ownPlayers, roleScore, positionScore, primaryPosition, isActivePlayer } from './players.js';
import { PURPOSE } from './rng.js';
import { calendar } from './clock.js';
import { conditionFactor, recordTrainingMatch, matchPlayerStats, emptyMatchStats } from './training.js';
import {ZONE_ROWS} from './zoneLayout.js';
import {matchAvailable} from './injuries.js';
import { schoolKit, matchKits } from '../data/kits.js';
import {NATIONAL_RULES} from './seasonProfile.js';
import {moodMatchFactor} from './playerMood.js';
import {validSetPieces,validTenZones,matchPlanFields} from './matchPlans.js';
import {opponentTraits} from './traits.js';
import {cohesionInput} from './cohesion.js';

// FORMATIONSの役割・左右から、保存済みplay.posの位置へ変換する。
export function slotPositions(formation) {
  if (!Object.hasOwn(FORMATIONS, formation)) throw new Error('陣形が不正です');
  return FORMATIONS[formation].map(([, side, role]) =>
    ['GK', 'CB', side < 0 ? 'LB' : 'RB', 'DM', 'CM', side < 0 ? 'LW' : 'RW', 'AM', 'FW'][role]);
}
// 枠 slot（0=GK〜10）の適性。選んだ役割（roles[slot]）があればその役割の適性（roleAptitude）、標準のままなら従来の位置の適性（並びは従来と同じ）
export function slotAptitude(formation, slot, roles, player) {
  const pos = player.play.pos, std = slot >= 1 && STD_ROLES[formation]?.[slot - 1], role = slot >= 1 && roles?.[slot];
  if (!role || role === std) return pos[slotPositions(formation)[slot]] || 0;
  return roleAptitude(role, pos, FORMATIONS[formation][slot][1]);
}
export function positionFactor(player, pos) { return .8 + (player.play.pos[pos] || 0) / 100; }
export function engineAbilities(player, pos) {
  const factor = positionFactor(player, pos);
  // 技術10項目と判断DEC/VIS/OFF/POS/ANT/CMP/CONのみ。運動量・気質・GK・身体は維持。
  return player.play.ab.map((value, i) => Math.min(20,Math.max(0,value / 10 * (i <= AB.CON ? factor : 1) * conditionFactor(player,i))));
}
export function automaticLineup(state, formation = '4-4-2', eligible = () => true, mode = 'base') {
  const score = (p,pos) => {
    const ability = positionScore(p,pos)*positionFactor(p,pos);
    if (mode==='base') return ability;
    const {fatigue}=p.play.cond;
    if (mode==='experience') return (1-fatigue/120)*(1+p.play.pos[pos]/20)/(1+p.play.season.min/180)*(1+(p.play.cond.concerns?.playingTime??0)/40);
    return selectionScore(p,pos);
  };
  const pool = ownPlayers(state).filter(isActivePlayer).filter(eligible), selected = [];
  if (pool.length < 11) throw new Error('出場可能な選手が11人未満です');
  for (const pos of slotPositions(formation)) {
    const available=pool.filter(p=>!selected.includes(p.id));
    const specialized=available.filter(p=>pos==='GK'?primaryPosition(p)==='GK':primaryPosition(p)!=='GK');
    const candidates=specialized.length?specialized:available;
    candidates.sort((a, b) => score(b,pos)-score(a,pos)||a.id.localeCompare(b.id));
    selected.push(candidates[0].id);
  }
  const rest = pool.filter(p => !selected.includes(p.id)).sort((a, b) =>
    (b.play.pos.GK === 20 ? 1 : 0) - (a.play.pos.GK === 20 ? 1 : 0) || score(b,primaryPosition(b))-score(a,primaryPosition(a)));
  const reserveGK = rest.find(p => p.play.pos.GK === 20);
  return [...selected, ...(reserveGK ? [reserveGK.id] : []), ...rest.filter(p => p.play.pos.GK !== 20).map(p => p.id)].slice(0, 18);
}
export const selectionScore=(p,pos)=>positionScore(p,pos)*positionFactor(p,pos)*(1-p.play.cond.fatigue/150)*(1+p.play.cond.form*.03)*moodMatchFactor(p);
// 保存済みのスタメン・控えを残し、出場できない席だけを入れ替える（保存データは書き換えない）。
// 先発の欠員は控え→ベンチ外の順に、その席（役割）の適性が高い選手で埋め、控えの欠員はベンチ外から補う。無理なら null（呼び出し側が自動選出）
export function repairLineup(state, formation, roles, saved, eligible) {
  if (saved.length !== 18 || new Set(saved).size !== 18) return null;
  const ok = id => { const p = state.persons[id]; return !!p && p.school === state.ownSchool && isActivePlayer(p) && eligible(p); };
  const sel = saved.map(id => (ok(id) ? id : null));
  const outside = () => ownPlayers(state).filter(isActivePlayer).filter(eligible).filter(p => !sel.includes(p.id));
  const isGK = p => primaryPosition(p) === 'GK';
  const best = (pool, slot) => pool.slice().sort((a, b) => slotAptitude(formation, slot, roles, b) - slotAptitude(formation, slot, roles, a) || a.id.localeCompare(b.id))[0];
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
  for (let i = 11; i < 18; i++) {
    if (sel[i]) continue;
    const hasGK = sel.slice(11).some(id => id && isGK(state.persons[id]));
    const pick = (hasGK ? rest.find(p => !isGK(p)) : null) || rest[0];
    if (!pick) return null;
    rest.splice(rest.indexOf(pick), 1);
    sel[i] = pick.id;
  }
  return sel;
}
export function baseSetup(state, eligible = () => true) {
  const tactic = state.club.tactics.find(t => t.id === state.club.lineup.tactic);
  const formation = tactic?.shape?.def || '4-4-2';
  const saved = [...Array.from({ length: 11 }, (_, i) => state.club.lineup.starters[i]), ...state.club.lineup.subs];
  const roles0 = savedRoles(formation, tactic?.roles);
  const out = { formation, tactics: normTactics(tactic?.team), ...matchPlanFields(tactic||{}), ...(tactic?.zones?{zones:structuredClone(tactic.zones)}:{}),
    selection: saved.length === 18 && new Set(saved).size === 18 && saved.every(id => state.persons[id]?.school === state.ownSchool && isActivePlayer(state.persons[id]) && eligible(state.persons[id]))
      ? saved : (arguments.length > 1 && repairLineup(state, formation, roles0, saved, eligible)) || automaticLineup(state, formation, eligible) };
  const instr = instrOf({ instr: tactic?.instr }), roles = savedRoles(formation, tactic?.roles);
  return { ...out, ...(instr ? { instr } : {}), ...(roles ? { roles } : {}) };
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
export function normRoles(formation, roles) {
  const o = {};
  for (const r of resolveRoles(formation, roles)) o[r.slot] = r.role;
  return Object.keys(o).length ? o : undefined;
}
// 保存済みの役割は、陣形と合わなければ捨てる（旧セーブ・陣形変更の取りこぼし）
const savedRoles = (formation, roles) => { try { return normRoles(formation, roles); } catch { return undefined; } };
export function validateSetup(state, setup, match=false) {
  if (setup.roles !== undefined) { try { normRoles(setup.formation, setup.roles); } catch (e) { throw new Error('役割が不正です: ' + e.message); } }
  if(!validSetPieces(setup.setp)||!validTenZones(setup.zones10))throw new Error('セットプレー・退場時配置が不正です');
  if (setup.instr !== undefined && (!setup.instr || typeof setup.instr !== 'object' || Object.entries(setup.instr).some(([id, i]) => !state.persons[id] || !validInstr(i)))) throw new Error('個人指示が不正です');
  slotPositions(setup.formation);
  if(!validZones(setup.zones,state.meta.schemaVersion<9?10:ZONE_ROWS))throw new Error('ゾーン配置が不正です');
  const min=match?11:18;
  if (!Array.isArray(setup.selection) || setup.selection.length<min || setup.selection.length>18 || new Set(setup.selection).size!==setup.selection.length ||
      setup.selection.some(id=>state.persons[id]?.school!==state.ownSchool||!state.persons[id]?.play||!isActivePlayer(state.persons[id])||
        match&&!matchAvailable(state.persons[id],state.clock.day))) throw new Error(match?'出場可能なスタメン11人と控えを重複なく選んでください':'出場可能なスタメン11人・控え7人を重複なく選んでください');
}
export function saveBaseSetup(state, setup) {
  validateSetup(state, setup);
  const next = structuredClone(state), id = 'base';
  const tactic = { id, name: '基本戦術', shape: { atk: setup.formation, def: setup.formation }, roles: normRoles(setup.formation, setup.roles) || {},
    team: normTactics(setup.tactics), ...(setup.zones?{zones:structuredClone(setup.zones)}:{}), ...(instrOf(setup)?{instr:instrOf(setup)}:{}), setp: {}, ...matchPlanFields(setup), plan: [] };
  next.club.tactics = [tactic, ...next.club.tactics.filter(t => t.id !== id)].slice(0, 3);
  next.club.lineup = { tactic: id, starters: Object.fromEntries(setup.selection.slice(0, 11).map((p, i) => [i, p])), subs: setup.selection.slice(11) };
  return next;
}
export function prepareFriendly(state, setup) {
  validateSetup(state, setup,true);
  const id = `m${state.meta.nextId.m.toString(36)}`;
  const seed = hash4(state.meta.seed, PURPOSE.match, hashStr(id), state.clock.day);
  const positions = slotPositions(setup.formation);
  const coh = cohesionInput(state, setup.selection, setup.formation); // 戦術浸透・連携（古いセーブは無し＝従来どおり）
  const person = (id, pos) => {
    const p = state.persons[id];
    const traits = playerTraits(p), instr = normInstr(setup.instr?.[id]), fam = coh?.fam[id];
    return { id, name: p.name.join(' '), no: p.play.no, inj:p.pers.inj, ab: engineAbilities(p, pos), ...(traits.length ? { traits } : {}), ...(instr ? { instr } : {}), ...(fam !== undefined ? { fam } : {}),
      // 控えをどの位置へ投入しても、その位置の適性を反映できる。元の能力は保存状態で不変。
      bySlot: positions.map(pos => engineAbilities(p, pos)), pos: { ...p.play.pos } };
  };
  const home = { formation: setup.formation, tactics: normTactics(setup.tactics), ...matchPlanFields(setup,true), ...(setup.zones?{zones:structuredClone(setup.zones)}:{}), ...(normRoles(setup.formation, setup.roles)?{roles:normRoles(setup.formation, setup.roles)}:{}),
    players: setup.selection.slice(0, 11).map((id, i) => person(id, positions[i])),
    bench: setup.selection.slice(11).map(id => person(id, 'CM')), ...(coh?.link.length ? { link: coh.link } : {}) };
  // 仮相手。こちらの各位置の能力を土台にした固定の揺らぎ。実在校や未照合の校名は作らない。
  // 保存済みの架空名の素材を組み替える。Workerも読むこのモジュールに非同期I/Oを持ち込まない。
  const namePool=ownPlayers(state);
  const opponent = (p, index) => ({ id: `op${index}`, name: [namePool[hash4(seed,PURPOSE.opponent,index,1001)%namePool.length].name[0],
    namePool[hash4(seed,PURPOSE.opponent,index,1002)%namePool.length].name[1]].join(' '), no: index + 1,
    inj:50, ab: p.ab.map((a, k) => Math.max(1, Math.min(20, a + (hash4(seed, PURPOSE.opponent, index, k) % 11 - 5) / 10))) });
  const away = { formation: setup.formation, tactics: normTactics(),
    players: home.players.map(opponent), bench: home.bench.map((p, i) => opponent(p, i + 11)) };
  if(state.meta.schemaVersion>=18)for(const [i,p] of [...away.players,...away.bench].entries()){
    const traits=opponentTraits(seed,`practice:${id}:${i}`,i<11?positions[i]:i===11?'GK':positions[(i-11)%10+1],p.ab);
    if(traits.length)p.traits=traits;
  }
  const awayKit = schoolKit(null, `practice-${id}`); // ユニフォームの色（見た目だけ）
  return { id, day: state.clock.day, home: state.ownSchool, homeName: state.schools[state.ownSchool].name,
    awayName: '練習相手（仮）', awayKit: awayKit, venue: venueOf(state, null, 1, state.ownSchool), colors: matchKits([schoolKit(state.schools[state.ownSchool]), awayKit], 0), input: { seed, teams: [home, away], changes: [], rules: { ...RULES.league,injury:true } } };
}
export function completeFriendly(state, session, result) {
  if (session.day !== state.clock.day || session.home !== state.ownSchool || session.id !== `m${state.meta.nextId.m.toString(36)}` || state.matches[session.id]) throw new Error('試合の保存先が変わりました');
  if (!result.finished || result.engine !== ENGINE_VERSION || typeof result.check !== 'string') throw new Error('試合結果が未確定です');
  const next = structuredClone(state);
  const away = `s${next.meta.nextId.s.toString(36)}`, comp = `c${next.meta.nextId.c.toString(36)}`;
  next.meta.nextId.s++; next.meta.nextId.c++; next.meta.nextId.m++;
  next.meta.engineVersion = result.engine;
  next.schools[away] = { id: away, name: session.awayName, area: 'kanagawa', kind: 'public', detail: 'lazy', roster: [], power: 0, ...(session.awayKit ? { kit: session.awayKit } : {}) };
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
      changes: input.changes.map(({ t, ...action }) => [t, action]), rules: input.rules },
    // JSONは-0を0にする。保存前から揃え、生ログや試合計算には触れない。
    sum: { ev: result.events.map(e => e.map(n=>n===0?0:n)), st: { shots: result.shots, passes: null, possession: null }, pl: [] },
    ...(result.stats ? { stats: result.stats } : {}) }; // 試合後データ（任意項目。古い記録には無い）
}
export function validRules(rules) {
  return !!rules && (rules.injury===undefined||typeof rules.injury==='boolean') && [...Object.values(RULES),...NATIONAL_RULES].some(r => ['half','et','pk','ko','subs','subTimes'].every(k => r[k] === rules[k]));
}
export function replayInput(record) {
  const input = record?.own?.input;
  // 初期のローカル検証用記録も読める。配布済みv2セーブのmatchesは空。
  if (input?.teams) return input;
  if (!Array.isArray(input?.lineups) || !Array.isArray(input.tactics) || !Array.isArray(input.changes) ||
      input.changes.some(c => !Array.isArray(c) || c.length !== 2 || !c[1] || typeof c[1] !== 'object')) return null;
  return { seed: record.own.seed, teams: input.lineups.map((t, i) => ({ ...t, tactics: input.tactics[i] })),
    changes: input.changes.map(([t, action]) => ({ ...action, t })), rules: input.rules };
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
export function validMatchInput(input,engine=ENGINE_VERSION) {
  return !!input && Number.isInteger(input.seed) && Array.isArray(input.teams) && input.teams.length === 2 &&
    input.teams.every(t => Object.hasOwn(FORMATIONS, t?.formation) && (t.roles===undefined||!!savedRoles(t.formation,t.roles)) && validSetPieces(t.setp) && validTenZones(t.zones10) && validZones(t.zones,engine<23?10:ZONE_ROWS) && Array.isArray(t.players) && t.players.length === 11 &&
      Array.isArray(t.bench) && t.bench.length <= 7 && [...t.players, ...t.bench].every(p =>
        typeof p?.id === 'string' && typeof p.name === 'string' && Number.isInteger(p.no) && p.no > 0 &&
        (p.inj===undefined||Number.isFinite(p.inj)&&p.inj>=0&&p.inj<=100) &&
        Array.isArray(p.ab) && p.ab.length === NAB && p.ab.every(a => Number.isFinite(a) && a >= 0 && a <= 20)&&
        (p.traits===undefined||Array.isArray(p.traits)&&p.traits.length<=MAX_TRAITS&&new Set(p.traits).size===p.traits.length&&p.traits.every(id=>TRAIT_IDS.has(id))))) &&
    validRules(input.rules) && Array.isArray(input.changes) &&
    input.changes.every(c => Number.isSafeInteger(c.t) && c.t >= 0 && (c.k === 0 || c.k === 1) &&
      (c.type === 'tac' || c.type === 'zones' && !!c.zones && validZones(c.zones,engine<23?10:ZONE_ROWS) &&
        (c.gone === undefined || Number.isInteger(c.gone) && c.gone >= 0 && c.gone <= 10) || (c.type === 'sub' || c.type === 'injsub') && Number.isInteger(c.slot) && c.slot >= 0 && c.slot < 11 &&
        Number.isInteger(c.bench) && c.bench >= 0 && c.bench < input.teams[c.k].bench.length));
}
export function validZones(zones,rows=ZONE_ROWS) {
  return zones===undefined || !!zones && ['att','def'].every(key=>Array.isArray(zones[key])&&zones[key].length===3&&
    zones[key].every(phase=>Array.isArray(phase)&&phase.length===10&&phase.every(s=>typeof s==='string'&&/^[0-9][a-e]( [0-9][a-e]){0,2}$/.test(s)&&s.split(' ').every(c=>+c[0]<rows)&&new Set(s.split(' ')).size===s.split(' ').length)));
}

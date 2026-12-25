import {copyState} from './cold.js';
import {generateYouthAbility} from './youthAbility.js';
import {startingAbility,startingShift,STANDING_ANCHOR} from './startConditions.js';

import {nameSchool} from './schoolNames.js';
import {prefCode} from './prefs.js';
import { AB, NAB } from '../engine/abil.js';
import { randomInt, PURPOSE as P } from './rng.js';
import { dayFromDate } from './clock.js';
import { bumpMorale, MOOD_ACE_ON, MOOD_ACE_OFF } from './playerMood.js';
import {initialTraits,ensureTraitProgress,recordTraitAdmission} from './traits.js';

export const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'FW'];
const GRADE_ROLES = ['GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'CM', 'AM', 'LW', 'RW', 'FW'];
const IMPORTANT = {
  GK: ['GKR', 'GKC', 'GK1', 'GKH', 'GKD'], CB: ['TCK', 'MRK', 'POS', 'HED', 'STR'],
  LB: ['SPD', 'STM', 'TCK', 'CRS'], RB: ['SPD', 'STM', 'TCK', 'CRS'],
  DM: ['PAS', 'TCK', 'POS', 'ANT'], CM: ['PAS', 'TRP', 'DEC', 'STM'],
  AM: ['PAS', 'VIS', 'TRP', 'OFF'], LW: ['SPD', 'DRI', 'CRS', 'ACC'],
  RW: ['SPD', 'DRI', 'CRS', 'ACC'], FW: ['SHT', 'OFF', 'ACC', 'HED']
};
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export function primaryPosition(player) {
  return POSITIONS.reduce((best, pos) => player.play.pos[pos] > player.play.pos[best] ? pos : best, player.play.mainPosition||'GK');
}
export const roleAbilityKeys=pos=>IMPORTANT[pos];
export function roleScore(player) {
  const keys = IMPORTANT[primaryPosition(player)];
  return keys.reduce((sum, k) => sum + player.play.ab[AB[k]], 0) / keys.length;
}
export function positionScore(player,pos) {
  return roleAbilityAverage(player.play.ab,pos);
}
export function roleAbilityAverage(abilities,pos) {
  const keys=IMPORTANT[pos];
  return keys.reduce((sum,key)=>sum+abilities[AB[key]],0)/keys.length;
}

const SHIRT_ROLES = ['GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'CM', 'FW', 'AM', 'LW'];
export function nextShirtNumber(used) {
  let no = 12;
  while (used.has(no)) no++;
  used.add(no);
  return no;
}
function fillRosterNumbers(players, initial = false) {
  const used = new Set(initial ? [] : players.map(p => p.play.no));
  const missing = players.filter(p => initial || p.play.no === undefined)
    .sort((a, b) => roleScore(b) - roleScore(a) || b.grade - a.grade || a.id.localeCompare(b.id));
  const assigned = new Set();
  SHIRT_ROLES.forEach((pos, i) => {
    const no = i + 1;
    if (used.has(no)) return;
    const p = missing.find(p => !assigned.has(p.id) &&
      (primaryPosition(p) === pos || pos === 'LW' && primaryPosition(p) === 'RW'));
    if (p) { p.play.no = no; used.add(no); assigned.add(p.id); }
  });
  for (const p of missing) if (!assigned.has(p.id)) p.play.no = nextShirtNumber(used);
}
export function fillMissingShirtNumbers(state) {
  for (const school of Object.values(state.schools || {})) {
    const players = (Array.isArray(school?.roster) ? school.roster : []).map(id => state.persons?.[id])
      .filter(p => p?.play?.pos && Array.isArray(p.play.ab));
    fillRosterNumbers(players);
  }
  // 過去の在籍者や勧誘候補の欠番は現役の登録枠を使わない。
  for (const p of Object.values(state.persons || {})) {
    if (p?.play && p.play.no === undefined) p.play.no = 12;
  }
  return state;
}
export const MAX_EDITABLE_SHIRT_NUMBER = 99;
// B100 段2: 学校の特別な番号（club.aceNos。最大3つ・1〜99・重複なし。初期値 [10]。SHO 2026-12-11）。
export const ACE_MAX = 3, ACE_DEFAULT = [10];
export const aceNumbers = state => state.club?.aceNos ?? ACE_DEFAULT;
export const isAceNumber = (state, no) => aceNumbers(state).includes(no);
export const validAceNumbers = a => Array.isArray(a) && a.length <= ACE_MAX && new Set(a).size === a.length && a.every(n => Number.isInteger(n) && n >= 1 && n <= MAX_EDITABLE_SHIRT_NUMBER);
// 特別な番号の設定・解除（やる気は変えない＝番号を持っている選手に効果は無い。未決のため作業メモ）
export function toggleAceNumber(state, no) {
  const cur = aceNumbers(state), list = cur.includes(no) ? cur.filter(n => n !== no) : [...cur, no].sort((a, b) => a - b);
  if (!validAceNumbers(list)) throw new Error(cur.length >= ACE_MAX && !cur.includes(no) ? `特別な番号は${ACE_MAX}つまでです` : '番号は1〜99です');
  const next = copyState(state);
  next.club.aceNos = list;
  return next;
}
// 番号の変更に伴う、特別な番号のやる気の増減（渡された +5・外れた −5。特別な番号どうしの移動は変えない）。next の現役だけ。
function aceMoodOnChange(state, next, ids) {
  for (const id of ids) {
    const was = isAceNumber(state, state.persons[id].play.no), now = isAceNumber(state, next.persons[id].play.no);
    if (was !== now && isActivePlayer(next.persons[id])) bumpMorale(next.persons[id], now ? MOOD_ACE_ON : MOOD_ACE_OFF);
  }
}
// 引退した3年生の番号は空き枠（SHO 2026-12-23）。持ち主になるのは現役だけ。引退時の番号は archive.retired に残る。
export function shirtNumberHolder(state, no, except) {
  return ownPlayers(state).find(p => p.id !== except && isActivePlayer(p) && p.play.no === no);
}
// 保存の決まり（名簿で番号が重複しない）は変えないので、現役に番号を渡したら、同じ番号の引退者は誰も使っていない番号へ移す。
function moveRetiredAside(next) {
  const roster = ownPlayers(next), used = new Set(roster.map(p => p.play.no));
  const taken = new Set(roster.filter(isActivePlayer).map(p => p.play.no));
  for (const p of roster) if (!isActivePlayer(p) && taken.has(p.play.no)) p.play.no = nextShirtNumber(used);
}
export function changeShirtNumber(state, id, no, swapId = null) {
  const p = ownPlayers(state).find(p => p.id === id);
  if (!isActivePlayer(p)) throw new Error('現役の部員の背番号を指定してください');
  if (!Number.isInteger(no) || no < 1 || no > MAX_EDITABLE_SHIRT_NUMBER) throw new Error('背番号は1〜99の整数を指定してください');
  if (p.play.no === no) return state;
  const holder = shirtNumberHolder(state, no, id);
  if ((holder?.id ?? null) !== swapId) throw new Error('背番号の登録状況が変わりました。確認し直してください');
  const next = copyState(state);
  next.persons[id].play.no = no;
  if (holder) next.persons[holder.id].play.no = p.play.no;
  moveRetiredAside(next);
  aceMoodOnChange(state, next, holder ? [id, holder.id] : [id]);
  return next;
}

// B100 段2: その番号を背負った歴代の選手（年度の記録から。古い年度から順）。
// archive.seasons[].squad の [ID, 番号, 位置, 学年] と captain を使う。squad に無い年度は archive.numbers[年度] から（学年は null）。
// B100 段3: 引退時の記録 archive.retired[年度].nos を先に出す（引退した先輩＝その年度の持ち主。学年は3）。その年度に引退した人が年度末に別の番号を持っていても、その行は出さない。
// 主将の印は、引退時の主将か年度末の主将（先輩から引き継いだ後輩の主将も）。yearCaptain は年度の代表（引退時の主将を優先）。
export const yearCaptain = (state, year) => state.archive?.retired?.[year]?.captain ?? (state.archive?.seasons || []).find(a => a.year === year)?.captain ?? null;
const wasCaptain = (state, year, id) => !!id && (state.archive?.retired?.[year]?.captain === id || (state.archive?.seasons || []).some(a => a.year === year && a.captain === id));
export function numberHistory(state, no) {
  const out = [], years = new Set([...(state.archive?.seasons || []).map(a => a.year), ...Object.keys(state.archive?.numbers || {}).map(Number), ...Object.keys(state.archive?.retired || {}).map(Number)]);
  for (const year of [...years].sort((a, b) => a - b)) {
    const ret = state.archive?.retired?.[year]?.nos || {}, retiredIds = new Set(Object.values(ret)), rows = [];
    if (ret[no]) rows.push({ year, id: ret[no], grade: 3, pos: null, captain: wasCaptain(state, year, ret[no]) });
    const a = (state.archive?.seasons || []).find(a => a.year === year), row = (a?.squad || []).find(r => r[1] === no && !retiredIds.has(r[0]));
    const id = row ? row[0] : state.archive?.numbers?.[year]?.[no];
    if (id && !retiredIds.has(id) && !rows.some(r => r.id === id)) rows.push({ year, id, grade: row ? row[3] ?? null : null, pos: row ? row[2] ?? null : null, captain: wasCaptain(state, year, id) });
    out.push(...rows);
  }
  return out;
}

// B100 段1: 背番号の一括変更。changes = {人物ID: 番号}。現役の自校部員だけ・1〜99・変更後に自校の名簿で重複なし。不正は例外（状態は変えない）。
// mood: false で特別な番号のやる気の増減をしない（新しいゲームの開始時の割り当て）。
export function assignShirtNumbers(state, changes, { mood = true } = {}) {
  const roster = ownPlayers(state), byId = new Map(roster.map(p => [p.id, p]));
  const entries = Object.entries(changes || {});
  for (const [id, no] of entries) {
    if (!isActivePlayer(byId.get(id))) throw new Error('現役の部員の背番号を指定してください');
    if (!Number.isInteger(no) || no < 1 || no > MAX_EDITABLE_SHIRT_NUMBER) throw new Error('背番号は1〜99の整数を指定してください');
  }
  const after = new Map(roster.filter(isActivePlayer).map(p => [p.id, p.play.no]));
  for (const [id, no] of entries) after.set(id, no);
  if (new Set(after.values()).size !== after.size) throw new Error('背番号が重複しています');
  if (!entries.some(([id, no]) => byId.get(id).play.no !== no)) return state;
  const next = copyState(state);
  for (const [id, no] of entries) next.persons[id].play.no = no;
  moveRetiredAside(next);
  if (mood) aceMoodOnChange(state, next, entries.map(([id]) => id));
  return next;
}
// B100 段1:「先発の順に 1〜11」の案。starters は先発11人のID（画面が baseSetup から渡す）。
// SHIRT_ROLES の順に、その位置が本職の先発へ 1〜11。残った先発は空いた 1〜11 を位置の順に。1〜11 を使っていた先発外の現役は 12 からの空き番号へ。
// 引退者の番号は空きとして使う（移すのは assignShirtNumbers）。返り値は assignShirtNumbers に渡す {ID: 番号}（変わる人だけ）。
export function starterShirtNumbers(state, starters) {
  const roster = ownPlayers(state), byId = new Map(roster.map(p => [p.id, p]));
  const ids = [...new Set(starters)].filter(id => isActivePlayer(byId.get(id))).slice(0, 11);
  const want = new Map(), free = [];
  SHIRT_ROLES.forEach((pos, i) => {
    const no = i + 1;
    const id = ids.find(id => !want.has(id) && (primaryPosition(byId.get(id)) === pos || pos === 'LW' && primaryPosition(byId.get(id)) === 'RW'));
    if (id) want.set(id, no); else free.push(no);
  });
  ids.filter(id => !want.has(id)).sort((a, b) => POSITIONS.indexOf(primaryPosition(byId.get(a))) - POSITIONS.indexOf(primaryPosition(byId.get(b))))
    .forEach(id => { const no = free.shift(); if (no !== undefined) want.set(id, no); });
  const taken = new Set(want.values());
  const used = new Set([...taken, ...roster.filter(p => isActivePlayer(p) && !want.has(p.id) && !taken.has(p.play.no)).map(p => p.play.no)]);
  for (const p of roster) if (!want.has(p.id) && isActivePlayer(p) && taken.has(p.play.no)) want.set(p.id, nextShirtNumber(used));
  return Object.fromEntries([...want].filter(([id, no]) => byId.get(id).play.no !== no));
}

export function addOwnSquad(state, materials, schoolName='') {
  // 3-0で空だった自校だけを作る。既存の人物・所属・名簿を上書きしない。
  if (state.ownSchool !== null) return state;
  while (Object.hasOwn(state.schools, `s${state.meta.nextId.s.toString(36)}`)) state.meta.nextId.s++;
  const schoolId = `s${state.meta.nextId.s.toString(36)}`;
  state.meta.nextId.s++;
  const roster = addPlayers(state,materials,schoolId,Array.from({length:36},(_,i)=>Math.floor(i/12)+1),2026,null,startingAbility[state.meta.start.level]??0,null,startingShift[state.meta.start.level]??0);
  for(const id of roster)recordTraitAdmission(state.persons[id],state.clock.day,state.meta.seed);
  fillRosterNumbers(roster.map(id => state.persons[id]), true);
  assignSquads(state,roster);
  state.ownSchool = schoolId;
  state.schools[schoolId] = {
    id: schoolId, name: '自校（校名未設定）', area: prefCode(state), kind: state.meta.start.schoolKind, detail: 'full',
    rep: { pref: 0, nat: 0, std: STANDING_ANCHOR[state.meta.start.level] ?? 0, sh: 1 }, money: { level: 0 }, fac: {}, trad: {}, mgr: null, staff: [], roster,
    league: null, rivals: {}, kit: { main: '#ffcf33', alt: '#8fd3ff' }
  };
  if(schoolName)state.schools[schoolId].name=schoolName;
  else nameSchool(state,state.schools[schoolId]);
  return state;
}
export function addPlayers(state,materials,schoolId,grades,year,roles=null,abilityBonus=0,cohort=null,coreShift=0,spread=0) {
  const seed=state.meta.seed,roster=[],usedNames=new Set(Object.values(state.persons).map(p=>p.name?.join('|')));
  const usedNumbers=new Set((state.schools[schoolId]?.roster||[]).map(id=>state.persons[id].play.no));
  for (let i = 0; i < grades.length; i++) {
    while (Object.hasOwn(state.persons, `p${state.meta.nextId.p.toString(36)}`)) state.meta.nextId.p++;
    const id = `p${state.meta.nextId.p.toString(36)}`;
    state.meta.nextId.p++;
    const grade = grades[i], role = roles?.[i] || GRADE_ROLES[i % 12];
    const random = (purpose, field, lo, hi) => randomInt(seed, purpose, id, field, lo, hi);
    const surnameIndex = random(P.surname, 0, 0, materials.surnames.length - 1);
    const givenIndex = random(P.given, 0, 0, materials.givenNames.length - 1);
    let surname, given, found = false;
    // 名前の衝突だけを順に解決。他の乱数へ影響させない。
    for (let offset = 0; offset < materials.surnames.length * materials.givenNames.length; offset++) {
      surname = materials.surnames[(surnameIndex + Math.floor(offset / materials.givenNames.length)) % materials.surnames.length];
      given = materials.givenNames[(givenIndex + offset) % materials.givenNames.length];
      const key = `${surname.name}|${given.name}`;
      if (!usedNames.has(key)) { usedNames.add(key); found = true; break; }
    }
    if (!found) throw new Error('名前の候補が足りません');
    const strengths = IMPORTANT[role].map(k => AB[k]);
    const best = strengths[random(P.strength, 0, 0, strengths.length - 1)];
    const weak = random(P.weakness, 0, 0, 26);
    const varied=true;
    const base = random(P.ability, 100, varied?33:40, varied?63:55) + (grade - 2) * 4;
    const profile=varied?random(P.strength,1,0,4):-1;
    const signatures=[
      ['SHT','OFF','CRS','SET'],['PAS','LNG','TRP','DRI','VIS'],['TCK','MRK','POS','ANT'],
      ['SPD','ACC','AGI','STR','JMP'],['STM','WRK','CMP','CON','LDR']
    ];
    let ab = Array.from({ length: NAB }, (_, k) => {
      if (k >= AB.GKR && role !== 'GK') return random(P.ability, k, 10, 25);
      let value = base + random(P.ability, k, -18, 18) + (strengths.includes(k) ? 12 : 0);
      if(varied){
        if(signatures[profile].some(key=>AB[key]===k))value+=16;
        if(signatures[(profile+2)%signatures.length].some(key=>AB[key]===k))value-=10;
      }
      if (k === best) value += 20;
      if (k === weak) value -= 20;
      return clamp(value+abilityBonus, 10, varied?125+abilityBonus:105);
    });
    const level=cohort??(abilityBonus>=36?'strong':abilityBonus>=18?'standard':state.meta.start.level);
    const shift=typeof coreShift==='function'?coreShift(id,role):coreShift;
    const youth=generateYouthAbility(seed,id,role,grade,IMPORTANT[role],level,shift,true,spread);
    if(youth)ab=youth.ab;
    const pos = Object.fromEntries(POSITIONS.map((p, k) => [p, p === role ? 20 :
      p === 'GK' || role === 'GK' ? 0 : random(P.position, k, 1, 7)]));
    const adjacent = { CB: ['DM'], LB: ['RB', 'LW'], RB: ['LB', 'RW'], DM: ['CM', 'CB'],
      CM: ['DM', 'AM'], AM: ['CM', 'FW'], LW: ['RW', 'AM'], RW: ['LW', 'AM'], FW: ['AM'] };
    for (const p of adjacent[role] || []) pos[p] = random(P.position, POSITIONS.indexOf(p) + 100, 10, 15);
    const h = random(P.body, 0, role === 'GK' ? 173 : 160, role === 'GK' ? 189 : 185);
    const no=nextShirtNumber(usedNumbers);
    state.persons[id] = {
      id, name: [surname.name, given.name], kana: [surname.kana, given.kana], sex: 'male',
      born: dayFromDate(year - 15 - grade, 4, 2) + random(P.birth, 0, 0, 364), from: prefCode(state),
      face: { seed: random(P.face, 0, 0, 0xffffffff), inherit: null },
      pers: Object.fromEntries(['amb', 'coop', 'local', 'acad', 'work', 'clutch', 'stab', 'inj'].map((k, n) => [k, random(P.personality, n, 30, 70)])),
      pot: youth?.pot??random(P.potential, 0, 80, 140), growth: youth?.growth??'normal', fam: { parents: [], children: [] },
      status: 'student', school: schoolId, grade,
      play: { no, squad: 'B', pos, ab, ...(youth?{development:youth.development}:{}),traits: [], tu: {},
        cond: { form: 0, fatigue: 0, morale: 50, injury: null },
        body: { h, w: Math.round((h - 100) * 0.82), foot: random(P.body, 1, 0, 3) === 0 ? 'left' : 'right', weak: random(P.body, 2, 2, 8) },
        mentor: null, obs: 100, season: { apps: 0, min: 0, g: 0, a: 0 } },
      life: { now: { kind: 'student', org: schoolId, role: 'player' }, log: [] }, tags: []
    };
    {
      const p=state.persons[id];p.play.traits=initialTraits(seed,id,role,{ab:p.play.ab,body:p.play.body,pers:p.pers},grade===1);
      ensureTraitProgress(p,state.clock.day);
    }
    roster.push(id);
  }
  return roster;
}
export const isActivePlayer=p=>p?.status==='student'&&p.life?.now?.role!=='retired-player';
export function assignSquads(state,roster=state.schools[state.ownSchool].roster) {
  roster.forEach(id=>{state.persons[id].play.squad='B';});
  // 初期AはGK2人＋フィールドプレイヤー16人。現在の役割の能力平均で選び、同点は背番号順。
  const ranked = roster.map(id => state.persons[id]).filter(isActivePlayer).sort((a, b) => roleScore(b) - roleScore(a) || a.play.no - b.play.no);
  const first = [...ranked.filter(p => primaryPosition(p) === 'GK').slice(0, 2),
    ...ranked.filter(p => primaryPosition(p) !== 'GK').slice(0, 16)];
  first.forEach(p => { p.play.squad = 'A'; });
}

export function ownPlayers(state) {
  return (state.schools[state.ownSchool]?.roster || []).map(id => state.persons[id]);
}

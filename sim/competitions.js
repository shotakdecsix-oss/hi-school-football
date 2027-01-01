import {copyState} from './cold.js';
import {generateYouthAbility} from './youthAbility.js';
import { schoolKit, matchKits } from '../data/kits.js';
import {roleAbilityKeys} from './players.js';
import {upgradeSchoolNames} from './schoolNames.js';
import { calendar, dayFromDate } from './clock.js';
import { hash4, hashStr } from '../engine/core/rng.js';
import { PURPOSE, randomInt } from './rng.js';
import { ownPlayers, roleScore, isActivePlayer, roleAbilityAverage } from './players.js';
import { TEST_PROFILE,PROFILES,WINTER_CUPS,isKnownProfile,winterCupDays,regionalCupDef,regionalCupDays,qualifierDays,leagueDays } from './seasonProfile.js';
import { planStaged,arrangeRound,checkStages } from './stagedCup.js';
import { seedQualified,seedDirect,seedStatus,applySeed,APPLY_BEFORE } from './cupSeeding.js';
import { hasTiers,assignInitialTiers,blockTeams,tierName } from './leagueTiers.js';
import { prefData,prefCode,schoolPref } from './prefs.js';
import { PREFS,prefInfo,regionalQuota,QUOTA_SOURCES } from '../data/prefs/index.js';
import {fmgrBoostOf,teamMoodBoostOf} from './playerMood.js';
import { prepareFriendly, highSchoolWeather, matchRecord, baseSetup, saveBaseSetup, slotPositions,engineAbilities,hasStartingEleven } from './friendly.js';
import {retireSeniors} from './generation.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import { recordTrainingMatch } from './training.js';
import {opponentTraits} from './traits.js';
import {schoolTactics} from './schoolTactics.js';
import {ENTRY_DROP} from './startConditions.js';
import {matchAvailable} from './injuries.js';
import {banOf,recordDiscipline} from './suspensions.js';
import { venueOf } from './venue.js';
import {NAME_MATERIALS} from './materials.js';
import {AB} from '../engine/abil.js';
import {ensureInvitationCompetitions,settleInvitation} from './invitationCup.js';

const alloc = (s, type) => `${type}${(s.meta.nextId[type]++).toString(36)}`;
export const isOwnMatch = (s, m) => m.home === s.ownSchool || m.away === s.ownSchool;
export const opponentId = (s, m) => m.home === s.ownSchool ? m.away : m.home;
const allSeasonCompetitions = (s,year=calendar(s.clock.day).season) => Object.values(s.comps).filter(c => c.profile&&c.season===year);
// 他校の招待杯も処理するが、監督に見せる年度一覧には自校の組だけを載せる。
export const seasonCompetitions = (s,year=calendar(s.clock.day).season) => allSeasonCompetitions(s,year).filter(c=>c.code!=='invitation'||c.teams.includes(s.ownSchool));
export function dueMatch(state) {
  return Object.values(state.matches).filter(m => isOwnMatch(state, m) && m.res === null && m.day <= state.clock.day)
    .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id))[0] || null;
}
export function nextOwnMatch(state) {
  return Object.values(state.matches).filter(m => isOwnMatch(state, m) && m.res === null)
    .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id))[0] || null;
}
// 他校の力（data/real-schools.js の 3〜10 = 総合値÷10 の旧尺度）を新入生の下げ幅と同じだけ下げる（新しく作る学校だけ。2026-12-19）。
// 古い保存の他校は下げていない値のまま（水準の切り方が一段ずれて強さが変わるが、読み込みは壊れない。SHO 2026-12-20）。
export const POWER_SHIFT = 1.5;
export const otherLevel = school => school.power >= 8 - POWER_SHIFT ? 'strong' : school.power >= 6 - POWER_SHIFT ? 'standard' : 'weak';
// 他校の選手は保存せず、試合のたびに「学校ID・年度・席・学年・月」から決定的に作る（すべての他校。印は使わない）。
// 強さは自校と同じ目標表（水準×学年の年度末のランク人数。12人あたり。SHO 2026-12-19）から直接決める:
//   1人ごとに固定の百分位 u（選手IDから）を持ち、学年ごとの年度末の表の分位点 Q(学年,u) がその学年の年度末の強さ。
//   学年が上がるときは Q(学年-1,u) → Q(学年,u) と連続的に上がる（同じ人が続く）。年の中は月に応じて緩やかに上がる（YEAR_FRAC）。
//   1年の4月の強さは、1年の年度末 − 入学後の1年目の伸び（ENTRY_GAIN。自校の実測）。形（得意・不得意）は従来の生成式のまま、全能力を同じ点だけ動かす。
// 表の数字は固定（自校の実測分布から作った。プレイ中の自校の強さには連動しない）。自校の生成・成長を変えたら、
// `node tools/oppdist.mjs 出力ディレクトリ`（growthbalance.mjs の標準・強豪・弱小の結果）で測り直して、ここと ENTRY_GAIN を手で更新する。
export const OPP_TARGET = {
  weak: [[0, 0, 0, .04, .54, 2.75, 5, 3.68], [0, .11, .21, 1.18, 3.04, 4.43, 2.75, .29], [0, .11, .36, 1.71, 3.11, 4.21, 2.36, .14]],
  standard: [[0, .07, 1.07, 3.36, 4.64, 2.57, .29, 0], [.07, .64, 1.86, 4.89, 3.39, 1.14, 0, 0], [.14, .96, 2.89, 4.54, 2.86, .54, .07, 0]],
  strong: [[0, .34, 1.63, 4.31, 4.17, 1.37, .14, .03], [.11, 1.09, 3, 4.69, 2.66, .43, .03, 0], [.34, 1.54, 3.86, 3.89, 1.83, .49, .06, 0]],
};
const RANK_BAND = [[105, 125], [92, 105], [80, 92], [68, 80], [56, 68], [44, 56], [32, 44], [20, 32]]; // S〜G の能力の平均の範囲
export const ENTRY_GAIN = {weak: 20, standard: 14.3, strong: 13.7};
export const YEAR_FRAC = {4: 0, 5: .09, 6: .17, 7: .25, 8: .48, 9: .57, 10: .65, 11: .73, 12: .8, 1: .86, 2: .93, 3: 1};
export function targetQuantile(level, grade, u) {
  const row = OPP_TARGET[level][grade - 1], total = row.reduce((a, b) => a + b, 0), top = 1 - u;
  let c = 0;
  for (let i = 0; i < 8; i++) {
    const w = row[i] / total;
    if (w > 0 && top < c + w + 1e-12) { const [lo, hi] = RANK_BAND[i]; return hi - (top - c) / w * (hi - lo); }
    c += w;
  }
  return RANK_BAND[7][0];
}
export function otherSchoolAbility(seed, id, pos, grade, school, day) {
  const level = otherLevel(school), keys = roleAbilityKeys(pos);
  const base = generateYouthAbility(seed, id, pos, 1, keys, level, ENTRY_DROP, true).ab; // 形は1年の入部時で固定（学年が上がっても同じ人。全能力を同じ点だけ動かすので、どの能力も下がらない）
  const u = hash4(seed, PURPOSE.opponent, hashStr(id), 77) / 4294967296;
  const end = targetQuantile(level, grade, u), start = grade > 1 ? targetQuantile(level, grade - 1, u) : end - ENTRY_GAIN[level];
  const target = start + (end - start) * YEAR_FRAC[calendar(day).month];
  const now = keys.reduce((a, k) => a + base[AB[k]], 0) / keys.length;
  const mine = new Set(keys.map(k => AB[k])); // 役割の能力は全部動かし、それ以外は半分だけ（フィールドの選手のGK能力は動かさない）
  return base.map((n, i) => Math.max(10, Math.min(200, Math.round(n + (target - now) * (mine.has(i) ? 1 : i >= AB.GKR ? 0 : 0.5)))));
}
export function powerOf(state, id) {
  if (id !== state.ownSchool) return state.schools[id].power;
  const players = ownPlayers(state).filter(isActivePlayer);
  return players.reduce((n, p) => n + roleScore(p) / 10, 0) / players.length;
}
function draw(state, teams, target) {
  return teams.slice().sort((a, b) => {
    const key = hashStr(target);
    return hash4(state.meta.seed, PURPOSE.draw, key, hashStr(a)) - hash4(state.meta.seed, PURPOSE.draw, key, hashStr(b)) || a.localeCompare(b);
  });
}
function addMatch(state, comp, round, day, home, away, rules) {
  const id = alloc(state, 'm');
  state.matches[id] = { id, comp: comp.id, round, day, home, away, venue: '試験用会場', res: null, own: null,
    rules: structuredClone(rules), provisional: true };
  return id;
}
function cupRound(state, comp, teams) {
  const index = comp.rounds.length, matches = [], nodes = [];
  const rules = comp.plan.roundRules?.[index]??(index === comp.plan.days.length - 1 ? comp.plan.finalRules : comp.plan.rules);
  for (let i = 0; i < teams.length; i += 2) {
    const home = teams[i], away = teams[i + 1];
    if (!home || !away) { nodes.push({ bye: home || away }); continue; }
    const id = addMatch(state, comp, index + 1, comp.plan.days[index], home, away, rules);
    matches.push(id); nodes.push({ match: id });
  }
  comp.rounds.push(matches); comp.bracket.push(nodes);
}
// 回戦の呼び名。段のある大会は「1次予選 2回戦」「2次予選 準決勝」。
export function roundLabel(comp, round) {
  const left = comp.plan.days.length - round;
  const tail = left === 0 ? '決勝' : left === 1 ? '準決勝' : left === 2 ? '準々決勝' : null;
  const info = comp.plan.stageInfo?.find(g => round > g.from && round <= g.from + g.rounds);
  if (!info) return tail || `${round}回戦`;
  const local = round - info.from;
  if (tail) return ['決勝トーナメント','県大会'].includes(info.name) ? tail : `${info.name} ${tail}`;
  return `${info.name} ${info.blocks && local === info.rounds ? 'ブロック決勝' : local + '回戦'}`;
}
export function winnerOf(match) {
  if (!match.res) return null;
  const { h, a, pk } = match.res;
  if (h !== a) return h > a ? match.home : match.away;
  if (pk && pk[0] !== pk[1]) return pk[0] > pk[1] ? match.home : match.away;
  return null;
}
// 次の大会を後の段から始められると決まった日のお知らせ（大会ごとに1回）
function announceSeed(state, comp) {
  const status = seedStatus(state, comp);
  if (!status?.key || state.inbox.some(e => e.kind === 'cupSeed' && e.params?.comp === comp.id && e.params.key === status.key)) return;
  let id; do { id = `e${(state.meta.nextId.e++).toString(36)}`; } while (state.inbox.some(e => e.id === id));
  state.inbox.push({ id, day: state.clock.day, kind: 'cupSeed', params: { comp: comp.id, key: status.key, text: status.text }, need: false, done: false });
}
// 大会が終わったときの優勝・準優勝のお知らせ（自校が敗退していても出す。自校が出る大会だけ）。
// そのときの日付で受信箱へ入れる（大会ごとに1回）。
function announceEnd(state, comp) {
  if (!comp.teams.includes(state.ownSchool) || state.inbox.some(e => e.kind === 'compEnd' && e.params?.comp === comp.id)) return;
  let champion, runnerUp = null;
  if (comp.kind === 'league') { champion = comp.table[0]?.[0]; runnerUp = comp.table[1]?.[0] ?? null; }
  else {
    champion = comp.champion;
    const m = state.matches[comp.bracket.at(-1)?.[0]?.match];
    if (m) runnerUp = champion === m.home ? m.away : m.home;
  }
  if (!champion) return;
  let id; do { id = `e${(state.meta.nextId.e++).toString(36)}`; } while (state.inbox.some(e => e.id === id));
  state.inbox.push({ id, day: state.clock.day, kind: 'compEnd', params: { comp: comp.id, champion, runnerUp }, need: false, done: false });
}
export function settleCompetitions(state) {
  // 総体の成績で、選手権の組合せを1次予選の前に入れ替える（その日だけ）
  const cup = seasonCompetitions(state).find(c => c.code === 'championship');
  if (cup && state.clock.day === cup.plan.days[0] - APPLY_BEFORE) {
    applySeed(state, cup);
    const ih = seasonCompetitions(state).find(c => c.code === 'interhigh');
    if (ih) announceSeed(state, ih);
  }
  if(cup)ensureInvitationCompetitions(state,PROFILES.find(p=>p.id===cup.profile),cup.season,cup.teams,powerOf);
  for (const comp of allSeasonCompetitions(state)) {
    const wasComplete = comp.status === 'complete';
    if (comp.code === 'invitation') {
      settleInvitation(state,comp);
    } else if (comp.kind === 'league') {
      const rows = Object.fromEntries(comp.teams.map(id => [id, [id,0,0,0,0,0,0,0]]));
      for (const id of comp.rounds.flat()) {
        const m = state.matches[id]; if (!m.res) continue;
        const h = rows[m.home], a = rows[m.away]; h[1]++; a[1]++;
        h[5] += m.res.h; h[6] += m.res.a; a[5] += m.res.a; a[6] += m.res.h;
        if (m.res.h === m.res.a) { h[3]++; a[3]++; h[7]++; a[7]++; }
        else { const w = m.res.h > m.res.a ? h : a, l = w === h ? a : h; w[2]++; w[7] += 3; l[4]++; }
      }
      comp.table = Object.values(rows).sort((a, b) => b[7] - a[7] || (b[5]-b[6]) - (a[5]-a[6]) || b[5]-a[5] || a[0].localeCompare(b[0]));
      if (comp.rounds.flat().every(id => state.matches[id].res)) comp.status = 'complete';
    } else if (comp.status !== 'complete') {
      const nodes = comp.bracket.at(-1);
      const winners = nodes.map(n => n.bye || winnerOf(state.matches[n.match]));
      if (winners.some(id => !id)) continue;
      const entry = comp.plan.entries?.[comp.rounds.length];
      if (entry) cupRound(state, comp, arrangeRound(state, entry, winners)); // 段が替わる回戦: 新しく入る学校を加える（sim/stagedCup.js）
      else if (winners.length === 1) { comp.status = 'complete'; comp.champion = winners[0]; }
      else cupRound(state, comp, winners);
    }
    if (!wasComplete) announceSeed(state, comp);
    if (!wasComplete && comp.status === 'complete') { announceEnd(state, comp); onCompEnd(state, comp); }
  }
  ensureWinterCompetitions(state);
}
// B92 N4: 他県の代表。県の上位校 top の power に毎年の乱数（0〜2.5）を足した上位を、県の枠の数だけ。
// 乱数は hash4(種, prefRep, 県番号×16＋順位, 年度)。同じ種・同じ年度なら同じ代表。
const REP_NOISE=2.5;
const repScore=(state,key,season,power,purpose=PURPOSE.prefRep)=>power+REP_NOISE*(hash4(state.meta.seed,purpose,key,season)%10001)/10000;
// 他県の学校（全国大会だけに出る lazy 校）。同じ県・同じ名前の学校がいれば使い回す。県リーグ・県予選には入らない（nationalGuest）。
function guestSchool(state,pref,name,power){
  power=+(power-POWER_SHIFT).toFixed(2);
  // 自県に同じ名前の別の学校があるとき（例: 福岡と群馬の常磐高校）は、県名を付けて分ける
  const label=Object.values(state.schools).some(s=>s.name===name&&!(s.nationalGuest&&schoolPref(state,s)===pref.code))?`${name}（${pref.name}）`:name;
  const existing=Object.values(state.schools).find(s=>s.id!==state.ownSchool&&s.nationalGuest&&schoolPref(state,s)===pref.code&&(s.name===name||s.name===label));
  if(existing)return existing.id;
  name=label;
  const id=alloc(state,'s');
  state.schools[id]={id,name,area:pref.name,pref:pref.code,kind:'public',detail:'lazy',roster:[],nationalGuest:true,power};
  return id;
}
// 県の上位校 top から枠の数だけ（power＋乱数の上位）
const topReps=(state,pref,season,n,purpose)=>pref.top.map(([name,power],i)=>[repScore(state,pref.no*16+i,season,power,purpose),i,name,power])
  .sort((a,b)=>b[0]-a[0]||a[1]-b[1]).slice(0,n).map(([, ,name,power])=>guestSchool(state,pref,name,power));
// 全国大会の代表。kind: 'championship'（全国選手権）/'interhigh'（総体本戦）。乱数の用途は大会ごと
export function nationalEntrants(state,q,kind='championship'){
  const own=prefCode(state),season=q.season,teams=[q.champion],purpose=kind==='championship'?PURPOSE.prefRep:PURPOSE.interhighRep;
  // 自県が2枠: ブロック分けの県（東京）は、自校でない方のブロックの代表を1校。ブロックが無ければ決勝の敗者
  if((prefInfo(own)?.quota[kind]??1)>=2){
    const inCup=new Set(q.teams),pool=Object.values(state.schools)
      .filter(s=>!inCup.has(s.id)&&s.id!==state.ownSchool&&!s.nationalGuest&&schoolPref(state,s)===own&&Number.isFinite(s.power));
    if(pool.length){
      const pick=pool.map(s=>[repScore(state,hashStr(s.name),season,s.power,purpose),s.id]).sort((a,b)=>b[0]-a[0]||a[1].localeCompare(b[1]))[0][1];
      teams.push(pick);
    }else{
      const f=state.matches[q.bracket.at(-1)?.[0]?.match];
      if(f)teams.push(f.home===q.champion?f.away:f.home);
    }
  }
  for(const pref of PREFS)if(pref.code!==own)teams.push(...topReps(state,pref,season,pref.quota[kind],purpose));
  return teams;
}
// B92 N5: 県予選の勝ち上がりの順（優勝、決勝の敗者、準決勝の敗者…。同じ回戦の敗者は power の高い順）
function finishOrder(state,q){
  const out=[];
  for(const id of q.rounds.flat()){const m=state.matches[id],w=winnerOf(m);if(w)out.push([m.home===w?m.away:m.home,m.round]);}
  out.sort((a,b)=>b[1]-a[1]||powerOf(state,b[0])-powerOf(state,a[0])||a[0].localeCompare(b[0]));
  return [q.champion,...out.map(x=>x[0])];
}
// B92 N5: 冬の地域大会の本戦の出場校。自県は県予選（winterKanto）の上位、同じ地域の他県は top の上位（乱数は regionRep）
export function regionalEntrants(state,q,own=prefCode(state)){
  const region=prefInfo(own).region,quota=regionalQuota(region,q.season);
  const teams=finishOrder(state,q).slice(0,quota[own]??0);
  for(const pref of PREFS)if(pref.region===region&&pref.code!==own)teams.push(...topReps(state,pref,q.season,quota[pref.code],PURPOSE.regionRep));
  return teams;
}
// 2の累乗でない校数の組合せ: 抽選の先頭をシード（不戦勝）にし、シードと1回戦の勝者が2回戦で当たる並び
function seededSlots(state,teams,id){
  const order=draw(state,teams,id),size=2**Math.ceil(Math.log2(order.length)),byes=size-order.length;
  const seeds=order.slice(0,byes),rest=order.slice(byes),slots=[];
  for(let i=0;i<seeds.length;i++)slots.push(seeds[i],null,...rest.splice(0,2));
  slots.push(...rest);
  return slots;
}
function addWinterCup(state,qualifier,code,teams,days,def=WINTER_CUPS[code],extra={}) {
  const id=alloc(state,'c'),regional=code==='winterKanto'?prefData(state).regionalCup:null;
  const comp={id,code,name:regional?.name??def.name,...extra,kind:'cup',season:qualifier.season,level:0,teams,
    rounds:[],bracket:[],table:[],status:'active',champion:null,profile:qualifier.profile,
    plan:{days,rules:structuredClone(def.rules),finalRules:structuredClone(def.finalRules||def.roundRules?.at(-1)||def.rules),
      ...(def.roundRules?{roundRules:structuredClone(def.roundRules)}:{}),maxGrade:def.maxGrade||3,source:regional?.source??def.source,
      note:def.note,profileLabel:TEST_PROFILE.label,sourceYear:2026}};
  state.comps[id]=comp;
  cupRound(state,comp,teams.length&(teams.length-1)?seededSlots(state,teams,id):draw(state,teams,id));
}
export function ensureWinterCompetitions(state) {
  const comps=seasonCompetitions(state).filter(c=>isKnownProfile(c.profile));
  for(const [qualifierCode,code] of [['championship','national'],['rookie','winterKanto']]){
    const q=comps.find(c=>c.code===qualifierCode);
    if(!q?.champion||comps.some(c=>c.code===code))continue;
    const days=code==='winterKanto'?qualifierDays(prefInfo(prefCode(state))?.region,q.season):winterCupDays(code,q.season);
    if(state.clock.day>days[0])continue;
    let teams;
    if(code==='national'){
      teams=nationalEntrants(state,q);
      if(teams.length!==WINTER_CUPS.national.size)throw new Error(`全国大会の出場校数が不正です（${teams.length}）`);
    }else{
      const semifinalists=q.rounds.at(-2).flatMap(id=>[state.matches[id].home,state.matches[id].away]);
      const pool=comps.find(c=>c.code==='championship')?.teams||[];
      teams=[...semifinalists,...draw(state,pool.filter(id=>!q.teams.includes(id)),code).slice(0,4)];
      if(teams.length!==8)continue;
    }
    addWinterCup(state,q,code,teams,days);
  }
}
// B92 N5: 大会が終わったとき。総体県予選 → 総体の全国大会、地域大会の県予選 → 地域大会の本戦。
// 終わった時点で作る（旧セーブで、読み込む前に終わっていた大会からは作らない＝次の予選から）。
function onCompEnd(state,comp){
  if(!isKnownProfile(comp.profile)||!comp.champion)return;
  if(comp.code==='interhigh'){
    const days=winterCupDays('interhighNational',comp.season);
    if(state.clock.day>days[0]||seasonCompetitions(state,comp.season).some(c=>c.code==='interhighNational'))return;
    const teams=nationalEntrants(state,comp,'interhigh'),size=WINTER_CUPS.interhighNational.size;
    if(size!==QUOTA_SOURCES.interhigh.total||teams.length!==size||new Set(teams).size!==size)throw new Error(`総体の全国大会の出場校数が不正です（${teams.length}）`);
    addWinterCup(state,comp,'interhighNational',teams,days);
  }else if(comp.code==='winterKanto'){
    const region=prefInfo(prefCode(state))?.region,days=region&&regionalCupDays(region,comp.season);
    if(!days||state.clock.day>days[0]||seasonCompetitions(state,comp.season).some(c=>c.code==='regional'))return;
    const teams=regionalEntrants(state,comp);
    if(teams.length<2||new Set(teams).size!==teams.length)throw new Error(`地域大会の出場校が不正です（${teams.length}）`);
    addWinterCup(state,comp,'regional',teams,days,regionalCupDef(region),{region});
  }
}
// 未使用の実在校（検証用）を強い順に1校。自校と同名は飛ばす。
function realSchoolFor(state) {
  const used = new Set(Object.values(state.schools).map(x => x.name));
  return prefData(state).schools.find(r => !used.has(r[0])) || null;
}
export function createSeason(initial, profile = TEST_PROFILE) {
  const date=calendar(initial.clock.day);
  if (date.month!==4||date.date!==1||seasonCompetitions(initial).length) throw new Error('年間日程は年度初日に一度だけ作成します');
  if (!Number.isInteger(profile.schoolCount) || profile.schoolCount < profile.leagueSize || profile.leagueSize < 2 || profile.leagueSize % 2 ||
      profile.leagueDates.length !== (profile.leagueSize - 1) * 2) throw new Error('リーグ構成が不正です');
  const state = structuredClone(initial), year = calendar(state.clock.day).season;
  const toDay = ([m, d]) => dayFromDate(m < 4 ? year + 1 : year, m, d);
  const known=[...new Set(Object.values(state.comps).filter(c=>c.profile===profile.id&&!['national','interhighNational','regional'].includes(c.code)).flatMap(c=>c.teams))].filter(id=>id!==state.ownSchool&&!state.schools[id]?.nationalGuest);
  // ブロックに分ける大会がある構成（東京）は、相手ブロックの学校が大会に出ないので、段を持つ学校も引き継ぐ
  if(profile.cups.some(c=>c.blocks))for(const s of Object.values(state.schools))
    if(s.id!==state.ownSchool&&s.tier!==undefined&&!s.nationalGuest&&!known.includes(s.id))known.push(s.id);
  const teams = [state.ownSchool,...known.slice(0,profile.schoolCount-1)], areas = prefData(state).areas;
  for (let i = teams.length; i < profile.schoolCount; i++) {
    const id = alloc(state, 's'); teams.push(id);
    const real = profile.realSchools ? realSchoolFor(state) : null;
    if (real) { state.schools[id] = { id, name: real[0], area: real[1], kind: real[2], detail: 'lazy', roster: [], power: +(real[3] - POWER_SHIFT).toFixed(2) }; continue; }
    state.schools[id] = { id, name: `${areas[(i-1)%areas.length]}・試験${String(i+1).padStart(2,'0')}高校（仮）`,
      area: areas[(i-1)%areas.length], kind: i % 4 ? 'public' : 'private', detail: 'lazy', roster: [],
      power: +((40 + hash4(state.meta.seed, PURPOSE.school, hashStr(id), 0) % 61) / 10 - POWER_SHIFT).toFixed(2) };
  }
  upgradeSchoolNames(state);
  const tiered = hasTiers(profile);
  if (tiered && state.schools[state.ownSchool].tier === undefined) assignInitialTiers(state, profile, teams);
  const own = state.schools[state.ownSchool];
  const leagueTeams = tiered ? blockTeams(state, profile, own.tier, own.block) : [state.ownSchool, ...draw(state, teams.slice(1), 'league').slice(0, profile.leagueSize - 1)];
  if (leagueTeams.length !== profile.leagueSize) throw new Error('リーグの組の校数が不正です');
  const league = { id: alloc(state, 'c'), code: 'league', name: tiered ? `県リーグ ${tierName(profile, own.tier, own.block)}` : '県リーグ・試験組（仮）',
    ...(tiered ? { tier: own.tier, block: own.block } : {}), kind: 'league', season: year, level: 0,
    teams: leagueTeams, rounds: [], table: [], status: 'active', profile: profile.id,
    plan: { days: leagueDays(profile, prefInfo(prefCode(state))?.region, year), rules: structuredClone(profile.leagueRules), source: profile.leagueSource, note: profile.note, profileLabel: profile.label,sourceYear:2026 } };
  state.comps[league.id] = league; state.schools[state.ownSchool].league = league.id;
  const rotation = leagueTeams.slice(), first = [];
  for (let r = 0; r < rotation.length - 1; r++) {
    first.push(Array.from({ length: rotation.length / 2 }, (_, i) => r % 2 ? [rotation[rotation.length-1-i], rotation[i]] : [rotation[i],rotation[rotation.length-1-i]]));
    rotation.splice(1, 0, rotation.pop());
  }
  [...first, ...first.map(pairs => pairs.map(([a,b]) => [b,a]))].forEach((pairs, r) => {
    league.rounds.push(pairs.map(([a,b]) => addMatch(state, league, r+1, league.plan.days[r], a, b, league.plan.rules)));
  });
  for (const def of profile.cups) {
    // 2代表の県: 年度ごとの抽選で同じ数のブロックに分け、自校のブロックだけを大会にする
    let entrants = teams, blockName = '';
    if (def.blocks) {
      const order = draw(state, teams, `${def.code}-block-${year}`), mine = order.indexOf(state.ownSchool) % def.blocks;
      entrants = [state.ownSchool, ...order.filter((id, i) => i % def.blocks === mine && id !== state.ownSchool)];
      blockName = ` ${'ABCD'[mine]}ブロック`;
    }
    // 選手権は2年目以降、自校を強さでは直接入れない（総体の結果で 6/8 に決める。sim/cupSeeding.js）
    const excluded = def.code === 'championship' && Object.values(state.comps).some(c => c.code === 'championship' && c.profile === profile.id && c.season === year - 1) ? state.ownSchool : null;
    if (def.stages) {
      if (def.dates.length !== def.stages.reduce((a, st) => a + st.rounds, 0)) throw new Error('カップ構成が不正です');
      checkStages(def, entrants.length);
    } else if (def.size > teams.length || def.size < 2 || def.dates.length !== Math.ceil(Math.log2(def.size))) throw new Error('カップ構成が不正です');
    const participants = def.stages ? entrants.slice() : [state.ownSchool, ...draw(state, teams.slice(1), def.code).slice(0, def.size-1)];
    const comp = { id: alloc(state, 'c'), code: def.code, name: def.name + blockName, kind: 'cup', season: year, level: 0,
      teams: participants, rounds: [], bracket: [], table: [], status: 'active', champion: null, profile: profile.id,
      plan: { days: def.dates.map(toDay), rules: structuredClone(def.rules), finalRules: structuredClone(def.finalRules || def.rules),
        maxGrade: def.maxGrade || 3, source: def.source, note: profile.note, profileLabel: profile.label,sourceYear:2026 } };
    state.comps[comp.id] = comp;
    if (def.stages) { // 段のある大会: 強さの順位から、直接入る学校を決める
      const plan = planStaged(state, def, participants, seedQualified(state, profile, def.code, year),
        { top: seedQualified(state, profile, def.code, year, true), exclude: excluded });
      comp.plan.entries = plan.entries; comp.plan.stageInfo = []; // 段の名前（1次予選・2次予選…）。同じ名前が続く段は1つにまとめる
      let from = 0;
      def.stages.forEach((st, i) => {
        const last = comp.plan.stageInfo.at(-1);
        if (last && last.name === def.stageNames[i]) last.rounds += st.rounds;
        else comp.plan.stageInfo.push({ name: def.stageNames[i], from, rounds: st.rounds, blocks: st.type === 'blocks' });
        from += st.rounds;
      });
      cupRound(state, comp, plan.firstSlots);
      continue;
    }
    const shuffled = draw(state, participants, comp.id);
    const size = 2 ** Math.ceil(Math.log2(shuffled.length));
    const byes = size - shuffled.length, slots = [];
    if (tiered && byes > 0 && def.code !== 'rookie') {
      // リーグの段の上の学校ほど不戦勝（シード）。シードは組合せの別々の位置へ散らす
      const rank = shuffled.slice().sort((a, b) => state.schools[a].tier - state.schools[b].tier || powerOf(state, b) - powerOf(state, a) || a.localeCompare(b));
      const pairs = size / 2, bits = Math.log2(pairs), rev = n => { let r = 0; for (let i = 0; i < bits; i++) r |= ((n >> i) & 1) << (bits - 1 - i); return r; };
      const up = seedQualified(state, profile, def.code, year);
      if (excluded) rank.push(...rank.splice(rank.indexOf(excluded), 1));
      const grid = Array(pairs).fill(null), seeds = up.length ? seedDirect(state, rank, up, byes) : rank.slice(0, byes), rest = shuffled.filter(id => !seeds.includes(id));
      seeds.forEach((id, r) => { grid[rev(r)] = [id, null]; });
      for (let i = 0; i < pairs; i++) if (!grid[i]) grid[i] = [rest.shift(), rest.shift()];
      for (const pair of grid) slots.push(...pair);
    } else {
      const up = byes ? seedQualified(state, profile, def.code, year) : [];
      if (byes && excluded) shuffled.push(...shuffled.splice(shuffled.indexOf(excluded), 1));
      if (up.length) { const first = seedDirect(state, shuffled, up, byes); shuffled.splice(0, shuffled.length, ...first, ...shuffled.filter(id => !first.includes(id))); }
      for (let i = 0; i < byes; i++) slots.push(shuffled.shift(), null);
      slots.push(...shuffled);
    }
    cupRound(state, comp, slots);
  }
  settleCompetitions(state);
  return state;
}

// 仮の簡易モデル。実エンジンとの較正は未実施。用途・試合・チームで乱数を分ける。
export function simpleResult(state, match) {
  const seed = hash4(state.meta.seed, PURPOSE.simpleMatch, hashStr(match.id), 0);
  const hPower = powerOf(state, match.home), aPower = powerOf(state, match.away);
  const goals = (power, other, team) => {
    const lambda = Math.max(.15, Math.min(4.5, 1.3 * 2 ** ((power - other) / 4)));
    const u = hash4(seed, 0, team, 0) / 4294967296;
    let p = Math.exp(-lambda), cumulative = p, n = 0;
    while (u > cumulative && n < 15) { p *= lambda / ++n; cumulative += p; }
    return n;
  };
  const h = goals(hPower, aPower, 0), a = goals(aPower, hPower, 1);
  const pk = match.rules.ko && h === a ? ((hash4(seed, 0, 0, 1) & 1) ? [5,4] : [4,5]) : null;
  return { h, a, pk, et: false };
}
export function resolveOtherMatches(state) {
  // 途中の同日ラウンドがあっても、日付が未来へ飛ばない範囲だけ処理。
  const playable = m => !m.res && !isOwnMatch(state,m) && m.day <= state.clock.day &&
    !(state.comps[m.comp]?.code === 'invitation' && m.round === 4 && !state.comps[m.comp].invitation.finalized);
  let again = true;
  while (again) {
    again = false;
    for (const m of Object.values(state.matches)) if (playable(m)) {
      m.res = simpleResult(state, m); again = true;
    }
    settleCompetitions(state);
    again = Object.values(state.matches).some(playable);
  }
}
export function isRetirementLoss(state, match, competitions=seasonCompetitions(state)) {
  if(!match.res||!isOwnMatch(state,match)||winnerOf(match)===state.ownSchool)return false;
  const cup=competitions.find(c=>c.code==='championship');
  const national=competitions.find(c=>c.code==='national'&&c.teams.includes(state.ownSchool));
  return !!cup&&(match.comp===cup.id||match.comp===national?.id);
}
export function processRetirement(state) {
  const competitions=seasonCompetitions(state);
  const cup=competitions.find(c=>c.code==='championship');
  if(!cup)return false;
  const national=competitions.find(c=>c.code==='national'&&c.teams.includes(state.ownSchool));
  const ended=national?.champion===state.ownSchool||Object.values(state.matches).some(m=>isRetirementLoss(state,m,competitions));
  if(!ended||!retireSeniors(state))return false;
  const repaired=saveBaseSetup(state,baseSetup(state));state.club.lineup=repaired.club.lineup;state.club.tactics=repaired.club.tactics;
  return true;
}
export function eligibleFor(state, fixture) {
  const max = state.comps[fixture?.comp]?.plan?.maxGrade || 3;
  return p => matchAvailable(p,Math.max(state.clock.day,fixture?.day??state.clock.day))&&p.grade <= max&&!(fixture&&banOf(state,p.id,fixture.comp));
}
// 試合の重さ（0〜1。エンジンの気質の特性「大舞台に強い・弱い」が 0.5 超で効く）。リーグ戦は 0.5〜0.75（終盤ほど重い）、トーナメントは 1回戦 0.55 → 決勝 1.0
export function matchImportance(comp, round) {
  if (comp?.kind === 'league') { const n = comp.rounds?.length || 1; return +(0.5 + 0.25 * (n > 1 ? (round - 1) / (n - 1) : 1)).toFixed(3); }
  const total = Math.max(1, Math.ceil(Math.log2(Math.max(2, comp?.teams?.length || 2))));
  return +(0.55 + 0.45 * (total > 1 ? Math.min(1, (round - 1) / (total - 1)) : 1)).toFixed(3);
}
// 日程の試合の天候（予報も試合も、試合の日と会場から）
export const fixtureWeather = (state, fixture) => highSchoolWeather(state, fixture.day, venueOf(state, state.comps[fixture.comp], fixture.round, fixture.home));
export function prepareOfficial(state, setup, fixtureId) {
  const fixture = state.matches[fixtureId];
  if (!fixture || fixture.res || !isOwnMatch(state, fixture) || fixture.day > state.clock.day) throw new Error('今日までの未消化試合を選んでください');
  if (setup.selection.some(id => !eligibleFor(state, fixture)(state.persons[id]))) throw new Error(fixture&&state.comps[fixture.comp].plan?.maxGrade===2?'離脱・出場停止を除く、新人戦の対象となる1・2年生から選んでください':'離脱・出場停止の選手は出場できません');
  const session = prepareFriendly(state, setup);
  session.id = fixture.id; session.day = state.clock.day; session.fixtureDay = fixture.day;
  session.official = true; session.selfAway = fixture.away === state.ownSchool;
  session.title = state.comps[fixture.comp].name;
  const opp = opponentId(state, fixture); session.awayName = state.schools[opp].name;
  session.awayKit = schoolKit(state.schools[opp], opp); session.colors = matchKits([schoolKit(state.schools[state.ownSchool]), session.awayKit], session.selfAway ? 1 : 0); // ユニフォームの色（見た目だけ）
  session.venue = venueOf(state, state.comps[fixture.comp], fixture.round, fixture.home); // 会場（見た目と天候の鍵）
  Object.assign(session.input, fixtureWeather(state, fixture));
  session.input.seed = hash4(state.meta.seed, PURPOSE.match, hashStr(fixture.id), fixture.day);
  session.input.rules = {...structuredClone(fixture.rules),injury:true};
  session.input.importance = matchImportance(state.comps[fixture.comp], fixture.round);
  // 相手校ごとの陣形・指示（学校から決まる。保存はしない）。相手の選手は陣形の位置に合わせて作る。
  const tac = schoolTactics(state, opp); session.input.teams[1].formation = tac.formation; session.input.teams[1].tactics = structuredClone(tac.tactics);
  const positions = slotPositions(tac.formation);
  for (const [i, p] of [...session.input.teams[1].players, ...session.input.teams[1].bench].entries()) {
    const pos = positions[i] ?? (i === 11 ? 'GK' : positions[(i - 11) % 10 + 1]);
    const {id, name, ab, traits} = opponentPlayer(state, fixture, opp, i, pos);
    Object.assign(p, {id, name, ab});
    // 練習相手用の仮特性を消し、この学校・年度・人物の固定特性へ置き換える。
    delete p.traits;
    if (traits.length) p.traits = traits;
  }
  return session;
}
function opponentPlayer(state, fixture, school, slot, pos) {
  const seed = state.meta.seed, season = calendar(fixture.day).season;
  // 席ごとに世代交代の年をずらす。新人戦では3年の席を同じ役割の下級生が埋める。
  const grade = Math.min(1 + (season + slot) % 3, state.comps[fixture.comp]?.plan?.maxGrade ?? 3);
  const id = `${school}:${season - grade + 1}:${slot}`;
  const {surnames, givenNames} = NAME_MATERIALS;
  const surname = surnames[randomInt(seed, PURPOSE.surname, id, 0, 0, surnames.length - 1)];
  const given = givenNames[randomInt(seed, PURPOSE.given, id, 0, 0, givenNames.length - 1)];
  const power = state.schools[school].power;
  const abilities = year => otherSchoolAbility(seed, id, pos, year, state.schools[school], fixture.day).map(n => n / 10);
  const ab = abilities(grade);
  const traits = opponentTraits(seed, id, pos, grade === 1 ? ab : abilities(1), {
    months: (grade - 1) * (slot < 11 ? 9 : 5), abilities: ab,
  });
  return {id, grade, name: `${surname.name} ${given.name}`, ab, traits};
}
// 試合前に見せる相手の先発11人（名前・背番号・位置・特性・選手評に使う能力）と、能力が高い順の注目選手。能力値そのものは画面に出さない。
export function previewOpponent(state,fixture) {
  const opp=opponentId(state,fixture),tac=schoolTactics(state,opp),formation=tac.formation,positions=slotPositions(formation);
  const players = positions.map((pos, i) => {
    const player = opponentPlayer(state, fixture, opp, i, pos);
    return {...player, slot:i, pos, no:i+1, score:roleAbilityAverage(player.ab, pos)};
  });
  const notable=players.slice().sort((a,b)=>b.score-a.score||a.slot-b.slot).slice(0,3);
  return {school:opp,formation,style:tac.style,styleName:tac.styleName,tactics:tac.tactics,notes:tac.notes,players,notable};
}
export function previewLineups(state,fixture,setup=baseSetup(state,eligibleFor(state,fixture))) {
  if(!hasStartingEleven(setup.selection))return null;
  const opp = opponentId(state, fixture);
  const positions=slotPositions(setup.formation,setup.shape),otherPositions=slotPositions(schoolTactics(state,opp).formation);
  return {
    positions,otherPositions,
    own:positions.map((pos,i)=>engineAbilities(state.persons[setup.selection[i]],pos,teamMoodBoostOf(state))),
    other:otherPositions.map((pos,i)=>opponentPlayer(state,fixture,opp,i,pos).ab)
  };
}

export function completeOfficial(state, session, result) {
  const fixture = state.matches[session.id];
  if (!fixture || fixture.res || !isOwnMatch(state, fixture) || fixture.day !== session.fixtureDay || state.clock.day !== session.day) throw new Error('試合は保存済みか、日付が変わりました');
  if (!result.finished || result.engine !== ENGINE_VERSION || result.input.seed !== session.input.seed) throw new Error('試合結果が未確定です');
  if (fixture.rules.ko && result.score[0] === result.score[1] && result.frame.pk[0] === result.frame.pk[1]) throw new Error('勝者が決まっていません');
  const next = copyState(state), own = matchRecord(result);
  const scores = session.selfAway ? result.score.slice().reverse() : result.score;
  const penalties = fixture.rules.ko && result.score[0] === result.score[1] ? result.frame.pk.slice() : null;
  next.matches[fixture.id].res = { h: scores[0], a: scores[1], pk: penalties && (session.selfAway ? penalties.reverse() : penalties), et: result.events.some(e => e[1] === 7) };
  next.matches[fixture.id].own = { ...own, selfAway: session.selfAway, ...(session.colors ? { colors: structuredClone(session.colors) } : {}), ...(session.venue ? { venue: session.venue } : {}) }; // venue: 会場。colors: そのときのユニフォームの色（再生で使う。見た目だけ）
  next.meta.engineVersion = result.engine;
  recordTrainingMatch(next,result,session.id);
  recordDiscipline(next,fixture,result.input,result.events); // 警告の累積・出場停止（公式戦のみ）
  resolveOtherMatches(next);
  processRetirement(next);
  return next;
}

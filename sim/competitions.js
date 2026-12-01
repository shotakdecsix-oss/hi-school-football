import {generateYouthAbility} from './youthAbility.js';
import { schoolKit, matchKits } from '../data/kits.js';
import {roleAbilityKeys} from './players.js';
import {upgradeSchoolNames} from './schoolNames.js';
import { calendar, dayFromDate } from './clock.js';
import { hash4, hashStr } from '../engine/core/rng.js';
import { PURPOSE, randomInt } from './rng.js';
import { ownPlayers, roleScore, isActivePlayer, roleAbilityAverage } from './players.js';
import { TEST_PROFILE,WINTER_CUPS,isKnownProfile } from './seasonProfile.js';
import { planStaged,arrangeRound } from './stagedCup.js';
import { hasTiers,assignInitialTiers,blockTeams,tierName } from './leagueTiers.js';
import { REAL_SCHOOLS } from '../data/real-schools.js';
import { prepareFriendly, matchRecord, baseSetup, saveBaseSetup, slotPositions,engineAbilities,hasStartingEleven } from './friendly.js';
import {retireSeniors} from './generation.js';
import { ENGINE_VERSION } from '../engine/consts.js';
import { recordTrainingMatch } from './training.js';
import {opponentTraits} from './traits.js';
import {schoolTactics} from './schoolTactics.js';
import {matchAvailable} from './injuries.js';
import {banOf,recordDiscipline} from './suspensions.js';
import { venueOf } from './venue.js';
import {NAME_MATERIALS} from './materials.js';

const alloc = (s, type) => `${type}${(s.meta.nextId[type]++).toString(36)}`;
export const isOwnMatch = (s, m) => m.home === s.ownSchool || m.away === s.ownSchool;
export const opponentId = (s, m) => m.home === s.ownSchool ? m.away : m.home;
export const seasonCompetitions = (s,year=calendar(s.clock.day).season) => Object.values(s.comps).filter(c => c.profile&&c.season===year);
export function dueMatch(state) {
  return Object.values(state.matches).filter(m => isOwnMatch(state, m) && m.res === null && m.day <= state.clock.day)
    .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id))[0] || null;
}
export function nextOwnMatch(state) {
  return Object.values(state.matches).filter(m => isOwnMatch(state, m) && m.res === null)
    .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id))[0] || null;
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
  if (tail) return info.name === '決勝トーナメント' ? tail : `${info.name} ${tail}`;
  return `${info.name} ${info.blocks && local === info.rounds ? 'ブロック決勝' : local + '回戦'}`;
}
export function winnerOf(match) {
  if (!match.res) return null;
  const { h, a, pk } = match.res;
  if (h !== a) return h > a ? match.home : match.away;
  if (pk && pk[0] !== pk[1]) return pk[0] > pk[1] ? match.home : match.away;
  return null;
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
  for (const comp of seasonCompetitions(state)) {
    const wasComplete = comp.status === 'complete';
    if (comp.kind === 'league') {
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
    if (!wasComplete && comp.status === 'complete') announceEnd(state, comp);
  }
  ensureWinterCompetitions(state);
}
const nationalSchools=[
  ['北海道','札幌星見台高校'],['宮城','仙台青嶺台高校'],['東京','東京みずき野高校'],
  ['新潟','新潟雪代野高校'],['愛知','名古屋千種野高校'],['大阪','大阪緑川台高校'],['福岡','福岡白波台高校']
];
function addWinterCup(state,qualifier,code,teams,days) {
  const def=WINTER_CUPS[code],id=alloc(state,'c');
  const comp={id,code,name:def.name,kind:'cup',season:qualifier.season,level:0,teams,
    rounds:[],bracket:[],table:[],status:'active',champion:null,profile:qualifier.profile,
    plan:{days,rules:structuredClone(def.rules),finalRules:structuredClone(def.roundRules?.at(-1)||def.rules),
      ...(def.roundRules?{roundRules:structuredClone(def.roundRules)}:{}),maxGrade:def.maxGrade||3,source:def.source,
      note:'8校に縮めた試験版です。日付の参考は2026年度のみ。',profileLabel:TEST_PROFILE.label,sourceYear:2026}};
  state.comps[id]=comp;
  cupRound(state,comp,draw(state,teams,id));
}
export function ensureWinterCompetitions(state) {
  if(state.meta.schemaVersion<12)return;
  const comps=seasonCompetitions(state).filter(c=>isKnownProfile(c.profile));
  for(const [qualifierCode,code] of [['championship','national'],['rookie','winterKanto']]){
    const q=comps.find(c=>c.code===qualifierCode);
    if(!q?.champion||comps.some(c=>c.code===code))continue;
    const days=WINTER_CUPS[code].dates.map(([m,d])=>dayFromDate(q.season+1,m,d));
    if(state.clock.day>days[0])continue;
    let teams;
    if(code==='national'){
      const others=nationalSchools.map(([area,name],i)=>{
        const existing=Object.values(state.schools).find(s=>s.name===name);
        if(existing)return existing.id;
        const id=alloc(state,'s');
        state.schools[id]={id,name,area,kind:'public',detail:'lazy',roster:[],nationalGuest:true,
          power:(85+hash4(state.meta.seed,PURPOSE.school,i,1)%31)/10};
        return id;
      });
      teams=[q.champion,...others];
    }else{
      const semifinalists=q.rounds.at(-2).flatMap(id=>[state.matches[id].home,state.matches[id].away]);
      const pool=comps.find(c=>c.code==='championship')?.teams||[];
      teams=[...semifinalists,...draw(state,pool.filter(id=>!q.teams.includes(id)),code).slice(0,4)];
      if(teams.length!==8)continue;
    }
    addWinterCup(state,q,code,teams,days);
  }
}
// 未使用の実在校（検証用）を強い順に1校。自校と同名は飛ばす。
function realSchoolFor(state) {
  const used = new Set(Object.values(state.schools).map(x => x.name));
  return REAL_SCHOOLS.find(r => !used.has(r[0])) || null;
}
export function createSeason(initial, profile = TEST_PROFILE) {
  const date=calendar(initial.clock.day);
  if (date.month!==4||date.date!==1||seasonCompetitions(initial).length) throw new Error('年間日程は年度初日に一度だけ作成します');
  if (!Number.isInteger(profile.schoolCount) || profile.schoolCount < profile.leagueSize || profile.leagueSize < 2 || profile.leagueSize % 2 ||
      profile.leagueDates.length !== (profile.leagueSize - 1) * 2) throw new Error('リーグ構成が不正です');
  const state = structuredClone(initial), year = calendar(state.clock.day).season;
  const toDay = ([m, d]) => dayFromDate(m < 4 ? year + 1 : year, m, d);
  const known=[...new Set(Object.values(state.comps).filter(c=>c.profile===profile.id&&c.code!=='national').flatMap(c=>c.teams))].filter(id=>id!==state.ownSchool);
  const teams = [state.ownSchool,...known.slice(0,profile.schoolCount-1)], areas = ['横浜','川崎','横須賀','藤沢','相模原','小田原'];
  for (let i = teams.length; i < profile.schoolCount; i++) {
    const id = alloc(state, 's'); teams.push(id);
    const real = profile.realSchools ? realSchoolFor(state) : null;
    if (real) { state.schools[id] = { id, name: real[0], area: real[1], kind: real[2], detail: 'lazy', roster: [], power: real[3] }; continue; }
    state.schools[id] = { id, name: `${areas[(i-1)%areas.length]}・試験${String(i+1).padStart(2,'0')}高校（仮）`,
      area: areas[(i-1)%areas.length], kind: i % 4 ? 'public' : 'private', detail: 'lazy', roster: [],
      power: (40 + hash4(state.meta.seed, PURPOSE.school, hashStr(id), 0) % 61) / 10 };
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
    plan: { days: profile.leagueDates.map(toDay), rules: structuredClone(profile.leagueRules), source: profile.leagueSource, note: profile.note, profileLabel: profile.label,sourceYear:2026 } };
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
    if (def.stages) {
      if (def.dates.length !== def.stages.reduce((a, st) => a + st.rounds, 0)) throw new Error('カップ構成が不正です');
    } else if (def.size > teams.length || def.size < 2 || def.dates.length !== Math.ceil(Math.log2(def.size))) throw new Error('カップ構成が不正です');
    const participants = def.stages ? teams.slice() : [state.ownSchool, ...draw(state, teams.slice(1), def.code).slice(0, def.size-1)];
    const comp = { id: alloc(state, 'c'), code: def.code, name: def.name, kind: 'cup', season: year, level: 0,
      teams: participants, rounds: [], bracket: [], table: [], status: 'active', champion: null, profile: profile.id,
      plan: { days: def.dates.map(toDay), rules: structuredClone(def.rules), finalRules: structuredClone(def.finalRules || def.rules),
        maxGrade: def.maxGrade || 3, source: def.source, note: profile.note, profileLabel: profile.label,sourceYear:2026 } };
    state.comps[comp.id] = comp;
    if (def.stages) { // 段のある大会: 強さの順位から、直接入る学校を決める
      const plan = planStaged(state, def, participants);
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
      const grid = Array(pairs).fill(null), seeds = rank.slice(0, byes), rest = shuffled.filter(id => !seeds.includes(id));
      seeds.forEach((id, r) => { grid[rev(r)] = [id, null]; });
      for (let i = 0; i < pairs; i++) if (!grid[i]) grid[i] = [rest.shift(), rest.shift()];
      for (const pair of grid) slots.push(...pair);
    } else {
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
  let again = true;
  while (again) {
    again = false;
    for (const m of Object.values(state.matches)) if (!m.res && !isOwnMatch(state, m) && m.day <= state.clock.day) {
      m.res = simpleResult(state, m); again = true;
    }
    settleCompetitions(state);
    again = Object.values(state.matches).some(m => !m.res && !isOwnMatch(state,m) && m.day <= state.clock.day);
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
  session.venue = venueOf(state, state.comps[fixture.comp], fixture.round, fixture.home); // 会場（見た目だけ）
  session.input.seed = hash4(state.meta.seed, PURPOSE.match, hashStr(fixture.id), fixture.day);
  session.input.rules = {...structuredClone(fixture.rules),injury:true};
  session.input.importance = matchImportance(state.comps[fixture.comp], fixture.round);
  // 相手校ごとの陣形・指示（学校から決まる。保存はしない）。相手の選手は陣形の位置に合わせて作る。
  const tac = schoolTactics(state, opp); session.input.teams[1].formation = tac.formation; session.input.teams[1].tactics = structuredClone(tac.tactics);
  for (const [i, p] of [...session.input.teams[1].players, ...session.input.teams[1].bench].entries()) {
    p.id = `${opp}-${i}`;
    p.name = opponentName(state,opp,i);
    p.ab = opponentAbilities(state,fixture,i,session.input.teams[1].formation);
    // 練習相手用の仮特性を消し、この学校・年度・人物の固定特性へ置き換える。
    delete p.traits;
    // 簡易校の基準配置から生成し、自校の当日陣形を変えても同じ人物の特性は変えない。
    const traits=opponentTraitIds(state,fixture,opp,i);
    if(traits.length)p.traits=traits;
  }
  return session;
}
// 相手の選手の名前・特性は、学校・席・年度で決まる（試合の種や自校の陣形に依らない）。
// 試合前の「対戦相手」画面と、試合の入力（prepareOfficial）が同じ人物になるよう、ここに共通化する。
function opponentName(state,opp,i) {
  const key=hashStr(opp),{surnames,givenNames}=NAME_MATERIALS;
  return [surnames[hash4(state.meta.seed,PURPOSE.surname,key,i)%surnames.length].name,givenNames[hash4(state.meta.seed,PURPOSE.given,key,i)%givenNames.length].name].join(' ');
}
function opponentTraitIds(state,fixture,opp,i) {
  if(state.meta.schemaVersion<18)return [];
  const positions=slotPositions('4-4-2'),pos=i<11?positions[i]:i===11?'GK':positions[(i-11)%10+1];
  const id=`${opp}-${i}:${calendar(fixture.day).season}`;
  const grade=randomInt(state.meta.seed,PURPOSE.opponentTraitGrade,id,0,1,3);
  return opponentTraits(state.meta.seed,id,pos,opponentAbilities(state,fixture,i),{
    months:(grade-1)*(i<11?9:5), abilities:opponentAbilities(state,fixture,i,'4-4-2',grade),
  });
}
// 試合前に見せる相手の先発11人（名前・背番号・位置・特性・選手評に使う能力）と、能力が高い順の注目選手。能力値そのものは画面に出さない。
export function previewOpponent(state,fixture) {
  const opp=opponentId(state,fixture),tac=schoolTactics(state,opp),formation=tac.formation,positions=slotPositions(formation);
  const players=positions.map((pos,i)=>{const ab=opponentAbilities(state,fixture,i,formation);
    return {slot:i,pos,no:i+1,name:opponentName(state,opp,i),ab,traits:opponentTraitIds(state,fixture,opp,i),score:roleAbilityAverage(ab,pos)};});
  const notable=players.slice().sort((a,b)=>b.score-a.score||a.slot-b.slot).slice(0,3);
  return {school:opp,formation,style:tac.style,styleName:tac.styleName,tactics:tac.tactics,notes:tac.notes,players,notable};
}
function opponentAbilities(state,fixture,slot,formation='4-4-2',grade=Math.min(3,state.comps[fixture.comp]?.plan?.maxGrade??3)) {
  const school=opponentId(state,fixture),power=state.schools[school].power;
  if(state.meta.schemaVersion>=17){
    const positions=slotPositions(formation),pos=slot<11?positions[slot]:slot===11?'GK':positions[(slot-11)%10+1];
    const level=power>=8?'strong':power>=6?'standard':'weak';
    const profile=generateYouthAbility(state.meta.seed,`${school}:${calendar(fixture.day).season}:${slot}`,pos,grade,roleAbilityKeys(pos),level);
    return profile.ab.map(n=>n/10);
  }
  const seed=hash4(state.meta.seed,PURPOSE.match,hashStr(fixture.id),fixture.day);
  return Array.from({length:32},(_,k)=>Math.max(1,Math.min(20,power+
    (hash4(seed,PURPOSE.opponent,slot,k)%31-15)/10+(slot===0&&k>=27?3:0))));
}

export function previewLineups(state,fixture,setup=baseSetup(state,eligibleFor(state,fixture))) {
  if(!hasStartingEleven(setup.selection))return null;
  const positions=slotPositions(setup.formation),opposing=schoolTactics(state,opponentId(state,fixture)).formation,otherPositions=slotPositions(opposing);
  return {
    positions,otherPositions,
    own:positions.map((pos,i)=>engineAbilities(state.persons[setup.selection[i]],pos)),
    other:otherPositions.map((_,i)=>opponentAbilities(state,fixture,i,opposing))
  };
}

export function completeOfficial(state, session, result) {
  const fixture = state.matches[session.id];
  if (!fixture || fixture.res || !isOwnMatch(state, fixture) || fixture.day !== session.fixtureDay || state.clock.day !== session.day) throw new Error('試合は保存済みか、日付が変わりました');
  if (!result.finished || result.engine !== ENGINE_VERSION || result.input.seed !== session.input.seed) throw new Error('試合結果が未確定です');
  if (fixture.rules.ko && result.score[0] === result.score[1] && result.frame.pk[0] === result.frame.pk[1]) throw new Error('勝者が決まっていません');
  const next = structuredClone(state), own = matchRecord(result);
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

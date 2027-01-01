import {validRegPos} from './regPosition.js';
import { calendar } from './clock.js';
import { validMatchInput, validMatchSummary, validExtremeRecap, validateSetup, replayInput, validRules } from './friendly.js';
import { validateTraining } from './training.js';
import {validMatchStats} from './matchStats.js';
import {validPeriodSummary} from './seasonReview.js';
import {validGenerationNotice} from './generation.js';
import {validYearEvent} from './yearEvents.js';
import {validateRecruiting} from './recruiting.js';
import {validateCoach} from './coach.js';
import {validDevelopment} from './youthAbility.js';
import {validTeamGrowth} from './growthTracking.js';
import {validGrowthHistory} from './growthHistory.js';
import {validAlumni} from './careers.js';
import {validDiscipline} from './suspensions.js';
import {validCohesion} from './cohesion.js';
import {validateInjury,INJURIES} from './injuries.js';
import {validPlayerMood,FMGR_MAX} from './playerMood.js';
import {validFocus} from './trainingFocus.js';
import {POSITIONS,validAceNumbers} from './players.js';
import {POSITION_TICKS_PER_LEVEL} from './training.js';
import {validStart} from './startConditions.js';
import {ACTIONS} from './clubActivities.js';
import {validTraits,validTraitProgress,validTraitGains} from './traits.js';
import {validFinance} from './finance.js';
import {validEquipment} from './equipment.js';
import {validSponsor,validSponsorNotice} from './sponsor.js';
import {validVendorVisit} from './vendorVisit.js';
import {isConversionPosition,validConversion,validConversionInteraction,validConversionUsage,validPositionChanges} from './conversion.js';
import {TALK,TALK_TOPICS,allowedChoice} from './talk.js';
import {validClubArcs,validArcNotice} from './arcClub.js';
import {validBigEventNotice} from './bigEvent.js';
import {validVisitNotice} from './alumniVisit.js';
import {validSeasonTrainingReport} from './trainingSeason.js';
const validCampGains = (g, s) => g === undefined || object(g) && Object.entries(g).every(([id, list]) => s.persons[id] && Array.isArray(list) &&
  list.every(x => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && x[0] < 32 && Number.isInteger(x[1]) && x[1] >= 1));
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const validThrough = (n, day) => Number.isSafeInteger(n) && n >= 0 && n <= day;
function validTalkHistory(talk, day) {
  return talk === undefined || object(talk) && Array.isArray(talk.hist) && talk.hist.length <= TALK.historyLimit &&
    talk.hist.every((entry, i, history) => Array.isArray(entry) && entry.length === 3 &&
      validThrough(entry[0], day) && (i === 0 || entry[0] > history[i - 1][0]) && allowedChoice(entry[1], entry[2]));
}
export function checkState(s) {
  const errors = [];
  if (!object(s)) return ['状態がオブジェクトではありません'];
  for (const key of ['meta', 'clock', 'manager', 'persons', 'schools', 'ext', 'jhs', 'club', 'comps', 'matches', 'recruit', 'archive']) {
    if (!object(s[key])) errors.push(`${key}がありません`);
  }
  for (const key of ['inbox', 'arcs']) if (!Array.isArray(s[key])) errors.push(`${key}が配列ではありません`);
  if (errors.length) return errors;
  if (!Number.isInteger(s.meta.schemaVersion) || s.meta.schemaVersion < 1) errors.push('版が不正です');
  if (!Number.isInteger(s.meta.seed) || s.meta.seed < 0 || s.meta.seed > 0xffffffff) errors.push('種が不正です');
  if (!Number.isFinite(s.meta.playSec) || s.meta.playSec < 0) errors.push('プレイ時間が不正です');
  if (!object(s.meta.nextId) || ['p', 's', 'c', 'm', 'e'].some(k => !Number.isSafeInteger(s.meta.nextId[k]) || s.meta.nextId[k] < 1)) errors.push('採番が不正です');
  if (!validStart(s.meta.start)) errors.push('開始条件が不正です');
  try { calendar(s.clock.day); } catch { errors.push('日数が不正です'); }
  const ref = (table, id, label, nullable = false) => {
    if (nullable && id === null) return;
    if (typeof id !== 'string' || !Object.hasOwn(table, id)) errors.push(`${label}の参照先がありません`);
  };
  ref(s.schools, s.ownSchool, '自校', true);
  if (s.ownSchool === null) errors.push('自校がありません');
  if (!validFinance(s)) errors.push('運営の記録が不正です');
  if (!validClubArcs(s)) errors.push('続きものの記録が不正です');
  if (!validEquipment(s)) errors.push('装備の記録が不正です');
  if (!validSponsor(s.club?.sponsor)) errors.push('スポンサーの記録が不正です');
  ref(s.persons, s.manager.person, '監督', true);
  for (const [id, school] of Object.entries(s.schools)) {
    if (!object(school) || school.id !== id || !Array.isArray(school.roster)) { errors.push(`学校${id}が不正です`); continue; }
    for (const p of school.roster) ref(s.persons, p, '部員');
    if (new Set(school.roster).size !== school.roster.length) errors.push('部員名簿が重複しています');
    for (const p of school.roster) if (s.persons[p]?.school !== id) errors.push('名簿と所属が一致しません');
    if (school.mgr != null) ref(s.persons, school.mgr, '学校監督');
  }
  let conversions=0;
  for (const [id, p] of Object.entries(s.persons)) {
    if (!object(p) || p.id !== id) { errors.push(`人物${id}が不正です`); continue; }
    if (p.school != null) ref(s.schools, p.school, '所属学校');
    if (!Array.isArray(p.name) || p.name.length !== 2 || p.name.some(x => typeof x !== 'string' || !x) ||
        !Array.isArray(p.kana) || p.kana.length !== 2 || p.kana.some(x => typeof x !== 'string' || !x)) errors.push('人物名が不正です');
    if (p.play) {
      const play = p.play;
      if(play.conversion!==undefined)conversions++;
      if(!validConversion(s,p))errors.push('コンバート指導の記録が不正です');
      if(!validTraits(play.traits)||!validTraitProgress(play.traitProgress,play.traits,s.clock.day))errors.push('スキル・発現経験が不正です');
      if (!Array.isArray(play.ab) || play.ab.length !== 32 || play.ab.some(x => !Number.isInteger(x) || x < 0 || x > 200)) errors.push('能力が不正です');
      if(!validDevelopment(play.development,play.ab))errors.push('能力別の到達点が不正です');
      if (!object(play.pos) || Object.values(play.pos).some(x => !Number.isInteger(x) || x < 0 || x > 20)) errors.push('位置適性が不正です');
      if(play.mainPosition!==undefined&&!POSITIONS.includes(play.mainPosition)||play.positionExperience!==undefined&&
        (!object(play.positionExperience)||Object.entries(play.positionExperience).some(([pos,ticks])=>!POSITIONS.includes(pos)||!Number.isInteger(ticks)||ticks<0||ticks>=POSITION_TICKS_PER_LEVEL)))errors.push('位置の出場経験が不正です');
      if(!validRegPos(play.regPos,s.clock.day))errors.push('登録ポジションの記録が不正です');
      const outside=p.status==='graduate'||p.status==='prospect';
      if ((outside ? p.grade!==null||p.school!==null : !Number.isInteger(p.grade)||p.grade<1||p.grade>3) || !Number.isInteger(play.no) || play.no < 1 || !['A', 'B'].includes(play.squad)) errors.push('部員情報が不正です');
      if (!object(play.body) || !Number.isFinite(play.body.h) || !Number.isFinite(play.body.w) || !['left', 'right'].includes(play.body.foot)) errors.push('身体情報が不正です');
      if (!object(play.cond) || !Number.isFinite(play.cond.form) || !Number.isFinite(play.cond.fatigue) || play.cond.fatigue < 0 || play.cond.fatigue > 100) errors.push('状態が不正です');
      if(!validateInjury(play.cond?.injury))errors.push('怪我の記録が不正です');
      if(!validPlayerMood(play.cond))errors.push('意欲・不満の記録が不正です');
      if(!validTalkHistory(play.talk,s.clock.day))errors.push('交流の履歴が不正です');
      if(play.breakthroughDay!==undefined&&(!Number.isInteger(play.breakthroughDay)||play.breakthroughDay<0||play.breakthroughDay>s.clock.day))errors.push('飛躍の記録が不正です');
      if(play.focus!==undefined&&!validFocus(play.focus))errors.push('個人の重点テーマが不正です');
      let lastActionDay=-1;
      if(play.interactions!==undefined&&(!Array.isArray(play.interactions)||play.interactions.some((e,i,list)=>{
        if(!object(e)||!Number.isInteger(e.day)||e.day<0||e.day>s.clock.day||i>0&&e.day<list[i-1]?.day||
          (!Object.hasOwn(ACTIONS,e.kind)&&e.kind!=='conversionComplete')||['camp','talk'].includes(e.kind)||
          typeof e.said!=='string'||e.said.length>100||e.reversal!==undefined&&(e.kind!=='challenge'||e.reversal!==true)||
          (e.kind==='instruction'? !Number.isInteger(e.ability)||e.ability<0||e.ability>=32 : e.ability!==undefined)||
          !validConversionInteraction(e))return true;
        if(e.kind==='conversionComplete')return false; // 試合後に当日分の別行動もできる。
        if(e.day===lastActionDay)return true;
        lastActionDay=e.day;
        return false;
      })))errors.push('やり取りの履歴が不正です');
    }
  }
  const conversionUsage=s.club.training?.conversionUsage;
  if(conversions>1||conversions&&conversionUsage!==undefined||!validConversionUsage(conversionUsage,s.clock.day)||
    !validPositionChanges(s.club.training?.positionChanges,s,s.clock.day))errors.push('部のコンバート指導の記録が不正です');
  if(s.club.actions?.slots?.some?.(e=>e?.kind==='conversion'&&(!isConversionPosition(e.position)||
    !s.persons[e.target]?.play?.interactions?.some?.(h=>h?.kind==='conversion'&&h.day===s.club.actions.day&&h.position===e.position))))
    errors.push('コンバート指導の行動枠が不正です');
  if(s.club.actions?.slots?.some?.(e=>e?.kind==='talk'&&
    !s.persons[e.target]?.play?.talk?.hist?.some?.(h=>h?.[0]===s.club.actions.day&&
      Object.hasOwn(TALK_TOPICS,h[1])&&TALK_TOPICS[h[1]].consultation&&h[2]!=='watch'&&allowedChoice(h[1],h[2]))))
    errors.push('交流の行動枠が不正です');
  const changed=s.club.lineup?.formationChangedDay, links=s.club.talkLinks;
  if(changed!==undefined&&!validThrough(changed,s.clock.day))errors.push('陣形を変更した日が不正です');
  if(links!==undefined&&(!object(links)||Object.entries(links).some(([pair,day])=>{
    const ids=pair.split('|');
    return ids.length!==2||ids[0]>=ids[1]||ids.some(id=>!Object.hasOwn(s.persons,id))||!validThrough(day,s.clock.day);
  })))errors.push('交流による連携の記録が不正です');
  for (const [id, c] of Object.entries(s.comps)) {
    if (!object(c) || c.id !== id || !Array.isArray(c.teams) || !Array.isArray(c.rounds)) { errors.push(`大会${id}が不正です`); continue; }
    for (const team of c.teams) ref(s.schools, team, '大会参加校');
    if (c.profile) {
      if (new Set(c.teams).size !== c.teams.length || !['league','cup'].includes(c.kind) ||
          !['active','complete'].includes(c.status) || !object(c.plan) || !Array.isArray(c.plan.days) ||
          c.plan.days.some((d,i) => !Number.isSafeInteger(d) || d < 0 || i > 0 && d <= c.plan.days[i-1]) ||
          !validRules(c.plan.rules) || c.rounds.length > c.plan.days.length) errors.push('大会の計画が不正です');
      if (c.kind === 'cup' && (!validRules(c.plan?.finalRules) || !Array.isArray(c.bracket) || c.bracket.length !== c.rounds.length ||
          c.bracket.some(round => !Array.isArray(round) || round.some(node => !object(node) ||
            (node.bye ? !c.teams.includes(node.bye) : !Object.hasOwn(s.matches,node.match)))))) errors.push('勝ち上がり表が不正です');
      if(c.plan?.roundRules!==undefined&&(!Array.isArray(c.plan.roundRules)||c.plan.roundRules.length!==c.plan.days?.length||
        !c.plan.roundRules.every(validRules)))errors.push('回戦ごとの試合規定が不正です');
      if (c.kind === 'league' && (!Array.isArray(c.table) || c.table.length !== c.teams.length ||
          new Set(c.table.map(row => row?.[0])).size !== c.teams.length ||
          c.table.some(row => !Array.isArray(row) || row.length !== 8 || !c.teams.includes(row[0]) || row.slice(1).some(n => !Number.isSafeInteger(n) || n < 0)))) errors.push('順位表が不正です');
      if (c.champion && !c.teams.includes(c.champion)) errors.push('優勝校が不正です');
    }
    for (const round of c.rounds) {
      if (!Array.isArray(round)) errors.push('大会の回戦が不正です');
      else for (const m of round) ref(s.matches, m, '大会の試合');
    }
  }
  for (const [id, m] of Object.entries(s.matches)) {
    if (!object(m) || m.id !== id || !Number.isSafeInteger(m.day) || m.day < 0) { errors.push(`試合${id}が不正です`); continue; }
    ref(s.comps, m.comp, '試合の大会');
    ref(s.schools, m.home, 'ホーム校'); ref(s.schools, m.away, 'アウェイ校');
    const comp = s.comps[m.comp];
    if (comp?.profile) {
      if (!validRules(m.rules) || m.home === m.away || !comp.teams.includes(m.home) || !comp.teams.includes(m.away) ||
          !Number.isInteger(m.round) || m.round < 1 || !comp.rounds[m.round-1]?.includes(id) || m.day !== comp.plan?.days?.[m.round-1]) errors.push('公式戦の日程が不正です');
      if (m.res && (!Number.isSafeInteger(m.res.h) || !Number.isSafeInteger(m.res.a) || m.res.h < 0 || m.res.a < 0 ||
          m.res.pk !== null && (!Array.isArray(m.res.pk) || m.res.pk.length !== 2 || m.res.pk.some(n => !Number.isSafeInteger(n) || n < 0)) ||
          m.rules?.ko && m.res.h === m.res.a && (!m.res.pk || m.res.pk[0] === m.res.pk[1]))) errors.push('公式戦の結果が不正です');
      if (m.own && m.own.selfAway !== (m.away === s.ownSchool)) errors.push('自校のホーム・アウェイ記録が不正です');
    }
    if (m.own && (!validMatchInput(replayInput(m),m.own.engine) || !Number.isInteger(m.own.engine) || typeof m.own.check !== 'string' ||
        !validMatchSummary(m.own.sum, replayInput(m)) || !validMatchStats(m.own.stats, replayInput(m)) || !validExtremeRecap(m.own.extreme) ||
        !object(m.res) || !Number.isInteger(m.res.h) || !Number.isInteger(m.res.a) || m.res.h < 0 || m.res.a < 0)) errors.push('試合記録が不正です');
  }
  if (!object(s.club.lineup) || !object(s.club.lineup.starters) || !Array.isArray(s.club.lineup.subs) ||
      !Array.isArray(s.club.tactics) || !object(s.club.training) || !object(s.club.actions)) errors.push('部の構造が不正です');
  else {
    for (const id of [...Object.values(s.club.lineup.starters), ...s.club.lineup.subs]) ref(s.persons, id, '出場選手');
    if (s.club.lineup.benchPos !== undefined && !(Array.isArray(s.club.lineup.benchPos) && s.club.lineup.benchPos.length >= 7 && s.club.lineup.benchPos.length <= 15 && s.club.lineup.benchPos.every(v => v === null || typeof v === 'string'))) errors.push('控えのポジションが不正です');
    if (s.club.lineup.tactic !== null) {
      const tactic = s.club.tactics.find(t => t?.id === s.club.lineup.tactic);
      try { validateSetup(s, { formation: tactic?.shape?.def, ...(tactic?.shape?.pos!==undefined?{shape:tactic.shape.pos,...(tactic.shape.roles!==undefined?{roles:tactic.shape.roles}:{})}:{}), zones:tactic?.zones, zones10:tactic?.zones10, setp:tactic?.setp, instr:tactic?.instr, selection: [...Object.values(s.club.lineup.starters), ...s.club.lineup.subs] }); }
      catch { errors.push('基本スタメンが不正です'); }
    }
  }
  if (!Array.isArray(s.recruit.pool) || !Array.isArray(s.archive.seasons) ||
      !object(s.archive.records) || !object(s.archive.numbers) || !object(s.archive.growth) || !validTeamGrowth(s.archive.growth?.team,s.clock.day) || !validGrowthHistory(s.archive.growth?.hist) || !validAlumni(s.archive.alumni, s) || !validDiscipline(s.archive.discipline, s) || !validCohesion(s.club.cohesion) || !object(s.archive.replays)) errors.push('未使用の入れ物が不正です');
  if(!validateTraining(s)) errors.push('練習・成長の記録が不正です');
  if(!validateRecruiting(s))errors.push('視察・勧誘の記録が不正です');
  if(!validateCoach(s))errors.push('監督の設定・目標が不正です');
  {
    const roster=s.schools[s.ownSchool]?.roster||[];
    if(roster.some(id=>s.persons[id]?.status!=='student')||new Set(roster.map(id=>s.persons[id]?.play?.no)).size!==roster.length)errors.push('現役名簿・背番号が不正です');
    const cap=s.club.captain,fm=s.club.fmgr;
    if(!(cap===null||typeof cap==='string'&&roster.includes(cap)))errors.push('主将が不正です');
    if(!validAceNumbers(s.club.aceNos))errors.push('特別な背番号が不正です'); // B100 段2（最大3つ・1〜99・重複なし）
    if(!(fm===null||object(fm)&&Object.keys(fm).sort().join()==='day,n'&&Number.isSafeInteger(fm.day)&&fm.day>=0&&fm.day<=s.clock.day&&Number.isSafeInteger(fm.n)&&fm.n>=1&&fm.n<=FMGR_MAX))errors.push('女性マネージャーが不正です');
    if(object(s.archive.numbers)&&!Object.entries(s.archive.numbers).every(([year,row])=>/^[0-9]{4}$/.test(year)&&object(row)&&Object.entries(row).every(([no,id])=>/^[1-9][0-9]?$/.test(no)&&Object.hasOwn(s.persons,id))))errors.push('年度の背番号記録が不正です');
    // B100 段3: 引退時の背番号と主将の記録（年度→{nos:{番号:人物}, captain}）
    if(!object(s.archive.retired)||!Object.entries(s.archive.retired).every(([year,r])=>/^[0-9]{4}$/.test(year)&&object(r)&&Object.keys(r).sort().join()==='captain,nos'&&object(r.nos)&&
      Object.entries(r.nos).every(([no,id])=>/^[1-9][0-9]?$/.test(no)&&Object.hasOwn(s.persons,id))&&(r.captain===null||Object.hasOwn(s.persons,r.captain))))errors.push('引退時の背番号の記録が不正です');
    if(Array.isArray(s.archive.seasons)&&object(s.archive.records)){
      const valid=a=>{
        if(!a||!Number.isSafeInteger(a.year)||a.year<2026||!Array.isArray(a.squad)||!Array.isArray(a.results))return false;
        const r=s.archive.records[`season:${a.year}`];
        return a.squad.every(row=>Array.isArray(row)&&row.length===4&&s.persons[row[0]]&&Number.isSafeInteger(row[1])&&row[1]>0&&Number.isInteger(row[3])&&row[3]>=1&&row[3]<=3)&&
          new Set(a.squad.map(row=>row[0])).size===a.squad.length&&(a.captain===null||a.squad.some(row=>row[0]===a.captain))&&a.results.every(result=>s.comps[result?.comp]?.season===a.year)&&
          r?.year===a.year&&validPeriodSummary(r.summary,s.persons)&&Number.isFinite(r.playSec)&&r.playSec>=0&&
          Array.isArray(r.growth)&&r.growth.every(p=>s.persons[p?.id]&&Number.isFinite(p.gain)&&p.gain>=0)&&
          Array.isArray(r.competitions)&&r.competitions.every(c=>s.comps[c?.id]?.season===a.year&&typeof c.name==='string');
      };
      if(new Set(s.archive.seasons.map(a=>a?.year)).size!==s.archive.seasons.length||!s.archive.seasons.every(valid))errors.push('年度記録が不正です');
    }
  }
  for (const item of s.inbox) {
    if (!object(item) || !Number.isSafeInteger(item.day) || item.day < 0 || typeof item.need !== 'boolean' || typeof item.done !== 'boolean') errors.push('通知が不正です');
    if(item?.kind==='yearEvent'&&!validYearEvent(item))errors.push('年度のお知らせが不正です');
    if(item?.kind==='sponsor'&&!validSponsorNotice(item))errors.push('スポンサーのお知らせが不正です');
    if(item?.kind==='vendor'&&!validVendorVisit(item))errors.push('業者のお知らせが不正です');
    if(['generation','retirement'].includes(item?.kind)&&!validGenerationNotice(item,s))errors.push('世代交代の報告が不正です');
    if(item?.kind==='arc'&&!validArcNotice(item,s))errors.push('続きもののお知らせが不正です');
    if(item?.kind==='bigEvent'&&!validBigEventNotice(item,s))errors.push('兆しのお知らせが不正です');
    if(item?.kind==='alumniVisit'&&!validVisitNotice(item,s))errors.push('卒業生の来訪のお知らせが不正です');
    if(item?.kind==='trainingSeason'&&!validSeasonTrainingReport(item,s))errors.push('鍛錬期の報告が不正です');
    if(item?.kind==='talk'){
      const p=item.params;
      if(item.need!==false||!object(p)||!Object.hasOwn(s.persons,p.player)||!s.persons[p.player]?.play||
        !Object.hasOwn(TALK_TOPICS,p.topic)||!validThrough(item.day,s.clock.day)||
        !Number.isSafeInteger(p.expires)||p.expires<=item.day)errors.push('交流のお知らせが不正です');
    }
    if(item?.kind==='injury'&&(!s.persons[item.params?.id]||!Object.hasOwn(INJURIES,item.params?.kind)||
      (item.params.recovered!==true&&(!Number.isInteger(item.params.until)||item.params.until<=item.day))))errors.push('怪我の報告が不正です');
    if(item?.kind==='camp'&&(!Array.isArray(item.params?.players)||!item.params.players.every(id=>s.persons[id])||
      !Number.isInteger(item.params.attended)||item.params.attended<item.params.players.length||!validCampGains(item.params.gains,s)))errors.push('合宿の報告が不正です');
    if(item?.kind==='birthday'&&(!Array.isArray(item.params?.players)||!item.params.players.length||
      !item.params.players.every(id=>s.persons[id])))errors.push('誕生日の報告が不正です');
    if(item?.kind==='growth'&&item.params?.breakthroughs!==undefined&&(!Array.isArray(item.params.breakthroughs)||item.params.breakthroughs.some(b=>!s.persons[b?.id]||!['training','match','challenge','spontaneous'].includes(b.trigger))))errors.push('飛躍報告が不正です');
    if(item?.kind==='growth'&&item.params?.breakthroughSeen!==undefined&&
      (item.params.breakthroughSeen!==true||!item.params.breakthroughs?.length))errors.push('飛躍通知の確認状態が不正です');
    if(item?.kind==='growth'&&!validPositionChanges(item.params?.positionChanges,s,item.day))errors.push('コンバート指導の週報が不正です');
    if(item?.kind==='growth'&&item.params?.ratings!==undefined){
      const valid=pair=>Array.isArray(pair)&&pair.length===2&&(pair[0]===null||Number.isInteger(pair[0])&&pair[0]>=1&&pair[0]<=5)&&
        typeof pair[1]==='string'&&/^[SABCDEFG]$/.test(pair[1]);
      if(!Array.isArray(item.params.ratings)||!item.params.ratings.every(r=>s.persons[r?.id]&&valid(r.from)&&valid(r.to)))errors.push('評価変動の報告が不正です');
    }
    if(item?.kind==='monthly'&&!validPeriodSummary(item.params,s.persons)||item?.kind==='growth'&&item.params?.summary&&!validPeriodSummary(item.params.summary,s.persons))errors.push('定期報告が不正です');
    if(item?.kind==='monthly'&&!validTraitGains(item.params?.traits,s.persons,item.params?.from,item.params?.to))errors.push('スキルの月次報告が不正です');
    if(item?.kind==='growth'&&!validTraitGains(item.params?.traits,s.persons,Math.max(0,item.day-7),item.day))errors.push('スキルの週報が不正です');
    if(item?.kind==='growth' && (!object(item.params)||!object(item.params.menus)||!Array.isArray(item.params.changes)||
      item.params.changes.some(c=>!Array.isArray(c)||c.length!==4||!s.persons[c[0]]||!Number.isInteger(c[1])||c[1]<0||c[1]>31||
        !Number.isInteger(c[2])||!Number.isInteger(c[3])||c[2]<0||c[3]>200||c[3]<c[2]))) errors.push('成長報告が不正です');
  }
  return errors;
}
export function assertState(state) {
  const errors = checkState(state);
  if (errors.length) throw new Error(`セーブの整合性エラー：${errors.join('、')}`);
  return state;
}

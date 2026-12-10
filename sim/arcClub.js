// B79-A2 高校の続きもの（3話）のつなぎ込み。定義と判定は sim/arc.js（純関数）、ここは状態の読み書きだけ。
// 保存: club.arcs = { run: [{type,a,b,start,ep,next,path,fit}]…最大2, done: [[type,a,b,day,ok(0/1)]]…最大 ARC.doneMax }（SCHEMA 30）。
// お知らせ: inbox の kind 'arc'（params {type,a,b,ep,expires}・need:false）。画面は A4。スイッチ ARC.enabled が false なら何もしない。
import { cloneState } from './cold.js';
import { isOwnMatch } from './competitions.js';
import { ownPlayers, isActivePlayer, primaryPosition } from './players.js';
import { injured } from './injuries.js';
import { personalityOf } from './personality.js';
import { addGenerationNotice } from './generation.js';
import { PURPOSE, randomInt } from './rng.js';
import { ARC, ARC_PATHS, ARC_TYPES, STAFF, arcAnswer, arcCanStart, arcChoices, arcDue, arcInterrupt, arcResolve,
  arcSlotFree, arcStart, transferableTraits } from './arc.js';
import { grantArcTrait, practicedCandidates, traitGainedInMonth, traitHasMenus, traitPracticed } from './traits.js';

export const HS_TYPES = Object.keys(ARC_TYPES).filter(t => ARC_TYPES[t].mode === 'hs');
const COACH = 'coach';
const emptyArcs = () => ({ run: [], done: [] });
const isNotice = e => e.kind === 'arc';
const keyOf = r => `${r.type}:${r.a}:${r.b}`;
const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const member = (state, id) => { const p = state.persons[id]; return isActivePlayer(p) && p.school === state.ownSchool; };
// 先輩から渡せるのは、メニューのある従来の特性だけ（カーブ・新特性・負の特性は渡さない）。
const seniorTraits = p => (p.play.traits || []).filter(traitHasMenus);

function lastTalk(p, day) {
  const last = p.play.talk?.hist?.at(-1);
  return last && day - last[0] <= ARC.wallWindow ? { topic: last[1], choice: last[2] } : null;
}

function startCandidates(state, arcs, day) {
  const players = ownPlayers(state).filter(p => member(state, p.id) && !injured(p, day));
  const list = [];
  const add = (type, a, b) => { if (arcSlotFree({ type, a, b, runs: arcs.run, done: arcs.done })) list.push({ type, a, b }); };
  for (const junior of players) {
    const jt = junior.play.traits || [], pos = primaryPosition(junior);
    for (const senior of players) {
      if (senior === junior) continue;
      if (arcCanStart('mentor', { senior: { position: primaryPosition(senior), grade: senior.grade, traits: seniorTraits(senior) },
        junior: { position: pos, grade: junior.grade, traits: jt } })) add('mentor', junior.id, senior.id);
    }
    if (arcCanStart('wall', { lastTalk: lastTalk(junior, day) })) add('wall', junior.id, COACH);
  }
  return list;
}

function finish(arcs, run, day, ok) {
  arcs.run = arcs.run.filter(r => r !== run);
  arcs.done = [...arcs.done, [run.type, run.a, run.b, day, ok ? 1 : 0]].slice(-ARC.doneMax);
}

// advanceDay が複製した状態に対してだけ呼ぶ。
export function recordClubArcs(state) {
  if (!ARC.enabled) return;
  const day = state.clock.day, seed = state.meta.seed, arcs = state.club.arcs ??= emptyArcs();
  // 1) 期限切れのお知らせ → 中断
  for (const item of state.inbox) {
    if (!isNotice(item) || item.done || item.params.expires > day) continue;
    item.done = true;
    const run = arcs.run.find(r => keyOf(r) === keyOf(item.params) && r.ep === item.params.ep);
    if (run) finish(arcs, run, day, false);
  }
  // 2) 卒業・引退・長期離脱 → 中断（開いているお知らせも閉じる）
  for (const run of [...arcs.run]) {
    const people = [run.a, run.b].filter(id => !STAFF.includes(id));
    const longInjury = people.some(id => state.persons[id]?.play?.cond?.injury?.until - day >= ARC.longInjuryDays);
    if (arcInterrupt(run, { aGone: !member(state, run.a), bGone: !STAFF.includes(run.b) && !member(state, run.b), longInjury })) {
      for (const item of state.inbox) if (isNotice(item) && !item.done && keyOf(item.params) === keyOf(run)) item.done = true;
      finish(arcs, run, day, false);
    }
  }
  if (Object.values(state.matches).some(m => m.day === day && isOwnMatch(state, m))) return;
  // 3) 新しく始める（1日に1つまで）
  if (randomInt(seed, PURPOSE.arcStart, 'start', day, 0, 999) < ARC.startChance) {
    const list = startCandidates(state, arcs, day);
    if (list.length) {
      const draw = c => randomInt(seed, PURPOSE.arcStart, keyOf(c), day, 0, 0xffffffff);
      const c = list.sort((x, y) => draw(x) - draw(y) || compareId(keyOf(x), keyOf(y)))[0];
      arcs.run.push(arcStart({ ...c, at: day }));
    }
  }
  // 4) 届く話（1日に1つまで。開いているお知らせがある続きものは待つ）
  const open = new Set(state.inbox.filter(e => isNotice(e) && !e.done).map(e => keyOf(e.params)));
  if (state.inbox.some(e => isNotice(e) && e.day === day)) return;
  const due = arcs.run.filter(r => arcDue(r, day) && !open.has(keyOf(r))).sort((x, y) => x.next - y.next || compareId(keyOf(x), keyOf(y)))[0];
  if (due) addGenerationNotice(state, 'arc', { type: due.type, a: due.a, b: due.b, ep: due.ep, expires: day + ARC.expiresAfter }, false);
}

export const openArcNotices = state => state.inbox.filter(e => isNotice(e) && !e.done && e.params.expires > state.clock.day);

// 応じる。3話目なら判定して、成功で特性を付ける（1人月1個・上限・練習の条件は既存と同じ）。画面は A4。
export function respondToArc(state, noticeId, choice) {
  const day = state.clock.day, notice = state.inbox.find(e => isNotice(e) && e.id === noticeId);
  if (!notice || notice.done || notice.params.expires <= day) throw new Error('応じられる話がありません');
  const run = state.club.arcs?.run.find(r => keyOf(r) === keyOf(notice.params) && r.ep === notice.params.ep);
  if (!run) throw new Error('続きものが見つかりません');
  if (!arcChoices(run.type, run.ep).includes(choice)) throw new Error('応じ方が不正です');
  const next = cloneState(state), arcs = next.club.arcs, cur = arcs.run.find(r => keyOf(r) === keyOf(run));
  const seed = next.meta.seed, junior = next.persons[run.a];
  const answered = arcAnswer({ seed, run: cur, choice, personality: personalityOf(junior).type, at: day });
  next.inbox.find(e => e.id === noticeId).done = true;
  if (answered.ep <= ARC.episodes) {
    Object.assign(cur, answered);
    return { state: next, result: { ep: answered.ep - 1, path: answered.path } };
  }
  const jt = junior.play.traits || [];
  const senior = run.type === 'mentor' ? seniorTraits(next.persons[run.b]).filter(t => traitPracticed(junior, t, day)) : [];
  const pool = run.type === 'wall' ? practicedCandidates(junior, day) : [];
  const r = arcResolve({ seed, run: answered, senior, junior: jt, pool });
  let trait = r.ok ? r.trait : null;
  if (trait && traitGainedInMonth(junior, day)) trait = null; // 1人月1個
  if (trait) grantArcTrait(junior, trait, day);
  finish(arcs, cur, day, r.ok);
  return { state: next, result: { ep: ARC.episodes, path: answered.path, ok: r.ok, trait } };
}

// 検査（sim/check.js から）。
const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const personRef = (s, type, id, b) => b && type === 'wall' ? id === COACH : typeof id === 'string' && !!s.persons[id]?.play;
export function validClubArcs(s) {
  const a = s.club?.arcs, day = s.clock.day;
  if (!object(a) || !Array.isArray(a.run) || !Array.isArray(a.done) || a.run.length > ARC.maxRun.hs || a.done.length > ARC.doneMax) return false;
  const people = a.run.flatMap(r => [r?.a, r?.b]).filter(id => id !== COACH);
  if (new Set(people).size !== people.length) return false;
  const runOk = a.run.every(r => object(r) && HS_TYPES.includes(r.type) && personRef(s, r.type, r.a) && personRef(s, r.type, r.b, true) &&
    r.a !== r.b && int(r.start, 0, day) && int(r.ep, 1, ARC.episodes) && int(r.next, r.start, day + 365) &&
    (r.ep === 1 ? r.path === null : ARC_PATHS.includes(r.path)) && int(r.fit, -ARC.episodes, ARC.episodes));
  const doneOk = a.done.every((d, i, list) => Array.isArray(d) && d.length === 5 && HS_TYPES.includes(d[0]) &&
    typeof d[1] === 'string' && typeof d[2] === 'string' && int(d[3], 0, day) && (!i || d[3] >= list[i - 1][3]) && (d[4] === 0 || d[4] === 1));
  return runOk && doneOk;
}
export function validArcNotice(item, s) {
  const p = item.params;
  return item.need === false && object(p) && HS_TYPES.includes(p.type) && personRef(s, p.type, p.a) && personRef(s, p.type, p.b, true) &&
    int(p.ep, 1, ARC.episodes) && int(item.day, 0, s.clock.day) && int(p.expires, item.day + 1, item.day + ARC.expiresAfter);
}

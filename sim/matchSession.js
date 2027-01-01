import { telop } from '../data/matchTelop.js';
import { enableCues, drainCues } from '../engine/cue.js';
import { enableStats, getStats, snapshotStats, restoreStats } from '../engine/stats.js';
import { enableExtreme, snapshotExtreme, restoreExtreme } from '../engine/extreme.js';
import { compactStats } from './matchStats.js';
import { createMatch, frame, frameLite, snapshot, restore, run, setTactics, setInstr, setZones, injurySubCheck, setInjurySub, digestMatch } from '../engine/match.js';
import { ENGINE_VERSION, EV, I, PHASE, F_B } from '../engine/consts.js';
import { normTactics } from '../data/tactics.js';
import { dayFromDate } from './clock.js';
import { validMatchInput, validRules, validZones, currentRoles, abilityAtRole } from './friendly.js';
import { resolveRoles, resolveShapeRoles } from '../data/roles.js';
import { WORLD_MATCH_RULES } from './worldMatch.js';
import { sentOffSlots } from './matchClock.js';
import {matchXg,INJURY_LABEL,disciplineEvent,disciplineText} from './matchEvents.js';
import {substitutionReadout} from './matchReadout.js';
import {applyLineupEvent} from './lineup.js';
import { WatchSkip } from './watchSkip.js';
import { isChance } from './matchReview.js';
import { planHighlights, HL_PERIOD_STOPS, HL_BEFORE, HL_AFTER } from './matchHighlights.js';

// 公開イベントの番号（engine/consts.jsの記録形式）。内部のF/Nは読まない。
export const EVENT = { GOAL: 1, SHOT: 2, HALF: 4, FULL: 5, SAVE: 6, ET: 7, PK: 8, PKK: 9, SUB: 10, CARD: 14, MISS: 15, ADDED: 16, INJURY:17, SWAP: 18 };
export const HZ = 20;
const BREAK_EVENTS = [EV.OUT, EV.GOAL, EV.FOUL, EV.OFFSIDE, EV.HALF, EV.ET];
const STOP_AT_BREAK = Object.fromEntries(BREAK_EVENTS.map(type => [type, true]));
const OWN_EXTREME_UNLOCK_DAY = dayFromDate(2027, 10, 1);
export const extremeUnlock = day => [day >= OWN_EXTREME_UNLOCK_DAY, true];
function createSessionMatch(input, unlockT) {
  return enableStats(enableCues(enableExtreme(createMatch(input), { unlockT })));
}
export function manOfTheMatch(input,events) {
  const lineups=input.teams.map(t=>t.players.slice()), contributions=new Map(), goals=[0,0];
  function add(team,slot,key) {
    const player=lineups[team]?.[slot];
    if(!player)return;
    const row=contributions.get(player.id)||{player,team,slot,goals:0,assists:0,saves:0,shots:0};
    row[key]++;
    contributions.set(player.id,row);
  }
  for(const e of events){
    const [,type,team,player,other,flag]=e;
    if(applyLineupEvent(lineups,e,input))continue;
    const slot=player-team*11;
    if(type===EVENT.GOAL){
      goals[team]++;
      if(!flag){add(team,slot,'goals');add(team,other-team*11,'assists');}
    }else if(type===EVENT.SAVE)add(team,slot,'saves');
    else if(type===EVENT.SHOT)add(team,slot,'shots');
  }
  // 被シュートが多いだけで有利にならないよう、セーブ数の加点は逓減させ、失点も評価する。
  const score=r=>r.goals*5+r.assists*3+Math.min(8,r.shots)*.3+(r.saves?
    Math.sqrt(r.saves)*1.35+Math.min(5,r.saves)*.2+(goals[1-r.team]===0?1:0)-goals[1-r.team]*.8:0);
  // B132: 勝敗がついた試合は、勝ったチームから選ぶ
  const rows=[...contributions.values()],winners=rows.filter(r=>goals[r.team]>goals[1-r.team]);
  return (winners.length?winners:rows).sort((a,b)=>score(b)-score(a)||b.goals-a.goals||b.assists-a.assists||b.saves-a.saves||
    a.player.id.localeCompare(b.player.id))[0]||null;
}
export function participants(input, events) {
  const teams = input.teams.map(t => t.players.slice());
  for (const e of events) applyLineupEvent(teams, e, input);
  return teams;
}
export function commentary(input, events = [], { shotXg = true, names = ['自校', '相手'], telops = false } = {}) {
  const teams = input.teams.map(t => t.players.slice());
  const label = p => p ? `${p.no} ${p.name}` : '選手';
  let half = 1;
  return events.map((e, i) => {
    const [t, type, k, slot, bench, ok] = e;
    const name = index => index >= 0 ? label(teams[Math.floor(index / 11)]?.[index % 11]) : '選手';
    let text = '';
    if (type === EVENT.GOAL) text = `${names[k]}のゴール！ ${name(e[3])}${e[5] ? '（オウンゴール）' : ''}`;
    if (type === EVENT.SHOT) {
      const details = [];
      if (e.length >= 8) {
        if (shotXg) details.push(`xG ${e[4].toFixed(2)}`);
        if (e[7] === 2) details.push('PK');
        if (e[7] === 1) details.push('直接FK');
      }
      text = `${name(e[3])}がシュート${details.length ? `（${details.join(' · ')}）` : ''}`;
    }
    if (type === EVENT.SAVE) text = 'GKがシュートを防いだ';
    if (type === EVENT.MISS) text = `${e[3] >= 0 ? name(e[3]) : names[k]}のシュートは枠の外`;
    if (type === EVENT.ADDED) text = `${['','前半','後半','延長前半','延長後半'][k]}の追加時間は${e[3]}分`;
    if (disciplineEvent(e)) text = disciplineText(e, events[i - 1], events[i + 1], half, name);
    if (type === EVENT.INJURY) text = `${name(e[3])}：${INJURY_LABEL[e[4]]}${e[5]===2?'。交代できず人数を減らして続行':e[5]?'で離脱。交代を待ちます':'。治療後に続行'}`;
    if (type === EVENT.HALF) { half++; text = '前半終了。ハーフタイム'; }
    if (type === EVENT.FULL) text = '試合終了';
    if (type === EVENT.ET) { half = 3; text = '同点。延長戦に入ります'; }
    if (type === EVENT.PK) text = '同点。PK戦に入ります';
    if (type === EVENT.PKK) text = `${names[k]}のPK：${e[4] === 1 ? '成功' : e[4] === 2 ? 'GKがセーブ' : '失敗'}`;
    if (type === EVENT.SUB) {
      const outgoing = teams[k][slot], incoming = input.teams[k].bench[bench];
      text = ok ? `${label(outgoing)} → ${label(incoming)} ${e[6]===1?'負傷による交代':'交代'}` : '交代できませんでした（人数・機会・出場済みを確認）';
      if (ok) teams[k][slot] = incoming;
    }
    if (type === EVENT.SWAP) { // 入れ替え（E2）: 持ち場 slot と bench（この記録では持ち場 b）の2人が入れ替わる
      const pa = teams[k][slot], pb = teams[k][bench];
      text = ok ? `入れ替え: ${label(pa)} ⇄ ${label(pb)}` : '入れ替えできませんでした（退場・負傷・倒れている選手は対象外）';
      if (ok) { teams[k][slot] = pb; teams[k][bench] = pa; }
    }
    // シュート・セーブの一言（自校の分だけ。telops を指定した画面の実況に添える）
    let line = '';
    if (telops && k === 0 && (type === EVENT.SHOT || type === EVENT.SAVE)) {
      const p = teams[Math.floor(e[3] / 11)]?.[e[3] % 11];
      const dist = type === EVENT.SHOT && e.length >= 8 ? Math.sqrt((52.5 - Math.abs(e[5])) * (52.5 - Math.abs(e[5])) + e[6] * e[6]) : undefined;
      line = telop(type === EVENT.SHOT ? 'シュート' : 'セーブ', `${input.seed}:${t}`, { name: p?.name ?? '' }, { dist });
    }
    return line ? { t, type, text, telop: line } : { t, type, text };
  }).filter(e => e.text);
}
// 90分＋30分延長の規定は観戦の実行時だけ受け付ける。セーブの入力検査は従来の規定を使う。
function playableRules(rules) {
  return validRules(rules) || !!rules && rules.injury === undefined &&
    ['half','et','pk','ko','subs','subTimes'].every(key => rules[key] === WORLD_MATCH_RULES[key]);
}

export class MatchSession {
  constructor(input, { day } = {}) {
    if (!validMatchInput(input, ENGINE_VERSION, playableRules)) throw new Error('試合入力が不正です');
    this.input = structuredClone(input);
    this.unlockT = extremeUnlock(day);
    this.match = createSessionMatch(this.input, this.unlockT); this.computeMs = 0;
    this.lineupQueue = {};
  }
  view() {
    const f = frame(this.match), events = this.match.log.map(e => e.slice()); // snapshot と同じ写し（B29 の決定的場面で止まっている間は snapshot できない）
    const finished = events.some(e => e[1] === EVENT.FULL);
    const shots = [0, 0];
    for (const e of events) if (e[1] === EVENT.SHOT) shots[e[2]]++;
    return { frame: f, events, cues: drainCues(this.match), shots, xg:matchXg(events,ENGINE_VERSION), finished,
      input: structuredClone(this.input), lineupQueue: structuredClone(this.lineupQueue),
      engine: ENGINE_VERSION, computeMs: this.computeMs,
      players: participants(this.input, events), ...(finished ? {
        stats: this.finalStats(), extreme: structuredClone(this.match.xt.events),
      } : {}) };
  }
  // trail>0: 途中のコマ（最大 trail 枚。軽い版）も返す。3D表示が早送りでもなめらかに動くため。エンジンの状態は変わらない
  advance(until, stops = {}, trail = 0) {
    const before = performance.now(), frames = [], n = until - this.match.t;
    const errors = [], posts = [], kicks = []; // posts = ポスト・バーに当たった tick。 kicks = [tick, 蹴った直後の球の速さ m/s]。音を出すためだけで、試合には触らない
    // 1 tick ずつ進めて、蹴られた tick を拾う（run を刻んでも結果は同じ）。
    const runKicks = (target, stop) => {
      const m = this.match;
      while (m.t < target && m.N[I.PHASE] !== PHASE.END) {
        if (this.pauseIf?.(m)) { this.paused = true; return null; } // 画面の都合で区切る（サクセスの守備の場面）。試合の中身は変えない
        const last = m.N[I.KICKT], at = m.t, hits = m.bh[0] + m.bh[1], event = run(m, Math.min(target, m.t + 1), stop);
        if (m.bh[0] + m.bh[1] > hits) posts.push(at);
        if (m.N[I.KICKT] !== last) {
          const vx = m.F[F_B + 3], vy = m.F[F_B + 4], speed = Math.sqrt(vx * vx + vy * vy);
          if (speed >= 6) { kicks.push([m.N[I.KICKT], speed]); if (kicks.length > 40) kicks.shift(); } // 止まった球（再開の準備）は除く
        }
        if (event) return event;
      }
      return null;
    };
    const advanceTo = target => {
      // 退場時だけ必ず止める。警告は通常の停止指定がなければ続ける。
      const stopAt = { ...stops, ...(stops.ownRed?{[EVENT.CARD]:true}:{}), ...(stops.ownInjury?{[EVENT.INJURY]:true}:{}) };
      for (;;) {
        const queued = this.lineupQueue.tactics || this.lineupQueue.zones;
        const before = this.match.log.length;
        const event = runKicks(target, queued ? { ...stopAt, ...STOP_AT_BREAK, [EV.PK]: true } : stopAt);
        const fresh = this.match.log.slice(before);
        if (queued) {
          if (fresh.some(e => e[1] === EV.PK || e[1] === EV.FULL)) this.lineupQueue = {};
          else if (fresh.some(e => BREAK_EVENTS.includes(e[1]))) {
            const error = this.applyLineupQueue(fresh);
            if (error) errors.push(error);
          }
        }
        if (!event) return null;
        if (!Array.isArray(event)) return event; // B29: 決定的場面で止まった（場面の情報。engine の choiceHold）
        const urgent=fresh.find(e=>e[2]===0&&(stops.ownRed&&e[1]===EVENT.CARD&&(e[4]===2||e[4]===3)||stops.ownInjury&&e[1]===EVENT.INJURY&&e[5]>0));
        if (urgent) return urgent;
        const requested = fresh.find(e => stops[e[1]]);
        if (requested) return requested;
      }
    };
    let stop = null; this.paused = false;
    if (trail > 0 && Number.isFinite(until) && n >= 2) {
      const k = Math.ceil(n / trail);
      for (let t = this.match.t + k; t < until; t += k) { stop = advanceTo(t); frames.push(frameLite(this.match)); if (stop || this.paused) break; }
    }
    if (!stop && !this.paused) stop = advanceTo(until);
    this.computeMs += performance.now() - before;
    const choice = stop && !Array.isArray(stop) ? stop : null;
    return { ...this.view(), kicks, posts, stopped: choice ? null : stop?.[1] || null, ...(choice ? { choice } : {}),
      ...(errors.length ? { interventionError: errors.join('／') } : {}), ...(trail > 0 ? { trail: frames } : {}) };
  }
  // 公開スナップショットを使う先読み。表示中の試合には未来のイベントを混ぜない。
  watch(speed, chanceSpeed, target = Infinity, stops = {}, trail = 0, advance = (until, stops, trail) => this.advance(until, stops, trail)) {
    if (![1,2].includes(chanceSpeed) || ![1,2,5,10,30,60,180,600].includes(speed)) throw new Error('観戦速度が不正です');
    const t=frame(this.match).t, step=Math.max(1,Math.round(speed*HZ/20)), lead=3*HZ;
    // B29: 選んだ直後は tick の途中で snapshot できない。その tick を終えてから、次の呼び出しで先読みする
    if(this.match.hold)return {...advance(t+1,stops,trail),chance:false,watchSpeed:speed};
    if(!this.preview){this.preview=createMatch(this.input);restore(this.preview,snapshot(this.match));this.chance=null;}
    const before=performance.now();
    while(!this.chance || this.chance+2*HZ<=t) {
      this.chance=null;
      const event=run(this.preview,t+step+lead,{[EVENT.SHOT]:true,[EVENT.PKK]:true});
      if(!event)break;
      this.chance=event[0];
    }
    this.computeMs+=performance.now()-before;
    const slow=this.chance!==null && t>=this.chance-lead && t<this.chance+2*HZ;
    let until=t+(slow?Math.min(speed,chanceSpeed):step);
    if(!slow && this.chance!==null && this.chance-lead>t)until=Math.min(until,this.chance-lead);
    const v=advance(Math.min(until,target>t?target:Infinity),stops,trail);
    return {...v,chance:slow,watchSpeed:slow?Math.min(speed,chanceSpeed):speed,...this.coming(slow?this.preview?.log:null,v.frame.t)};
  }
  // 画面の演出用: 3秒以内に打たれる決定機を知らせる { coming: [tick, チーム, 選手] }。表示だけで、events には混ぜない
  coming(log, t) {
    const e = log?.find(e => e[0] > t && e[0] <= t + 3 * HZ && isChance(e));
    return e ? { coming: [e[0], e[2], e[3]] } : {};
  }
  // 観戦で動きの少ない時間を飛ばすときの、次の進め方（sim/watchSkip.js）。{ to }（to まで飛ばす）か { end }（end まで見せる）
  skipPlan() {
    const before = performance.now();
    this.ws ??= new WatchSkip(this.input, this.match);
    const plan = this.ws.next(this.match.t);
    this.computeMs += performance.now() - before;
    return plan;
  }
  // ハイライト観戦: 見せ場（matchHighlights.js）の10秒前へ飛び、5秒後まで ×2 で見せて、次の見せ場へ飛ぶ。見せ場が無ければ最後まで進む。
  // 先読みは別の試合（this.hs）で行い、表示中の試合には未来の記録を混ぜない。表示中の試合は advance で進めるだけなので、結果・記録は通常の観戦と同じ。
  // 1回の呼び出しで先読み・飛ぶ計算は SCAN/JUMP tick まで。戻り値の hl = { s: 'seek'（探し中）| 'jump'（飛び中）| 'end'（最後まで）| 'play'（再生）, p: 進み具合 0〜1 }
  highlight(target = Infinity, stops = {}, trail = 0) {
    const SCAN = 6000, JUMP = 6000, PLAY = 2, t = frame(this.match).t, before = performance.now();
    const total = this.input.rules.half * 2 * 60 * HZ;
    if (!this.hs) { const m = createMatch(this.input); restore(m, snapshot(this.match)); this.hs = { m, done: false }; }
    const hs = this.hs; let budget = SCAN;
    const plan = () => { const p = planHighlights(hs.m.log, this.input.rules, hs.m.t, hs.done); p.q = p.ticks.filter(x => x + HL_AFTER > t); return p; }; // q = まだ終わっていない区間の見せ場
    const scan = enough => { // 先読みを enough(plan) になるまで進める。予算が尽きたら null
      let p = plan();
      while (!hs.done && !enough(p)) {
        if (budget <= 0) return null;
        const t0 = hs.m.t, e = run(hs.m, Math.min(Math.max(p.limit, t0 + 1), t0 + budget), HL_PERIOD_STOPS);
        budget -= hs.m.t - t0;
        if (e && e[1] === EVENT.FULL || !e && hs.m.t === t0) hs.done = true;
        p = plan();
      }
      return p;
    };
    const seeking = () => { this.computeMs += performance.now() - before; return { ...this.view(), hl: { s: 'seek', p: Math.min(1, hs.m.t / total) } }; };
    let p = scan(p => p.q.length);
    if (!p) return seeking();
    let w = { from: t, end: Infinity };
    if (p.q.length) {
      const first = p.q[0];
      let i = 0, end = first + HL_AFTER;
      for (;;) {
        if (!(p = scan(p => p.known > end + HL_BEFORE))) return seeking();
        const next = p.q[i + 1];
        if (next !== undefined && next - HL_BEFORE <= end) { end = next + HL_AFTER; i++; } else break;
      }
      w = { from: Math.max(0, first - HL_BEFORE), end };
    }
    const jump = t < w.from, until = jump ? Math.min(w.from, t + JUMP) : w.end === Infinity ? Infinity : Math.min(t + PLAY, w.end);
    const v = this.advance(Math.min(until, target > t ? target : Infinity), stops, jump ? 0 : trail);
    return { ...v, ...this.coming(jump ? null : hs.m.log, v.frame.t), hl: { s: w.end === Infinity ? 'end' : jump ? 'jump' : 'play', p: Math.min(1, v.frame.t / total) } };
  }
  tactics(tactics) {
    this.preview=null;this.chance=null;this.hs=null;this.hl=null;this.ws=null;
    const normalized = normTactics(tactics), t = frame(this.match).t;
    setTactics(this.match, 0, normalized);
    this.input.changes.push({ t, k: 0, type: 'tac', tactics: normalized });
    return this.view();
  }
  lineup(action, data) {
    const f = frame(this.match);
    if (f.half === 5 || this.match.log.at(-1)?.[1] === EV.FULL) throw new Error('現在は変更できません');
    if (action === 'sub') return this.substituteNow(data.slot, data.bench);
    if (action === 'swap') return this.swap(data.a, data.b);
    if (action === 'cancel') return this.cancel(data.ref);
    if (action === 'tactics') this.lineupQueue.tactics = normTactics(data.tactics);
    else if (action === 'zones') {
      this.checkLineupZones(data, f.t);
      this.lineupQueue.zones = structuredClone(data);
    } else if (action === 'cancelTactics') {
      if (data.kind !== 'tactics' && data.kind !== 'zones') throw new Error('不明な戦術の予約です');
      delete this.lineupQueue[data.kind];
    } else throw new Error('不明な試合操作です');
    return this.view();
  }
  checkLineupZones({ zones, gone, roles }, tick) {
    const reds = sentOffSlots(this.match.log, tick);
    if (gone !== 0 && !(reds.length === 1 && reds[0] === gone && gone > 0) || gone === 0 && reds.length) {
      throw new Error('退場で人数が変わりました。配置を選び直してください');
    }
    if (!zones || !validZones(zones)) throw new Error('配置が不正です');
    if (roles) {
      const { formation, shape } = this.input.teams[0];
      if (shape !== undefined) resolveShapeRoles(shape, roles); else resolveRoles(formation, roles);
    }
  }
  applyLineupQueue(events) {
    const { tactics, zones } = this.lineupQueue, f = frame(this.match);
    this.lineupQueue = {};
    const next = structuredClone(this.input);
    // 通常の中断では中断直後の tick。ハーフタイムの交代と同時刻になる場合は、
    // 選手・能力を復元するときも交代後の配置になるよう、次の tick として記録する。
    const t = f.t + Number(events.some(e => e[0] === f.t && (e[1] === EV.SUB || e[1] === EV.SWAP)));
    if (tactics) next.changes.push({ t: f.t, k: 0, type: 'tac', tactics });
    let error;
    if (zones) {
      try {
        this.checkLineupZones(zones, f.t);
        next.changes.push(this.zoneChange(zones.zones, zones.gone, zones.roles, f, t));
      } catch (e) { error = e.message; }
    }
    // 同じ入力での通し再生と同様、engine の stepMatch 内で変更を効かせる。
    if (next.changes.length > this.input.changes.length) this.rebuild(next);
    return error;
  }
  instr(slot, instr) { // 自校の選手の個人指示を、いまから替える（instr は players[s].instr と同じ形。null = 指示なし）
    const t = frame(this.match).t;
    setInstr(this.match, 0, slot, instr); // 不正な値は例外（入力は変わらない）。エンジンの入力へ記録する
    this.input.changes.push({ t, k: 0, type: 'instr', slot, instr: instr === undefined || instr === null ? null : structuredClone(instr) });
    this.preview = null; this.chance = null;this.hs=null;this.hl=null;this.ws=null;
    return this.view();
  }
  // roles = 変更後の全体 { スロット(1〜10): 役割 }（省略 = 役割は変えない。E2）。役割を変えた枠の出場者の能力 abs は、ここで入力の bySlot・適性から作る
  zones(zones, gone, roles) {
    const v = this.view(), dismissed = sentOffSlots(v.events, v.frame.t);
    if (v.finished || v.frame.half === 5) throw new Error('現在は配置を変更できません');
    if (dismissed.length !== 1 || dismissed[0] !== gone || gone < 1 || gone > 10) throw new Error('フィールドプレーヤーが1人退場したときに変更できます');
    if (!zones || !validZones(zones)) throw new Error('配置が不正です');
    const change = this.zoneChange(zones, gone, roles, v.frame);
    setZones(this.match, 0, zones, gone, change.roles ? change : null);
    this.input.changes.push(change);
    this.preview = null; this.chance = null;this.hs=null;this.hl=null;this.ws=null;
    return this.view();
  }
  zoneChange(zones, gone, roles, f, t = f.t) {
    const change = { t, k: 0, type: 'zones', zones: structuredClone(zones), gone };
    if (roles) {
      const { formation, shape } = this.input.teams[0], now = currentRoles(this.input, 0, f.t, this.match.log);
      const cur = substitutionReadout(this.input, f, this.match.log).current;
      if (shape !== undefined) resolveShapeRoles(shape, roles); else resolveRoles(formation, roles);
      const full = { ...now, ...roles }, abs = {};
      for (let s = 1; s <= 10; s++) if (s !== gone && full[s] !== now[s]) abs[s] = abilityAtRole(cur[s].player, formation, s, full[s], shape);
      if (Object.keys(abs).length) { change.roles = full; change.abs = abs; }
    }
    return change;
  }
  injuryOptions(slot) {
    return this.input.teams[0].bench.map((p,bench)=>({bench,reason:injurySubCheck(this.match,0,slot,bench)}));
  }
  injurySub(slot,bench) {
    setInjurySub(this.match,0,slot,bench);
    this.input.changes.push({t:frame(this.match).t,k:0,type:'injsub',slot,bench});
    this.preview=null;this.chance=null;this.hs=null;this.hl=null;this.ws=null;
    return this.view();
  }
  substitute(slot, bench) {
    if (!Number.isInteger(slot) || slot < 0 || slot > 10 || !Number.isInteger(bench) || bench < 0 || bench >= this.input.teams[0].bench.length) throw new Error('交代の指定が不正です');
    const s = snapshot(this.match), readout=substitutionReadout(this.input,frame(this.match),s.log),used=readout.changes;
    if(readout.current[slot].card===2||readout.current[slot].out)throw new Error('退場・負傷離脱した選手は交代予約できません');
    if(readout.bench[bench].used) throw new Error('その控えは交代済み、または交代予約中です');
    const half = frame(this.match).half;
    const limit = this.input.rules.subs + (half >= 3 && half !== 5 ? 1 : 0);
    if (half === 5) throw new Error('PK戦中は交代できません');
    if (used.filter(c=>c.status!=='failed').length >= limit) throw new Error(`交代予約を含め${limit}人までです`);
    if(readout.current[slot].pending) throw new Error('この位置は交代予約中です');
    if(readout.current[slot].swapPending) throw new Error('この位置は入れ替え予約中です（取り消してから交代してください）');
    const next = structuredClone(this.input), p = next.teams[0].bench[bench];
    if (p.bySlot) {
      const { formation, shape } = next.teams[0], role = currentRoles(next, 0, s.t, s.log)[slot];
      p.ab = abilityAtRole(p, formation, slot, role, shape);
    }
    // HT終了のtickと同じ時刻に予約すると、通し再生では過去のHTに遡って実行される。
    // 必ず次tick以降の中断を対象にして、観戦中と最初からの再生を揃える。
    next.changes.push({ t: s.t + 1, k: 0, type: 'sub', slot, bench });
    this.rebuild(next);
    return this.view();
  }
  // 監督の手での交代（B181）: 中断の最中（ハーフタイムの笛の直後を含む）に予約したら、次の中断を待たずに、いまの中断で入れる。
  // エンジンは中断に入る瞬間にだけ交代を実行するので、この中断の tick の予約として最初から計算し直す（記録の再生と同じ展開になる）。
  // それまでの記録が交代の1行のほかも変わるとき・規定で入れられないときは、予約したまま次の中断で入れる。
  substituteNow(slot, bench) {
    const old = this.match, t = old.t;
    const stop = old.N[I.PHASE] === PHASE.PAUSE ? old.N[I.PAUSET]
      : old.log.some(e => e[0] === t && (e[1] === EV.HALF || e[1] === EV.ET)) ? t : null;
    const oldInput = this.input, view = this.substitute(slot, bench); // 予約できるかの確認と、予約どおりの入力（t+1）
    if (stop === null) return view;
    const next = structuredClone(this.input);
    next.changes[next.changes.length - 1].t = stop;
    const replay = createSessionMatch(next, this.unlockT);
    run(replay, t);
    const before = old.log.map(e => e.join()), added = replay.log.map(e => e.join());
    for (const row of before) { const i = added.indexOf(row); if (i < 0) return view; added.splice(i, 1); }
    if (replay.t !== t || added.length !== 1 || added[0] !== [stop, EV.SUB, 0, slot, bench, 1].join() || next.changes.length !== oldInput.changes.length + 1) return view;
    replay.cues = old.cues; replay.cueG.set(old.cueG); replay.cueP.set(old.cueP);
    this.match = replay; this.input = next;
    this.preview = null; this.chance = null; this.hs = null; this.hl = null;
    // 画面は記録の件数で新しい出来事を見分ける。交代の行のあとに別の出来事があるときは、この返事だけ交代の行を末尾に置く。
    const now = this.view();
    now.events.push(...now.events.splice(now.events.findIndex(e => e.join() === [stop, EV.SUB, 0, slot, bench, 1].join()), 1));
    return now;
  }
  // 入れ替え（E2）: 持ち場 a・b に立つ2人を、次の中断で入れ替える。交代の枠は使わない。役割・領域は持ち場のまま。新しい持ち場での能力 ab は入力の bySlot・適性から作る
  swap(a, b) {
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || a > 10 || b < 1 || b > 10 || a === b) throw new Error('入れ替えの指定が不正です（GK以外の2人を選んでください）');
    const v = this.view(), f = v.frame;
    if (v.finished || f.half === 5) throw new Error('現在は入れ替えできません');
    const readout = substitutionReadout(this.input, f, v.events), A = readout.current[a], B = readout.current[b];
    for (const r of [A, B]) {
      if (r.card === 2 || r.out) throw new Error('退場・負傷離脱した選手は入れ替えできません');
      if (r.pending) throw new Error('交代予約中の持ち場は入れ替えできません');
      if (r.swapPending) throw new Error('入れ替え予約中の持ち場です（取り消してからやり直してください）');
    }
    const form = this.input.teams[0].formation, sh = this.input.teams[0].shape, roles = currentRoles(this.input, 0, f.t, v.events);
    const next = structuredClone(this.input);
    next.changes.push({ t: f.t + 1, k: 0, type: 'swap', a, b, ab: [abilityAtRole(B.player, form, a, roles[a], sh), abilityAtRole(A.player, form, b, roles[b], sh)] });
    this.rebuild(next);
    return this.view();
  }
  // 予約の取り消し: まだ実行されていない（記録に結果が無い）交代・入れ替えの予約を外す。ref = { type:'sub', slot, bench } か { type:'swap', a, b }
  cancel(ref) {
    const v = this.view(), readout = substitutionReadout(this.input, v.frame, v.events);
    const same = c => c.k === 0 && c.type === ref.type && (ref.type === 'swap' ? c.a === ref.a && c.b === ref.b : c.slot === ref.slot && c.bench === ref.bench);
    const pending = (ref.type === 'swap' ? readout.swaps : readout.changes).filter(c => same(c) && c.status === 'pending' && !c.injury);
    if (!pending.length) throw new Error('取り消せる予約がありません（実行済みか、すでにありません）');
    const target = pending[pending.length - 1], next = structuredClone(this.input);
    const idx = next.changes.findLastIndex(c => same(c) && c.t === target.t);
    if (idx < 0) throw new Error('取り消せる予約がありません');
    next.changes.splice(idx, 1);
    this.rebuild(next);
    return this.view();
  }
  // 入力を差し替えて試合を作り直し、いまの状態へ戻す（予約は未実行の changes なので、復元しても同じ。substitute と同じ手順）
  rebuild(next) {
    const old = this.match, s = snapshot(old), stats = snapshotStats(old), extreme = snapshotExtreme(old);
    this.match = createSessionMatch(next, this.unlockT); restore(this.match, s);
    this.match.cues = old.cues; this.match.cueG.set(old.cueG); this.match.cueP.set(old.cueP);
    // 体の向きの cos/sin と PK の順は、次の tick が「前の tick の値」を読む。restore は状態から作り直すので、
    // 入れ替え直後の tick では通し再生と食い違う。作り直す前の値を引き継いで、記録の再生と同じ展開にする。
    this.match.fcx.set(old.fcx); this.match.fcy.set(old.fcy); this.match.pkOrder = old.pkOrder;
    restoreStats(this.match, stats); restoreExtreme(this.match, extreme); this.input = next;
    this.preview = null; this.chance = null;this.hs=null;this.hl=null;this.ws=null;
  }
  // 試合後データ（圧縮した要約）。終わった試合では動かないので、1回だけ作って使い回す。
  liveStats() { return compactStats(getStats(this.match)); } // 試合中の途中経過（画面のスタッツパネル用。状態は変えない）
  finalStats() { return this.statsDone ??= compactStats(getStats(this.match)); }
  result() {
    const v = this.view();
    if (!v.finished) throw new Error('まだ試合は終わっていません');
    return { ...v, score: v.frame.score, check: digestMatch(this.match) };
  }
}

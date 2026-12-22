// 試合中の交代判断用の表示。入力・公開frame・イベントだけを読み、試合やセーブを変えない。
import { EV } from '../engine/consts.js';
import { K_FT_S, K_FT_C } from '../engine/geom.js';
import { applyLineupEvent } from './lineup.js';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

export function staminaReadout(value) {
  if (!Number.isFinite(value)) return null;
  const remaining = clamp(value, 0, 1), spent = 1 - remaining, percent = Math.round(remaining * 100);
  return { remaining, percent, spent: 100 - percent,
    speed: Math.round((1 - K_FT_S * spent * Math.sqrt(spent)) * 100),
    acceleration: Math.round((1 - K_FT_C * spent) * 100),
    tone: remaining < .4 ? 'low' : remaining < .7 ? 'medium' : 'high' };
}

export function substitutionReadout(input, frame, events = [], team = 0) {
  const lineups = input.teams.map(t => t.players.slice()), rows = new Map();
  for (const [team, t] of input.teams.entries()) for (const p of [...t.players, ...t.bench])
    rows.set(p.id, { id: p.id, team, entered: null, exited: null, goals: 0, assists: 0, shots: 0, saves: 0, card: 0,injury:0,out:false,noSub:false });
  for (const t of input.teams) for (const p of t.players) rows.get(p.id).entered = 0;
  const at = (team, index) => rows.get(lineups[team]?.[index - team * 11]?.id);
  const now = frame?.t ?? 0, outgoingBy = new Map(); // 交代で下がった選手（予約・履歴の表示用。キーは 持ち場:控え）
  for (const e of events) {
    if (e[0] > now) continue;
    if (e[1] === EV.SUB && e[5] === 1) {
      if (e[2] === team) outgoingBy.set(`${e[3]}:${e[4]}`, lineups[team][e[3]]);
      const outgoing = rows.get(lineups[e[2]][e[3]].id), incoming = input.teams[e[2]].bench[e[4]];
      outgoing.exited ??= e[0]; rows.get(incoming.id).entered = e[0]; lineups[e[2]][e[3]] = incoming;
    } else if (e[1] === EV.SWAP && e[5] === 1) {
      applyLineupEvent(lineups, e, input); // 入れ替え（E2）: 交代枠は使わない・出場時間は選手について行く
    } else if (e[1] === EV.CARD) {
      const p = at(e[2], e[3]);
      if (p) { p.card = e[4] === 1 ? 1 : 2; if (p.card === 2) p.exited = e[0]; }
    } else if(e[1]===EV.INJURY){
      const p=at(e[2],e[3]);if(p){p.injury=e[4];p.out=e[5]>0;p.noSub=e[5]===2;if(p.out)p.exited??=e[0];}
    } else if (e[1] === EV.GOAL && !e[5]) {
      const scorer = at(e[2], e[3]), assist = at(e[2], e[4]);
      if (scorer) scorer.goals++; if (assist) assist.assists++;
    } else if (e[1] === EV.SHOT || e[1] === EV.SAVE) {
      const p = at(e[2], e[3]); if (p) p[e[1] === EV.SHOT ? 'shots' : 'saves']++;
    }
  }
  const changes = input.changes.filter(c => c.type === 'sub' && c.k === team).map(c => {
    const result = events.find(e => e[0] >= c.t && e[0] <= now && e[1] === EV.SUB && e[2] === team && e[3] === c.slot && e[4] === c.bench);
    return { ...c, status: !result ? 'pending' : result[5] === 1 ? 'done' : 'failed', outgoing: result?.[5] === 1 ? outgoingBy.get(`${c.slot}:${c.bench}`) : undefined };
  });
  const swaps = input.changes.filter(c => c.type === 'swap' && c.k === team).map(c => {
    const result = events.find(e => e[0] >= c.t && e[0] <= now && e[1] === EV.SWAP && e[2] === team && e[3] === c.a && e[4] === c.b);
    return { ...c, status: !result ? 'pending' : result[5] === 1 ? 'done' : 'failed' };
  });
  for(const e of events)if(e[0]<=now&&e[1]===EV.SUB&&e[2]===team&&e[5]===1&&e[6]===1)
    changes.push({t:e[0],k:team,type:'sub',slot:e[3],bench:e[4],status:'done',injury:true,outgoing:outgoingBy.get(`${e[3]}:${e[4]}`)});
  for (const row of rows.values()) row.minutes = row.entered === null ? 0 : Math.max(0, Math.floor(((row.exited ?? now) - row.entered) / 1200));
  return {
    current: lineups[team].map((p, slot) => ({ ...rows.get(p.id), player: p, slot, fitness: staminaReadout(frame?.sta?.[team*11+slot]),
      down:!!frame?.dn?.[team*11+slot],pending: changes.some(c => c.slot === slot && c.status === 'pending'),
      swapPending: swaps.some(c => (c.a === slot || c.b === slot) && c.status === 'pending') })),
    bench: input.teams[team].bench.map((p, index) => {
      const activeSlot = lineups[team].findIndex(player => player.id === p.id);
      return { ...rows.get(p.id), player: p, index,
        fitness: activeSlot >= 0 ? staminaReadout(frame?.sta?.[team*11+activeSlot]) : rows.get(p.id).entered === null ? staminaReadout(1) : null,
        used: changes.some(c => c.bench === index) };
    }), changes, swaps,
  };
}

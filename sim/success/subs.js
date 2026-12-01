// CPU 監督の交代（設計書 6.4）: 60分以降、体力と点差で3〜5人。ベンチの主人公は75〜85分に必ず入れる。
import { slotPositions } from '../friendly.js';
import { SUB_MIN, SUB_MAX, TIRED_STA } from './consts.js';
import { HERO_ID } from './player.js';
import { createScorer } from './lineup.js';

const SUB = 10, CARD = 14, INJURY = 17;
const ATTACK = ['LW', 'RW', 'AM', 'FW'], DEFENSE = ['CB', 'LB', 'RB', 'DM'];
// チーム k の、ある時点のピッチと控えの使用状況
function pitch(input, events, k) {
  const team = input.teams[k], on = team.players.map((p) => p.id), came = new Set(), off = new Set();
  for (const e of events) {
    if (e[2] !== k) continue;
    if (e[1] === SUB && e[5] === 1) { on[e[3]] = team.bench[e[4]].id; came.add(e[3]); }
    if (e[1] === CARD && (e[4] === 2 || e[4] === 3)) off.add(e[3] - k * 11);
    if (e[1] === INJURY && e[5] === 2) off.add(e[3] - k * 11); // 交代できない怪我
  }
  const mine = input.changes.filter((c) => c.type === 'sub' && c.k === k);
  const done = events.filter((e) => e[1] === SUB && e[2] === k);
  const pending = mine.filter((c) => !done.some((e) => e[3] === c.slot && e[4] === c.bench));
  const used = done.filter((e) => e[5] === 1).length;
  return { on, came, off, pending, used, taken: new Set([...done.filter((e) => e[5] === 1).map((e) => e[4]), ...pending.map((c) => c.bench)]) };
}
// 戻り値: [{ slot, bench, player, pos }]。window: 0〜2（機会）、3（主人公のやり直し）
export function planSubs({ input, events, frame, k, roster, window }) {
  const state = pitch(input, events, k), positions = slotPositions(input.teams[k].formation), team = input.teams[k];
  const byId = new Map(roster.map((p) => [p.id, p])), score = createScorer(roster);
  const diff = frame.score[k] - frame.score[1 - k], sta = (slot) => frame.sta[k * 11 + slot];
  const field = positions.map((_, i) => i).slice(1).filter((i) => !state.off.has(i));
  // 怪我で離脱が決まって倒れている枠は、エンジンの交代に任せる
  const injuredNow = (i) => [2, 3].includes(frame.hurt?.[k * 11 + i]);
  const tired = field.reduce((n, i) => n + sta(i), 0) / field.length < TIRED_STA;
  const target = Math.min(SUB_MAX, SUB_MIN + (diff < 0 ? 1 : 0) + (tired ? 1 : 0));
  const planned = state.used + state.pending.length;
  const heroBench = team.bench.findIndex((p) => p.id === HERO_ID);
  const heroWaits = heroBench >= 0 && !state.taken.has(heroBench);
  // 1回目は最大2人。最後の機会に1人ぶん残す。
  let count = window === 0 ? 2 : window === 1 ? target - 1 - planned : window === 2 ? Math.max(1, target - planned) : 0;
  if (heroWaits && window >= 2) count = Math.max(count, 1);
  count = Math.min(count, SUB_MAX - planned);
  const slots = field.filter((i) => !state.came.has(i) && !injuredNow(i) && !state.pending.some((c) => c.slot === i));
  const bench = team.bench.map((_, b) => b).filter((b) => !state.taken.has(b) && byId.get(team.bench[b].id).play.mainPosition !== 'GK');
  const out = [];
  const take = (slot, b) => {
    out.push({ slot, bench: b, player: byId.get(team.bench[b].id), pos: positions[slot] });
    slots.splice(slots.indexOf(slot), 1);
    bench.splice(bench.indexOf(b), 1);
  };
  // 主人公: 出番がまだなら、3回目の機会で合う枠（適性と消耗）に入れる
  if (count > 0 && heroWaits && window >= 2 && slots.length) {
    const hero = byId.get(HERO_ID), fit = (i) => (hero.play.pos[positions[i]] || 0) / 20 + (1 - sta(i));
    take(slots.reduce((a, b) => (fit(b) > fit(a) ? b : a)), heroBench);
  }
  // 残り: 疲れている順。負けていれば攻撃の枠、勝っていれば守備の枠を少し優先する
  const need = (i) => 1 - sta(i) + (diff < 0 && ATTACK.includes(positions[i]) || diff > 0 && DEFENSE.includes(positions[i]) ? 0.05 : 0);
  while (out.length < count && slots.length && bench.length) {
    const slot = slots.reduce((a, b) => (need(b) > need(a) ? b : a)), pos = positions[slot];
    take(slot, bench.reduce((a, b) => (score(byId.get(team.bench[b].id), pos) > score(byId.get(team.bench[a].id), pos) ? b : a)));
  }
  return out;
}

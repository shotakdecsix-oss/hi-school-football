// 自ゴール前（ゴールから35m以内）で持っていた直後の失点を数える。 node tools/ownloss.js [試合数] [能力] [種の始め]
import { createMatch, stepMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { I, HL, EV, PHASE, F_B, dirOf } from '../engine/consts.js';
import { RULES } from '../data/rules.js';
const [n = 30, ab = 10, seed0 = 1] = process.argv.slice(2).map(Number);
const r = { matches: 0, goals: 0, own35: 0, tackled: 0, ricochet: 0, direct: 0, highWin: 0, defTouch: 0, boxShot: 0, paShot: 0, shots: 0, other: 0, pressers: [0, 0, 0, 0] };
for (let s = seed0; s < seed0 + n; s++) {
  const m = createMatch(sampleInput(s, { home: '4-4-2', away: '4-4-2', abilHome: ab, abilAway: ab, rules: { ...RULES.sensyuken, ko: false } }));
  let pa = [null, null], box = [null, null], pl = -1, touch = [null, null], last = [null, null], prevOwn = -1, li = 0, done = false;
  for (let g = 0; g < 200000 && !done; g++) {
    stepMatch(m);
    const F = m.F, N = m.N, own = N[I.OWN], x = F[F_B], y = F[F_B + 1];
    const lt = N[I.LAST];
    if (lt >= 0 && lt !== pl && lt % 11) touch[lt < 11 ? 0 : 1] = { t: m.t, x, y };
    for (const q of [own, lt !== pl ? lt : -1]) if (q >= 0 && q % 11) { const k = q < 11 ? 0 : 1, gx = -HL * dirOf(N, k); if (Math.abs(x - gx) <= 7 && Math.abs(y) <= 10) box[k] = m.t; if (Math.abs(x - gx) <= 16.5 && Math.abs(y) <= 20.16) pa[k] = m.t; }
    pl = lt;
    if (own >= 0) {
      const k = own < 11 ? 0 : 1;
      // 相手が持ったら、こちらの直前の保持に「次に触れた形」を記録
      const w = last[1 - k]; if (w && !w.next && w.x * dirOf(N, k) >= HL - 35) r.highWin++;
      const o = last[1 - k]; if (o && !o.next) o.next = { t: m.t, how: prevOwn >= 0 && (prevOwn < 11 ? 0 : 1) === 1 - k ? 'tackled' : 'ricochet' };
      last[k] = { t: m.t, x, y, next: null };
    }
    prevOwn = own;
    for (; li < m.log.length; li++) {
      const e = m.log[li];
      if (e[1] === EV.RESTART) last = [null, null];
      if (e[1] === EV.SHOT) { r.shots++; const d = 1 - (lt < 11 ? 0 : 1); if (box[d] !== null && m.t - box[d] <= 60) { r.boxShot++; box[d] = null; } if (pa[d] !== null && m.t - pa[d] <= 60) { r.paShot++; pa[d] = null; } }
      if (e[1] !== EV.GOAL) continue;
      r.goals++;
      const c = 1 - e[2], L = last[c], sign = x >= 0 ? 1 : -1, T = touch[c];
      if (T && m.t - T.t <= 40 && (HL - T.x * sign) * (HL - T.x * sign) + T.y * T.y <= 100) r.defTouch++;
      touch = [null, null];
      if (L && m.t - L.t <= 160 && (HL - L.x * sign) * (HL - L.x * sign) + L.y * L.y <= 64) {
        r.own35++;
        const nx = L.next;
        if (e[5] === 1 || !nx) r.direct++; else if (nx.how === 'tackled') r.tackled++; else r.ricochet++;
      }
      last = [null, null];
    }
    done = PHASE.END !== undefined ? N[I.PHASE] === PHASE.END : N[I.PHASE] === PHASE.FULL;
  }
  r.matches++; if (!done) r.unfinished = (r.unfinished || 0) + 1;
}
delete r.pressers; delete r.other;
console.log(JSON.stringify({ ab, ...r }));

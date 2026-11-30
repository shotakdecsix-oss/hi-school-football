// 試作: 結果からエクストリームを認定する（試合の状態は読むだけで、何も書き換えない）。ブラウザと Node で共用。
import { createMatch } from '../engine/match.js';
import { sampleInput } from '../engine/sample.js';
import { RULES } from '../data/rules.js';
import { I, ST, ST_N, SP, PHASE, EV, TICK_HZ, dirOf, F_B } from '../engine/consts.js';

export const WINDOW = 12 * TICK_HZ; // 崩しとして数える最長（シュートから遡る）
// 成長段階（赤チームの戦術理解 fam・全ペアの連携 link）。相手は戦術理解100%・連携なし（いまの相手校と同じ）
export const STAGES = [
  { id: 'new', name: '新チーム（理解50%・連携0%）', fam: 0.5, link: 0 },
  { id: 'half', name: '半年（理解75%・連携35%）', fam: 0.75, link: 0.35 },
  { id: 'year', name: '1年（理解90%・連携65%）', fam: 0.9, link: 0.65 },
  { id: 'max', name: '熟成（理解98%・連携90%）', fam: 0.98, link: 0.9 },
];
export function stageInput(seed, st) {
  const inp = sampleInput(seed, { home: '4-4-2', away: '4-4-2', abilHome: 10, abilAway: 10, rules: { ...RULES.league } });
  const t = inp.teams[0], all = [...t.players, ...t.bench];
  for (const p of all) p.fam = st.fam;
  if (st.link) { t.link = []; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) t.link.push([all[a].id, all[b].id, st.link]); }
  return inp;
}
export const createStageMatch = (seed, st) => createMatch(stageInput(seed, st));

// 認定基準の案。s = 1本のシュートで終わった崩し
export const CRITERIA = {
  A: { name: 'A 連係で運ぶ', text: 'パス3本以上・4人以上・前へ25m以上・xG0.08以上', ok: (s) => s.passes >= 3 && s.players.length >= 4 && s.adv >= 25 && s.xg >= 0.08 },
  B: { name: 'B ワンタッチ崩し', text: 'ワンタッチ2本以上・パス3本以上・3人以上・xG0.08以上', ok: (s) => s.ot >= 2 && s.passes >= 3 && s.players.length >= 3 && s.xg >= 0.08 },
  C: { name: 'C 総合（推奨）', text: 'パス3本以上・ワンタッチ1本以上・守備を4人以上外す・xG0.08以上', ok: (s) => s.passes >= 3 && s.ot >= 1 && s.beaten >= 4 && s.xg >= 0.08 },
};

// 1tickごとに step(m) を呼ぶ。チーム k のシュートが出たら、その崩しの内容を返す（出なければ null）
export function createSpotter(k) {
  let hist = [], logN = 0, owner = -1;
  return {
    step(m) {
      const N = m.N, dir = dirOf(N, k);
      let shot = null;
      for (; logN < m.log.length; logN++) { const e = m.log[logN]; if (e[1] === EV.SHOT && e[2] === k && e[7] === 0) shot = e; }
      const dead = N[I.PHASE] !== PHASE.LIVE || N[I.SETP] !== SP.NONE || N[I.POSS] !== k;
      if (dead && !shot) { hist = []; return null; }
      const bx = m.F[F_B] * dir;
      let ahead = 0; for (let j = (1 - k) * 11 + 1; j < (1 - k) * 11 + 11; j++) if (m.px[j] * dir > bx) ahead++; // ボールより自陣ゴール側にいる守備（GK除く）
      const last = N[I.LAST], touch = last >= 0 && m.team[last] === k ? last : -1;
      const own = N[I.OWN]; if (own >= 0 && m.team[own] === k) owner = own;
      hist.push({ t: m.t, bx, ahead, pass: N[I.ST + k * ST_N + ST.PASSOK], ot: N[I.ST + k * ST_N + ST.OT], touch });
      while (hist.length && hist[0].t < m.t - WINDOW) hist.shift();
      if (!shot) return null;
      // 崩しの始まり = 窓の中で、最初にパスがつながる2秒前（出し手が持っていたところ）
      const first = hist.findIndex((h) => h.pass > hist[0].pass);
      let a = 0; if (first > 0) { const t0 = hist[first].t - 2 * TICK_HZ; while (hist[a].t < t0) a++; }
      const h0 = hist[a], h1 = hist[hist.length - 1];
      const players = [...new Set(hist.slice(a).map((h) => h.touch).filter((i) => i >= 0))];
      const s = { start: h0.t, shot: shot[0], passes: h1.pass - h0.pass, ot: h1.ot - h0.ot, players, adv: Math.round(h1.bx - h0.bx), beaten: h0.ahead - h1.ahead, xg: shot[4] };
      hist = [];
      return s;
    },
  };
}

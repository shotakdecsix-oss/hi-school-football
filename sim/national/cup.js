// 代表の大会の組み合わせと日本の簡易の結果（B65 N-5 で sim/success/ntCup.js から移した。式は変えていない）。
// 出場国・組分け・決勝トーナメント・日本の結果の再現。入力は引数だけ（hero・クラブ・セーブを知らない）。B23 と共有する。
import { NATIONS } from '../../data/nations.js';
import { NT_CUPS, NT_CUP_CYCLE, NT_KO_NAMES } from './consts.js';
import { ntStrength, nationGap, nationStrength } from './call.js';
import { simpleScore } from './score.js';
import { NP, rand } from './rng.js';

const byId = Object.fromEntries(NATIONS.map((n) => [n.id, n]));
export const ntCupIds = (s) => NT_CUP_CYCLE[((s % 4) + 4) % 4];

// ── 組み合わせと結果（純関数） ──
// 出場国（表の行）。quota の地域枠を強さ（表の値 ± 6）の上位から取り、足りない分は残りの上位。日本は必ず入る
export function ntCupField(seed, season, id) {
  const cup = NT_CUPS[id], key = `${season}:${id}`;
  const rows = NATIONS.map((n, i) => ({ n, k: n[cup.team] + (n.id === 'jpn' ? 0 : rand(seed, NP.ntCup, key, 100 + i, -6, 6)) }));
  const order = (a, b) => b.k - a.k || (a.n.id < b.n.id ? -1 : 1), chosen = new Map();
  for (const [conf, q] of Object.entries(cup.quota)) for (const r of rows.filter((x) => x.n.conf === conf).sort(order).slice(0, q)) chosen.set(r.n.id, r);
  for (const r of rows.filter((x) => !chosen.has(x.n.id)).sort(order)) { if (chosen.size >= cup.size) break; chosen.set(r.n.id, r); }
  if (!chosen.has('jpn')) {
    const low = [...chosen.values()].sort(order).at(-1);
    chosen.delete(low.n.id); chosen.set('jpn', rows.find((x) => x.n.id === 'jpn'));
  }
  return [...chosen.values()].sort(order).map((r) => r.n);
}
// 組分け: 強さの順に4つのポット（各ポットは並びをシードで入れ替え）から1か国ずつ
function ntCupGroups(seed, season, id, field) {
  const key = `${season}:${id}`, n = field.length / 4, groups = Array.from({ length: n }, () => []);
  for (let pot = 0; pot < 4; pot++) {
    field.slice(pot * n, (pot + 1) * n).map((t, j) => ({ t, r: rand(seed, NP.ntCup, key, 200 + pot * 100 + j, 0, 99999) })).sort((a, b) => a.r - b.r)
      .forEach((x, g) => groups[g].push(x.t));
  }
  return groups;
}
// 日本の試合の簡易の結果（組の試合・決勝トーナメント）。k は日本の試合の番号。同点は PK（日本 = 先）
export function jpnSimple(seed, season, id, k, opp, ko) {
  const cup = NT_CUPS[id], mine = cup.team === 'a' ? nationStrength(byId.jpn, cup.team) : ntStrength(cup.team), score = simpleScore(seed, `${season}:ntcup:${id}:j${k}`, mine, nationStrength(opp, cup.team));
  return { score, pk: ko ? pkOf(seed, season, id, `j${k}`, score) : null };
}
export const pkOf = (seed, season, id, tag, score) => score[0] !== score[1] ? null : (rand(seed, NP.ntCup, `${season}:${id}`, 500 + [...tag].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7), 0, 1) ? [5, 4] : [4, 5]);
const gd = (t) => t.gf - t.ga;

// id の大会の全体。res: 日本の試合の記録（組の3試合 → 決勝トーナメント）。fill: 記録が無い日本の試合を簡易の結果で埋める（呼ばれていない大会・「簡易で進める」）。
// 戻り値: { id, name, team, season, groups: [{ teams, table: [{ id, p, w, d, l, gf, ga, pts }…順位順], jpn }], jpnGroup, stages: [{ name, ties: [{ a, b, score, pk, winner, jpn }] }],
//   games: [{ k, stage, opp, score, pk, won }]（日本の試合）, next: { k, stage, opp, ko, gap } | null（記録が無く埋めないときの、日本の次の試合）, out: 0〜5 | null（日本の敗退の段階）, champion, done }
export function ntCupBracket(seed, season, id, res = [], fill = false) {
  const cup = NT_CUPS[id], team = cup.team, field = ntCupField(seed, season, id), key = `${season}:${id}`;
  const cs = (n) => nationStrength(n, team), groups = ntCupGroups(seed, season, id, field);
  const out = { id, name: cup.name, team, season, groups: [], jpnGroup: groups.findIndex((g) => g.some((t) => t.id === 'jpn')), stages: [], games: [], next: null, out: null, champion: false, done: false };
  let k = 0, pending = null;
  // 日本の1試合: 記録 → 無ければ（fill なら）簡易 → 無ければ保留
  const jpn = (opp, ko, stage) => {
    const r = res[k];
    let g = r ? { score: [...r.score], pk: r.pk ? [...r.pk] : null } : fill ? jpnSimple(seed, season, id, k, opp, ko) : null;
    if (!g) { pending = { k, stage, opp: opp.id, ko, gap: nationGap(opp, team) }; return null; }
    const won = g.score[0] !== g.score[1] ? g.score[0] > g.score[1] : (g.pk ? g.pk[0] > g.pk[1] : false);
    out.games.push({ k, stage, opp: opp.id, score: g.score, pk: g.pk, won }); k++;
    return g;
  };
  const MD = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  const tables = groups.map((teams) => teams.map((t) => ({ id: t.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 })));
  const add = (tb, i, j, a, b) => {
    for (const [x, y, f, g] of [[i, j, a, b], [j, i, b, a]]) { const t = tb[x]; t.p++; t.gf += f; t.ga += g; if (f > g) { t.w++; t.pts += 3; } else if (f === g) { t.d++; t.pts++; } else t.l++; }
  };
  groups.forEach((teams, gi) => {
    let hold = false;
    for (let md = 0; md < 3 && !hold; md++) for (const [i, j] of MD[md]) {
      const a = teams[i], b = teams[j];
      if (a.id === 'jpn' || b.id === 'jpn') {
        const foe = a.id === 'jpn' ? b : a, g = jpn(foe, false, `グループ第${md + 1}戦`);
        if (!g) { hold = true; break; }
        a.id === 'jpn' ? add(tables[gi], i, j, g.score[0], g.score[1]) : add(tables[gi], i, j, g.score[1], g.score[0]);
      } else { const s = simpleScore(seed, `${key}:g:${a.id}-${b.id}`, cs(a), cs(b)); add(tables[gi], i, j, s[0], s[1]); }
    }
  });
  const rank = (t, gi) => rand(seed, NP.ntCup, key, 800 + gi * 10 + groups[gi].findIndex((x) => x.id === t.id), 0, 99999);
  const cmp = (a, b) => b.pts - a.pts || gd(b) - gd(a) || b.gf - a.gf || a.r - b.r;
  out.groups = groups.map((teams, gi) => ({ teams: teams.map((t) => t.id), jpn: gi === out.jpnGroup,
    table: tables[gi].map((t) => ({ ...t, r: rank(t, gi) })).sort(cmp).map(({ r, ...t }) => t) }));
  if (pending) { out.next = pending; return out; }
  // 決勝トーナメントの出場: 各組の上位2か国 + 3位の上位 third か国。種 = 組1位 → 2位 → 3位の順、それぞれ成績順
  const rows = out.groups.flatMap((g, gi) => g.table.map((t, pos) => ({ ...t, pos, r: rank(t, gi) })));
  const pick = (pos) => rows.filter((t) => t.pos === pos).sort(cmp);
  const seeds = [...pick(0), ...pick(1), ...pick(2).slice(0, cup.third)].map((t) => t.id);
  if (!seeds.includes('jpn')) { out.out = 0; }
  let alive = seeds;
  while (alive.length > 1) {
    const n = alive.length, name = NT_KO_NAMES[n], ties = [], winners = [];
    for (let i = 0; i < n / 2; i++) {
      const a = byId[alive[i]], b = byId[alive[n - 1 - i]], isJ = a.id === 'jpn' || b.id === 'jpn', tie = { a: a.id, b: b.id, score: null, pk: null, winner: null, jpn: isJ };
      if (isJ && out.out === null) {
        const foe = a.id === 'jpn' ? b : a, g = jpn(foe, true, name);
        if (!g) { out.next = pending; out.stages.push({ name, ties }); return out; }
        const mine = out.games.at(-1);
        tie.score = a.id === 'jpn' ? g.score : [g.score[1], g.score[0]]; tie.pk = g.pk ? (a.id === 'jpn' ? g.pk : [g.pk[1], g.pk[0]]) : null;
        tie.winner = mine.won ? 'jpn' : foe.id;
        if (!mine.won) out.out = n === 2 ? 5 : { 32: 1, 16: 2, 8: 3, 4: 4 }[n];
      } else {
        tie.score = simpleScore(seed, `${key}:k${n}:${a.id}-${b.id}`, cs(a), cs(b)); tie.pk = pkOf(seed, season, id, `k${n}:${a.id}-${b.id}`, tie.score);
        tie.winner = tie.score[0] !== tie.score[1] ? (tie.score[0] > tie.score[1] ? a.id : b.id) : (tie.pk[0] > tie.pk[1] ? a.id : b.id);
      }
      ties.push(tie); winners.push(tie.winner);
    }
    out.stages.push({ name, ties });
    alive = seeds.filter((t) => winners.includes(t)); // 勝ち上がりごとに、種の順に組み直す
  }
  out.champion = alive[0] === 'jpn'; if (out.champion) out.out = 6;
  out.done = true;
  return out;
}
// 日本の大会の成績の番号（NT_CUP_RESULT）。終わっていなければ null
export const ntCupResult = (b) => (b.done || b.out !== null ? (b.out ?? 0) : null);

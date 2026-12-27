// 段階のある大会（1次予選のブロック戦 → 2次予選 → 決勝トーナメント）。実際の神奈川の総体・選手権予選の形。
// 大会は1つの comp のまま、回戦ごとの「新しく入る学校」を plan.entries[回戦番号] に持つ。
// 種類: blocks＝勝者と新しく入る学校を強さの蛇行で n 組に分け、組ごとに8枠のトーナメント／entry＝新しく入る学校と勝者を1対1／seeded＝全員を強さ順に標準のシード配置。
import { powerOf } from './competitions.js';
import { seedDirect } from './cupSeeding.js';

const strongest = (state, ids) => ids.slice().sort((a, b) => powerOf(state, b) - powerOf(state, a) || a.localeCompare(b));
// 標準のシード配置の順（n は2のべき）。0 が最強
export function bracketOrder(n) {
  let o = [0];
  while (o.length < n) { const m = o.length * 2; o = o.flatMap(x => [x, m - 1 - x]); }
  return o;
}
// 1組（最大8校）を8枠のトーナメント枠へ。強い順に不戦勝を与え、残りは強い学校と弱い学校を組ませる
export function blockSlots(state, ids) {
  if (ids.length > 8 || ids.length < 5) throw new Error('組の校数が不正です');
  const t = strongest(state, ids), byes = 8 - t.length, slots = [];
  for (let i = 0; i < byes; i++) slots.push(t[i], null);
  const rest = t.slice(byes);
  for (let i = 0; i < rest.length / 2; i++) slots.push(rest[i], rest[rest.length - 1 - i]);
  return slots;
}
// ids を強さの蛇行で n 組に分ける（各組の強さをそろえる）
export function snakeBlocks(state, ids, n) {
  const out = Array.from({ length: n }, () => []);
  strongest(state, ids).forEach((id, i) => { const r = Math.floor(i / n), k = i % n; out[r % 2 ? n - 1 - k : k].push(id); });
  return out;
}
export const blocksSlots = (state, ids, n) => snakeBlocks(state, ids, n).flatMap(b => blockSlots(state, b));
// 次の回戦の枠。winners は前の回戦の勝者（並び順は組合せ表のまま）
export function arrangeRound(state, spec, winners) {
  const pool = [...winners, ...spec.ids];
  if (spec.type === 'blocks') return blocksSlots(state, pool, spec.n);
  if (spec.type === 'seeded') {
    const ranked = strongest(state, pool);
    return bracketOrder(ranked.length).map(i => ranked[i]);
  }
  // entry: 新しく入る学校（強い順）が、勝者のうち弱い順の学校と当たる。残りの勝者は並び順のまま
  const weak = winners.slice().sort((a, b) => powerOf(state, a) - powerOf(state, b) || a.localeCompare(b));
  const used = new Set(), slots = [];
  spec.ids.forEach((id, k) => { slots.push(id, weak[k]); used.add(weak[k]); });
  for (const w of winners) if (!used.has(w)) slots.push(w);
  return slots;
}
// 段のある大会が校数 count で最後まで組めるかを開始前に確かめる（組は5〜8校・決勝まで端数なし）。合わなければ例外
export function checkStages(def, count) {
  const fail = () => { throw new Error(`大会の段が校数に合いません（${def.name}・${count}校）`); };
  let n = count - def.stages.slice(1).reduce((a, st) => a + (st.direct || 0), 0);
  def.stages.forEach((st, i) => {
    if (i) n += st.direct || 0;
    if (st.type === 'blocks') {
      if (st.rounds !== 3 || Math.floor(n / st.n) < 5 || Math.ceil(n / st.n) > 8) fail();
      n = st.n;
    } else if (st.type === 'entry') {
      if (n % 2 || (st.direct || 0) * 2 > n) fail();
      n /= 2;
    } else { // seeded・adjacent: 端数なしで半分ずつ
      if (n % (2 ** st.rounds)) fail();
      n /= 2 ** st.rounds;
    }
  });
  if (n !== 1) fail();
}
// 開始時: 強さの順位（強い順）から各段へ振り分ける。後の段ほど強い学校が直接入る。
// stages は [{type, rounds, direct?, n?}]（seasonProfile.js）。先頭の段は全員のうち残りが入る（blocks）
export function planStaged(state, def, teams, qualified = [], { top = [], exclude = null } = {}) {
  let rank = strongest(state, teams);
  const slots = def.stages.slice(1).reduce((a, st) => a + (st.direct || 0), 0);
  if (exclude && slots < rank.length && rank.indexOf(exclude) < slots) { // 強さでは直接入れない学校
    rank = rank.filter(id => id !== exclude); rank.splice(slots, 0, exclude);
  }
  if (qualified.length) { // 前の大会の結果で直接入る学校を入れ替える（段ごとの数は同じ）
    const own = state.ownSchool, at = rank.indexOf(own);
    const high = top.length && def.stages.length >= 3 ? def.stages.at(-1).direct || 0 : 0;
    const head = high ? seedDirect(state, rank, top, high) : [], inHead = new Set(head);
    const rest = rank.filter(id => !inHead.has(id)), keep = !inHead.has(own) && at >= 0 && at < slots;
    const next = seedDirect(state, rest, qualified.filter(id => !inHead.has(id)), slots - head.length, keep);
    const sorted = ids => rank.filter(id => ids.has(id)), direct = new Set([...head, ...next]);
    rank = [...sorted(inHead), ...sorted(new Set(next)), ...rank.filter(id => !direct.has(id))];
  }
  const entries = {}, starts = [];
  let r = 0; for (const st of def.stages) { starts.push(r); r += st.rounds; }
  let p = 0;
  for (let i = def.stages.length - 1; i >= 1; i--) {
    const st = def.stages[i], ids = rank.slice(p, p + (st.direct || 0)); p += st.direct || 0;
    if (st.type !== 'adjacent') entries[starts[i]] = { type: st.type, ids, ...(st.n ? { n: st.n } : {}) };
  }
  const first = rank.slice(p);
  return { entries, first, firstSlots: blocksSlots(state, first, def.stages[0].n), rounds: r };
}

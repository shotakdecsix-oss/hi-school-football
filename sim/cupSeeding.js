// 前の大会の結果で、次の大会を後の段から始める（SHO 2026-12-26）。
// 新人戦ベスト16 → 翌年の総体は2次予選から、ベスト4 → 決勝トーナメントから（総体の結果は「上がる」だけに使う）。段のない県は1回戦の不戦勝。
// 選手権は2年目以降、自校を強さでは直接入れず、その年の総体の結果（ベスト32以上）だけで決める。他校は強さのまま、結果で入れ替える。直接入る学校の数は変えない。
// 判定は保存してある大会の組合せ表から毎回決める（保存の項目は増やさない）。
import { powerOf, winnerOf } from './competitions.js';
import { PROFILES } from './seasonProfile.js';

export const SEED_LINKS = {
  rookie: { target: 'interhigh', offset: 1, best: 16, top: 4, name: '次の総体予選', cap: true },
  // 総体 → 同じ年の選手権。決勝トーナメントで1勝（ベスト32。SHO 2026-12-27）。枠を超えたら勝ち上がり→強さの順
  interhigh: { target: 'championship', offset: 0, best: 32, name: '選手権予選' }
};
// 選手権の組合せを入れ替える日（1次予選の何日前か）
export const APPLY_BEFORE = 5;

// 次の大会で、結果で取れる枠の数と呼び名。枠が無ければ null
export function seedSlots(profile, code) {
  const def = profile?.cups.find(c => c.code === code);
  if (!def) return null;
  if (def.stages) {
    const slots = def.stages.slice(1).reduce((a, st) => a + (st.direct || 0), 0);
    return slots ? { slots, word: `${def.stageNames[1]}から` } : null;
  }
  const n = def.blocks ? Math.ceil(profile.schoolCount / def.blocks) : def.size;
  const byes = 2 ** Math.ceil(Math.log2(n)) - n;
  return byes ? { slots: byes, word: '1回戦不戦勝' } : null;
}
// source の大会で必要な成績。round は組合せ表の段（0から。決勝の次＝優勝）
export function seedNeed(source) {
  const link = SEED_LINKS[source?.code];
  if (!link) return null;
  const profile = PROFILES.find(p => p.id === source.profile), target = seedSlots(profile, link.target);
  if (!target) return { ...link, target: null };
  const rounds = source.plan.days.length;
  const last = source.plan.stageInfo?.at(-1)?.rounds ?? rounds; // 決勝トーナメント（最後の段）で1勝は必要
  const best = Math.min(link.best, 2 ** (rounds - 1), 2 ** (last - 1), link.cap ? 2 ** Math.floor(Math.log2(target.slots)) : Infinity);
  // さらに上（決勝トーナメントから）。後の段が2つ以上ある大会だけ
  const stages = profile.cups.find(c => c.code === link.target).stages, top = link.top && stages?.length >= 3
    ? { best: link.top, round: rounds - Math.log2(link.top), word: `${stages.at(-1) && profile.cups.find(c => c.code === link.target).stageNames.at(-1)}から` } : null;
  return { ...link, ...target, best, round: rounds - Math.log2(best), top };
}
// その学校が組合せ表のどの段まで進んだか（出ていなければ -1。優勝は段の数）
export function cupProgress(state, comp, id) {
  if (comp.champion === id) return comp.plan.days.length;
  for (let i = comp.bracket.length - 1; i >= 0; i--)
    if (comp.bracket[i].some(n => n.bye === id || n.match && (state.matches[n.match]?.home === id || state.matches[n.match]?.away === id))) return i;
  return -1;
}
// 前の大会の結果で上がる学校。勝ち上がり → 強さの順
export function seedQualified(state, profile, code, season, top = false) {
  const from = Object.keys(SEED_LINKS).find(k => SEED_LINKS[k].target === code);
  if (!from) return [];
  const source = Object.values(state.comps).find(c => c.code === from && c.profile === profile.id && c.season === season - SEED_LINKS[from].offset);
  const need = source && seedNeed(source);
  if (!need?.word || top && !need.top) return [];
  const line = top ? need.top.round : need.round;
  return source.teams.map(id => [id, cupProgress(state, source, id)]).filter(([id, p]) => p >= line && state.schools[id])
    .sort((a, b) => b[1] - a[1] || powerOf(state, b[0]) - powerOf(state, a[0]) || a[0].localeCompare(b[0])).map(([id]) => id);
}
// 直接入る学校の入れ替え。base は結果が無いときの順（先頭 slots 校が直接入る）。
// 戻り値は直接入る slots 校。結果の学校を先に取り、残りは base の順。自校はもともと直接入るなら落とさない。
export function seedDirect(state, base, qualified, slots, keepOwn = base.slice(0, slots).includes(state.ownSchool)) {
  const all = new Set(base), chosen = qualified.filter(id => all.has(id)).slice(0, slots), own = state.ownSchool;
  if (keepOwn && !chosen.includes(own)) { if (chosen.length >= slots) chosen.pop(); chosen.push(own); }
  for (const id of base) { if (chosen.length >= slots) break; if (!chosen.includes(id)) chosen.push(id); }
  return chosen;
}
// 直接入る学校（後の段の学校。段の無い大会は1回戦が不戦勝の学校）
export function directOf(comp) {
  if (comp.plan.entries) return Object.values(comp.plan.entries).flatMap(e => e.ids);
  return comp.bracket[0].filter(n => n.bye).map(n => n.bye);
}
// 始まる前の大会の組合せを、結果で入れ替える。上がる学校と下がる学校の位置を1対1で交換するだけで、ほかは変えない
export function applySeed(state, comp) {
  const profile = PROFILES.find(p => p.id === comp.profile);
  if (!profile || comp.rounds.length !== 1 || comp.rounds[0].some(id => state.matches[id].res)) return false;
  const qualified = seedQualified(state, profile, comp.code, comp.season).filter(id => comp.teams.includes(id));
  const direct = directOf(comp);
  if (!qualified.length || !direct.length) return false;
  const strong = ids => ids.slice().sort((a, b) => powerOf(state, b) - powerOf(state, a) || a.localeCompare(b));
  const base = [...strong(direct), ...strong(comp.teams.filter(id => !direct.includes(id)))];
  const chosen = new Set(seedDirect(state, base, qualified, direct.length));
  const up = qualified.filter(id => chosen.has(id) && !direct.includes(id)), down = strong(direct.filter(id => !chosen.has(id))).reverse();
  if (!up.length) return false;
  const swap = new Map(up.flatMap((id, i) => [[id, down[i]], [down[i], id]]));
  const s = id => swap.get(id) ?? id;
  for (const id of comp.rounds[0]) { const m = state.matches[id]; m.home = s(m.home); m.away = s(m.away); }
  for (const node of comp.bracket[0]) if (node.bye) node.bye = s(node.bye);
  for (const e of Object.values(comp.plan.entries || {})) e.ids = e.ids.map(s);
  return true;
}
// 自校の今の状態（大会の表とお知らせ用）。対象の大会でなければ null
export function seedStatus(state, comp) {
  const need = seedNeed(comp), own = state.ownSchool;
  if (!need || !comp.teams.includes(own)) return null;
  if (!need.word) return { key: null, text: `${need.name}には不戦勝の枠がないため、この大会の結果は影響しません。` };
  const progress = cupProgress(state, comp, own), reached = progress >= need.round, goal = best => best === 1 ? '優勝' : `ベスト${best}`;
  const lost = comp.rounds.flat().some(id => { const m = state.matches[id]; return m?.res && (m.home === own || m.away === own) && winnerOf(m) !== own; });
  // key があるものは、決まった日のお知らせにする
  const note = (text, key = null) => ({ key, text }), wins = line => line - Math.max(0, progress);
  // 総体 → 選手権は、同じ年の選手権の組合せで決まる
  if (need.offset === 0) {
    const target = Object.values(state.comps).find(c => c.code === need.target && c.profile === comp.profile && c.season === comp.season);
    if (!target) return null;
    const settled = state.clock.day >= target.plan.days[0] - APPLY_BEFORE, direct = directOf(target), inside = direct.includes(own);
    const first = `選手権は1次予選からに決まりました。6月の選手権に負けたら3年生は引退です。`;
    if (settled) return inside ? note(`${need.name}は${need.word}に決まりました。`, 'up') : note(first, 'first');
    if (inside) return note(`${need.name}は${need.word}です。`);
    if (reached) return note(`${need.name}を${need.word}始める候補です（${direct.length}校を超えると、勝ち上がり・強さの順）。`);
    return lost ? note(first, 'first') : note(`あと${wins(need.round)}勝で、${need.name}は${need.word}の候補。`);
  }
  const top = need.top;
  if (top && progress >= top.round) return note(`${need.name}は${top.word}に決まりました。`, 'top');
  const more = top && !lost ? `あと${wins(top.round)}勝で${top.word}。` : '';
  if (reached) return note(`${need.name}は${need.word}に決まりました。${more}`, 'up');
  if (lost) return note(`${need.name}を${need.word}始める条件（${goal(need.best)}）には届きませんでした。`);
  return note(`あと${wins(need.round)}勝で、${need.name}は${need.word}。${top ? `あと${wins(top.round)}勝で${top.word}。` : ''}`);
}

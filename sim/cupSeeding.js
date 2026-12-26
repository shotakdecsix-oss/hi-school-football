// 前の大会の結果で、次の大会を後の段から始める（SHO 2026-12-26）。
// 新人戦ベスト16 → 翌年の総体は2次予選から。段のない県は1回戦の不戦勝。結果は「上がる」だけに使い、直接入る学校の数は変えない。
// 判定は保存してある大会の組合せ表から毎回決める（保存の項目は増やさない）。
import { powerOf, winnerOf } from './competitions.js';
import { PROFILES } from './seasonProfile.js';

export const SEED_LINKS = { rookie: { target: 'interhigh', best: 16, name: '次の総体予選', cap: true } };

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
  const best = Math.min(link.best, 2 ** (rounds - 1), link.cap ? 2 ** Math.floor(Math.log2(target.slots)) : Infinity);
  return { ...link, ...target, best, round: rounds - Math.log2(best) };
}
// その学校が組合せ表のどの段まで進んだか（出ていなければ -1。優勝は段の数）
export function cupProgress(state, comp, id) {
  if (comp.champion === id) return comp.plan.days.length;
  for (let i = comp.bracket.length - 1; i >= 0; i--)
    if (comp.bracket[i].some(n => n.bye === id || n.match && (state.matches[n.match]?.home === id || state.matches[n.match]?.away === id))) return i;
  return -1;
}
// 前の大会の結果で上がる学校。勝ち上がり → 強さの順
export function seedQualified(state, profile, code, season) {
  const from = Object.keys(SEED_LINKS).find(k => SEED_LINKS[k].target === code);
  if (!from) return [];
  const source = Object.values(state.comps).find(c => c.code === from && c.profile === profile.id && c.season === season - 1);
  const need = source && seedNeed(source);
  if (!need?.word) return [];
  return source.teams.map(id => [id, cupProgress(state, source, id)]).filter(([id, p]) => p >= need.round && state.schools[id])
    .sort((a, b) => b[1] - a[1] || powerOf(state, b[0]) - powerOf(state, a[0]) || a[0].localeCompare(b[0])).map(([id]) => id);
}
// 直接入る学校の入れ替え。base は結果が無いときの順（先頭 slots 校が直接入る）。
// 戻り値は直接入る slots 校。結果の学校を先に取り、残りは base の順。自校はもともと直接入るなら落とさない。
export function seedDirect(state, base, qualified, slots) {
  const all = new Set(base), chosen = qualified.filter(id => all.has(id)).slice(0, slots), own = state.ownSchool;
  if (base.slice(0, slots).includes(own) && !chosen.includes(own)) { if (chosen.length >= slots) chosen.pop(); chosen.push(own); }
  for (const id of base) { if (chosen.length >= slots) break; if (!chosen.includes(id)) chosen.push(id); }
  return chosen;
}
// 自校の今の状態（大会の表とお知らせ用）。対象の大会でなければ null
export function seedStatus(state, comp) {
  const need = seedNeed(comp), own = state.ownSchool;
  if (!need || !comp.teams.includes(own)) return null;
  if (!need.word) return { done: false, lost: false, text: `${need.name}には不戦勝の枠がないため、この大会の結果は影響しません。` };
  const progress = cupProgress(state, comp, own), done = progress >= need.round;
  const lost = !done && comp.rounds.flat().some(id => { const m = state.matches[id]; return m?.res && (m.home === own || m.away === own) && winnerOf(m) !== own; });
  const goal = need.best === 1 ? '優勝' : `ベスト${need.best}`;
  return { done, lost, need, text: done ? `${need.name}は${need.word}に決まりました。` : lost ? `${need.name}を${need.word}始める条件（${goal}）には届きませんでした。`
    : `あと${need.round - Math.max(0, progress)}勝で、${need.name}は${need.word}。` };
}

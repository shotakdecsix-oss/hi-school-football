// 試合前の疲労の警告と入れ替えの提案（B140）。提案だけで、入れ替えるのは監督。保存形式・試合の計算は変えない。
import { slotAptitude } from './friendly.js';
import { primaryPosition } from './players.js';

export const FATIGUE_WARN = 70; // 疲労大（色と提案の対象）。50 以上は「疲れ気味」
export const FATIGUE_GAIN = 20; // 控えの疲労がこれ以上少ないときだけ提案する
const APT_MIN = 10;             // 控えの持ち場の適性の下限（自動交代と同じ）

export const fatigueLevel = fatigue => fatigue >= FATIGUE_WARN ? 'high' : fatigue >= 50 ? 'mid' : '';

// 先発のうち疲労大の選手と、入れ替える控え（疲労の大きい順。控えは一人一回。適性の高い順、同じなら疲労の少ない順）
export function fatigueSwaps(state, setup, eligible = () => true) {
  const person = id => state.persons[id], tired = id => person(id).play.cond.fatigue, used = new Set(), out = [];
  const starters = setup.selection.slice(0, 11).map((id, slot) => ({ id, slot }))
    .filter(x => x.id && tired(x.id) >= FATIGUE_WARN).sort((a, b) => tired(b.id) - tired(a.id) || a.slot - b.slot);
  for (const { id, slot } of starters) {
    const best = setup.selection.map((bid, index) => ({ id: bid, index }))
      .filter(b => b.index >= 11 && b.id && !used.has(b.id) && eligible(person(b.id))
        && (primaryPosition(person(b.id)) === 'GK') === (slot === 0) && tired(b.id) < FATIGUE_WARN && tired(b.id) <= tired(id) - FATIGUE_GAIN)
      .map(b => ({ ...b, apt: slot === 0 ? APT_MIN : slotAptitude(setup.formation, slot, setup.roles, person(b.id), setup.shape) }))
      .filter(b => b.apt >= APT_MIN).sort((a, b) => b.apt - a.apt || tired(a.id) - tired(b.id) || a.index - b.index)[0];
    if (best) used.add(best.id);
    out.push({ slot, outId: id, inId: best?.id ?? null, bench: best?.index ?? null });
  }
  return out;
}
export function applyFatigueSwap(setup, { slot, bench }) {
  const selection = [...setup.selection];
  [selection[slot], selection[bench]] = [selection[bench], selection[slot]];
  return { ...setup, selection };
}

// 2Dの小さな丸で使う表示色。元のユニ・保存記録は変えない。
import { grassLike, similarColors } from '../data/kits.js';

const reserve = ['#ffffff', '#223399', '#e83a30', '#ffd500', '#c325d2', '#19a7d7', '#222222', '#f08020'];
export const colorsClash2d = (a, b) => similarColors(a, b);
export const blendsIntoPitch2d = color => grassLike(color);

export function displayKits2d(colors) {
  if (!Array.isArray(colors) || colors.length !== 2 || colors.some(c => !c?.shirt || !c.gk?.shirt)) return colors;
  const parts = [colors[0], colors[1], colors[0].gk, colors[1].gk];
  // 既存色を優先し、足りない場合も後戻りして4色を選ぶ。
  const chosen = [];
  function select(i) {
    if (i === parts.length) return true;
    for (const color of [parts[i].shirt, ...reserve]) {
      if (blendsIntoPitch2d(color) || chosen.some(other => colorsClash2d(color, other))) continue;
      chosen.push(color);
      if (select(i + 1)) return true;
      chosen.pop();
    }
    return false;
  }
  if (!select(0)) throw new Error('2D表示用のユニ色を選べません');
  const field = (kit, shirt) => {
    if (shirt === kit.shirt) return { ...kit };
    const { pat, sub, ...plain } = kit;
    return { ...plain, shirt };
  };
  return [0, 1].map(i => ({ ...field(colors[i], chosen[i]), gk: { ...colors[i].gk, shirt: chosen[i + 2] } }));
}

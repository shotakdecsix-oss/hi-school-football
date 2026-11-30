// エクストリームコンビネーションの「組」（SHOの決定 2026-11-30）。2人の特性の組で、同じ崩しで両方がボールに触れると成立する。
// id は記録に残るので、変えない・使い回さない（足すときは後ろに）。a・b は data/traits.js の特性 id。
export const COMBOS = [
  ['long_feed', 'run_behind'], ['playmaker', 'run_behind'], ['playmaker', 'finisher'], ['link_up', 'one_touch'],
  ['target_man', 'second_ball'], ['target_man', 'finisher'], ['switch_play', 'overlap'], ['cut_in', 'overlap'],
  ['press_resist', 'link_up'], ['long_feed', 'target_man'], ['long_shot', 'second_ball'], ['press_resist', 'switch_play'],
  ['playmaker', 'overlap'], ['cut_in', 'link_up'], ['finisher', 'one_touch'],
].map(([a, b], n) => ({ id: n + 1, a, b }));

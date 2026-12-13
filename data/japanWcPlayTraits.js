// B23 歴代カードのプレー特性（SHO 決定 2026-12-13）。出典と根拠は Project の B23_特性案.csv（確度 高・中の59枚。cut_in は堂安2026だけ）。
// すでにカードにある特性（captain・curve・free_kick）とは重ねて重複を除く（withPlayTraits）。2010年の overlap 3枚は根拠が取れず外した（SHO 2026-12-13）。
import { MAX_TRAITS } from './traits.js';

const table = `
wc1998-04 captain
wc1998-08 playmaker
wc1998-18 target_man
wc1998-14 late_hero
wc2002-17 captain
wc2002-07 playmaker long_shot
wc2002-16 long_feed
wc2002-05 big_stage
wc2006-05 captain
wc2006-10 curve
wc2006-07 playmaker long_shot
wc2006-08 curve
wc2006-04 curve
wc2006-21 overlap
wc2006-06 long_feed
wc2010-17 captain
wc2010-23 inspire
wc2010-18 free_kick big_stage
wc2010-07 curve pk_master
wc2010-10 curve
wc2010-02 pk_master
wc2010-03 curve
wc2010-09 one_touch
wc2010-14 playmaker
wc2014-17 captain
wc2014-04 free_kick big_stage
wc2014-07 curve pk_master
wc2014-09 one_touch
wc2014-18 target_man
wc2014-05 overlap
wc2014-14 long_feed
wc2018-17 captain
wc2018-04 free_kick big_stage clutch
wc2018-07 long_feed
wc2018-15 target_man
wc2018-09 one_touch
wc2018-14 long_shot
wc2018-19 overlap
wc2022-22 captain
wc2022-08 clutch long_shot second_ball
wc2022-18 late_hero
wc2022-05 inspire big_stage
wc2022-19 overlap
wc2022-02 overlap
wc2022-26 long_feed
wc2022-03 link_up
wc2022-15 playmaker
wc2022-07 long_feed
wc2026-04 captain
wc2026-15 playmaker late_hero
wc2026-18 finisher
wc2026-13 finisher
wc2026-14 run_behind
wc2026-10 long_shot big_stage cut_in
wc2026-21 long_feed
wc2026-20 long_feed
wc2026-03 link_up
wc2026-07 clutch
wc2026-05 inspire big_stage
`;
export const WC_PLAY_TRAITS = Object.freeze(Object.fromEntries(table.trim().split('\n').map((line) => {
  const [id, ...traits] = line.split(' ');
  return [id, Object.freeze(traits)];
})));

export function withPlayTraits(id, traits) {
  const all = [...new Set([...traits, ...(WC_PLAY_TRAITS[id] ?? [])])];
  if (all.length > MAX_TRAITS) throw new Error(`特性が多すぎます（${id}: ${all.join(' ')}）`);
  return all;
}

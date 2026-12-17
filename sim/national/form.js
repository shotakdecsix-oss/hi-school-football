// 代表監督モードの調子。窓・大会の開始前から同じ鍵で求め、保存には追加しない。
import { rand } from './rng.js';

const NATIONAL_FORM_PURPOSE = 2144; // サクセスと共有しない用途。
export const NATIONAL_FORM_WIDTH = 2; // -2〜+2。中立を多くし、2回の抽選の和で中央を出やすくする。
export function seriesForm(seed, series, id, width = NATIONAL_FORM_WIDTH) {
  const key = JSON.stringify([series, id]);
  if (rand(seed, NATIONAL_FORM_PURPOSE, key, 2, 0, 3) !== 0) return 0;
  return rand(seed, NATIONAL_FORM_PURPOSE, key, 0, 0, width) + rand(seed, NATIONAL_FORM_PURPOSE, key, 1, 0, width) - width;
}

// 元の選手や保存データは変更しない。先発・控えとも同じ値を使う。
export const withSeriesForm = (players, seed, series) => players.map((p) => ({ ...p,
  play: { ...p.play, cond: { ...p.play.cond, form: seriesForm(seed, series, p.id) } } }));

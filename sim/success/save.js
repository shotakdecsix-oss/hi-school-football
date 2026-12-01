// 保存形式。版を上げるときは、ここに古い版からの移行を足す。
import { FORMAT, VERSION } from './consts.js';
import { heroTraining } from './state.js';
import { assertSuccess } from './check.js';

// 版1（第1回）: 試合の記録が無い。過ぎた節の記録は空のまま始める。
function migrate(data) {
  if (data.version === 1) Object.assign(data, { version: 2, matches: [], lastMatch: null });
  // 版2（第2回まで）: 練習・意識・習得ゲージ・成長の端数が無い
  if (data.version === 2) {
    Object.assign(data, { version: 3, plan: null });
    Object.assign(data.hero, heroTraining());
  }
  // 版3（第3回まで）: 要求・採点・評価の記録が無い。過ぎた節のレポートは無しのまま
  if (data.version === 3) {
    data.version = 4;
    for (const m of data.matches) m.report = null;
  }
  return data;
}
export const pack = (state) => structuredClone(assertSuccess(state));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('サクセスのセーブではありません');
  if (data.version > VERSION) throw new Error('新しい版のセーブです。アプリを更新してください');
  return assertSuccess(migrate(structuredClone(data)));
}
export const serialize = (state) => JSON.stringify(pack(state));
export const deserialize = (text) => unpack(JSON.parse(text));

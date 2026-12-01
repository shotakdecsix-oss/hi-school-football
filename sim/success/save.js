// 保存形式。版を上げるときは、ここに古い版からの移行を足す。
import { FORMAT, VERSION } from './consts.js';
import { assertSuccess } from './check.js';

export const pack = (state) => structuredClone(assertSuccess(state));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('サクセスのセーブではありません');
  if (data.version > VERSION) throw new Error('新しい版のセーブです。アプリを更新してください');
  return assertSuccess(structuredClone(data));
}
export const serialize = (state) => JSON.stringify(pack(state));
export const deserialize = (text) => unpack(JSON.parse(text));

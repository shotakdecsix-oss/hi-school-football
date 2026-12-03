// 保存形式（版5）。移行コードは持たない（SHO 2026-12-03）。版が違うセーブは、読まない・書き換えない・自動で消さない（削除は本人の操作だけ）。
// 高校モード（sim/save.js の SaveVersionError）と同じ考え方で、コードはサクセス側に持つ。
import { FORMAT, VERSION } from './consts.js';
import { assertSuccess } from './check.js';

export class SuccessVersionError extends Error {
  constructor(schema) {
    super(schema > VERSION ? '新しい版のセーブです。アプリを更新してください' : `この版のセーブは使えません（版 ${schema}）`);
    this.name = 'SuccessVersionError'; this.schema = schema; this.newer = schema > VERSION;
  }
}
export function checkVersion(version) {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('セーブの版が不正です');
  if (version !== VERSION) throw new SuccessVersionError(version);
}
export const pack = (state) => structuredClone(assertSuccess(state));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('サクセスのセーブではありません');
  checkVersion(data.version);
  return assertSuccess(structuredClone(data));
}
export const serialize = (state) => JSON.stringify(pack(state));
export const deserialize = (text) => unpack(JSON.parse(text));

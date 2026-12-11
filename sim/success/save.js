// 保存形式（版8。版7は読める＝READABLE）。移行コードは持たない（SHO 2026-12-03）。版が違うセーブは、読まない・書き換えない・自動で消さない（削除は本人の操作だけ）。
// 高校モード（sim/save.js の SaveVersionError）と同じ考え方で、コードはサクセス側に持つ。
import { FORMAT, VERSION, READABLE } from './consts.js';
import { assertSuccess } from './check.js';

export class SuccessVersionError extends Error {
  constructor(schema) {
    super(schema > VERSION ? '新しい版のセーブです。アプリを更新してください' : `この版のセーブは使えません（版 ${schema}）`);
    this.name = 'SuccessVersionError'; this.schema = schema; this.newer = schema > VERSION;
  }
}
export function checkVersion(version) {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('セーブの版が不正です');
  if (!READABLE.includes(version)) throw new SuccessVersionError(version);
}
export const pack = (state) => structuredClone(assertSuccess(state));
export function unpack(data) {
  if (data?.format !== FORMAT) throw new Error('サクセスのセーブではありません');
  checkVersion(data.version);
  // 版7（続きもの hero.arc の前）は中身を変えずに版の数字だけ今の版として読む（受け取ったデータ・保存済みの枠は書き換えない）
  const state = structuredClone(data);
  if (state.version !== VERSION) { if (state.hero?.arc !== undefined) throw new Error('セーブの内容が壊れています'); state.version = VERSION; }
  return assertSuccess(state);
}
export const serialize = (state) => JSON.stringify(pack(state));
export const deserialize = (text) => unpack(JSON.parse(text));

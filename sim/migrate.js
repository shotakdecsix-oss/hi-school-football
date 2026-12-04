// セーブの移行。n→n+1 の変換だけを書く（連鎖は migrateState が順に通す）。
// 版 21 より前は移行しない（「使えません」）。保存のフリーズ後は、ここの関数を削除しない。
export const MIN_SCHEMA = 21;
export const MIGRATIONS = {
  // 版22: 主将・女性マネージャーの保存項目を足す。既定値は従来と同じ動き（主将なし・女性マネージャーなし）。
  21(s) {
    s.club.captain ??= null;
    s.club.fmgr ??= null;
    // 評価の見込みは版が変わると作り直す仕組み。保存の項目を足しただけなので、作り直さない。
    if (s.club.training?.ratingModel === 21) s.club.training.ratingModel = 22;
    s.meta.schemaVersion = 22;
    return s;
  }
};
export const readableSchema = (version, current) => Number.isSafeInteger(version) && version >= MIN_SCHEMA && version <= current;
export function migrateState(state, current) {
  let s = state;
  while (s.meta.schemaVersion < current) {
    const step = MIGRATIONS[s.meta.schemaVersion];
    if (!step) throw new Error(`版 ${s.meta.schemaVersion} からの移行がありません`);
    s = step(structuredClone(s));
  }
  return s;
}

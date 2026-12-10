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
  },
  // 版23（B55）: 女性マネージャーの人数 n を足す。版22の {day} は n=1 として読む（やる気・固定費とも従来と同じ動き）。
  22(s) {
    if (s.club.fmgr) s.club.fmgr = { day: s.club.fmgr.day, n: 1 };
    // 評価の見込みは版が変わると作り直す仕組み。保存の項目を足しただけなので、作り直さない。
    if (s.club.training?.ratingModel === 22) s.club.training.ratingModel = 23;
    s.meta.schemaVersion = 23;
    return s;
  },
  // 版24（自由なフォーメーション 段2）: 戦術プリセットに自校の配置 shape.pos を足せるようにする。版23には無い＝従来どおり陣形の名前（書き換えるものは無い）。
  23(s) {
    if (s.club.training?.ratingModel === 23) s.club.training.ratingModel = 24;
    s.meta.schemaVersion = 24;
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

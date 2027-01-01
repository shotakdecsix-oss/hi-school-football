// セーブの移行。n→n+1 の変換だけを書く（連鎖は migrateState が順に通す）。
// 版 21 より前は移行しない（「使えません」）。保存のフリーズ後は、ここの関数を削除しない。
import { TACTIC_STYLE_IDS } from '../data/tacticStyles.js';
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
  },
  // 版25（習熟度のスタイル別化。docs/design/cohesion-by-style.md の M2）: 浸透のキーを陣形名→6つのスタイルの id に。
  // 使用中の陣形の値を6つ全部に写す（移行直後の試合の fam が変わらない）。使っていない陣形の値は捨てる。
  24(s) {
    const c = s.club.cohesion;
    if (c?.fam) {
      const def = s.club.tactics?.find(t => t.id === s.club.lineup?.tactic)?.shape?.def || '4-4-2', cur = c.fam[def];
      c.fam = cur && Object.keys(cur).length ? Object.fromEntries(TACTIC_STYLE_IDS.map(id => [id, { ...cur }])) : {};
    }
    if (s.club.training?.ratingModel === 24) s.club.training.ratingModel = 25;
    s.meta.schemaVersion = 25;
    return s;
  },
  // 版26（B101 物語の目標の並行追跡）: club.coach.goal.extras を8件まで・各目標に任意の tier（難しさ1〜3）。書き換えるものは無い（版の番号だけ。
  // 版25以前のアプリが目標2件以上のセーブを開くと検査で止まるため、版で分ける）。足りない目標は読み込み後の syncCoach が足す。
  25(s) {
    if (s.club.training?.ratingModel === 25) s.club.training.ratingModel = 26;
    s.meta.schemaVersion = 26;
    return s;
  },
  // 版27（配置と役割 B-4。docs/design/shape-roles.md の B2′）: 戦術プリセットの自由な配置に役割 shape.roles = {番号: 役割} を足せるようにする。
  // 書き換えるものは無い（版26以前には無い＝役割なし）。版26以前のアプリが役割付きの配置を読むと役割を捨てるため、版で分ける。
  26(s) {
    if (s.club.training?.ratingModel === 26) s.club.training.ratingModel = 27;
    s.meta.schemaVersion = 27;
    return s;
  },
  // 版28（層3 L3-2。docs/design/zones-layer3.md）: 自由な配置（shape.pos）の戦術プリセットにも表 zones（番号は配置の順番）を持てるようにする。
  // 書き換えるものは無い（版27以前の配置には表が無い＝位置から自動）。版27以前のアプリが配置の表を読むと黙って捨てるため、版で分ける。
  27(s) {
    if (s.club.training?.ratingModel === 27) s.club.training.ratingModel = 28;
    s.meta.schemaVersion = 28;
    return s;
  },
  // 版29（B100 段2）: 学校の特別な背番号 club.aceNos（最大3つ）を足す。旧版は初期値 [10]（背番号・やる気は書き換えない）。
  28(s) {
    s.club.aceNos ??= [10];
    if (s.club.training?.ratingModel === 28) s.club.training.ratingModel = 29;
    s.meta.schemaVersion = 29;
    return s;
  },
  // 版30（B79 3話の続きもの）: club.arcs（進行中と終わった記録）を空で足す。続きものはスイッチで止めているので動きは従来と同じ。
  29(s) {
    s.club.arcs ??= { run: [], done: [] };
    if (s.club.training?.ratingModel === 29) s.club.training.ratingModel = 30;
    s.meta.schemaVersion = 30;
    return s;
  },
  // 版31（B100 段3）: 引退時の背番号と主将の記録 archive.retired（年度→{nos:{番号:人物}, captain}）を足す。旧版は記録なし（空）で読む。書き換え無し。
  30(s) {
    s.archive.retired ??= {};
    if (s.club.training?.ratingModel === 30) s.club.training.ratingModel = 31;
    s.meta.schemaVersion = 31;
    return s;
  },
  // 版32（控え9人）: 形は同じで控えの上限だけが広がる。足りない控えは読んだあとの baseSetup が足すので書き換え無し。
  31(s) {
    if (s.club.training?.ratingModel === 31) s.club.training.ratingModel = 32;
    s.meta.schemaVersion = 32;
    return s;
  },
  // 版33: 鍛錬期の重点・成長報告。旧セーブには記録を捏造せず、未選択として扱う。
  32(s) {
    if (s.club.training?.ratingModel === 32) s.club.training.ratingModel = 33;
    s.meta.schemaVersion = 33;
    return s;
  },
  // 版34: 招待杯の大会・順位・前年の優勝記録。旧セーブは記録なしのまま。
  33(s) {
    if (s.club.training?.ratingModel === 33) s.club.training.ratingModel = 34;
    s.meta.schemaVersion = 34;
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

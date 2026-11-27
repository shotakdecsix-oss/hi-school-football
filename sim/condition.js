// 調子（cond.form。-3〜+3 の7段階。中立 0）が試合の能力へ掛ける補正。段階が幅の全体に均等に対応する（中立=100%）。
// 旧は 0.03（97〜103%）。戻すときはここだけを 0.03 にする。
export const FORM_RANGE = 0.2; // 最良（+3）= 100%+20%、最悪（-3）= 100%-20% → 80〜120%
export const FORM_STEP = FORM_RANGE / 3;
export const formFactor = n => 1 + (Number.isFinite(n) ? n : 0) * FORM_STEP;
export const formPercent = n => Number.isFinite(n) ? Math.round(formFactor(n) * 100) : null;

// 日々の遷移（B案）: 目標 t（-3〜3 一様）へ半分ずつ近づく。0 から ±3 まで自然に動き、極端（±3）は約3.6%。
// 旧は trunc((2×調子+目標)/3)（0 へ強く戻り、普段は -1〜+1 だけ）。戻すときは FORM_TRANSITION='old'。
export const FORM_TRANSITION = 'b';
const roundSym = x => Math.sign(x) * Math.round(Math.abs(x)); // 0.5 は 0 から遠い側へ（左右対称）
export const nextForm = (form, target) => {
  const v = FORM_TRANSITION === 'old' ? Math.trunc((form * 2 + target) / 3) : roundSym((form + target) / 2);
  return Math.max(-3, Math.min(3, v)) || 0;
};
// 面談（調子 +2）の冷却: 同じ選手には日数が空くまで使えない（cond.meetUntil＝その日から使える日の前日まで。任意フィールド）
export const MEETING_COOLDOWN = 3;

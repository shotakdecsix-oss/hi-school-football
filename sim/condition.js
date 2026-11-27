// 調子（cond.form。-3〜+3 の7段階。中立 0）が試合の能力へ掛ける補正。段階が幅の全体に均等に対応する（中立=100%）。
// 旧は 0.03（97〜103%）。戻すときはここだけを 0.03 にする。
export const FORM_RANGE = 0.2; // 最良（+3）= 100%+20%、最悪（-3）= 100%-20% → 80〜120%
export const FORM_STEP = FORM_RANGE / 3;
export const formFactor = n => 1 + (Number.isFinite(n) ? n : 0) * FORM_STEP;
export const formPercent = n => Number.isFinite(n) ? Math.round(formFactor(n) * 100) : null;

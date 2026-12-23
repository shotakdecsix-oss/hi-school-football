// 蓄積疲労の表示を出すか。代表監督モードは蓄積疲労の仕組みが無い（常に0）ので、当面は隠す（B183。SHO 2026-12-23）。
// 切るのは代表の画面の起動（nationalApp.js）だけ。試合中の体力の表示は変えない。
export const fatigueShown = { on: true };

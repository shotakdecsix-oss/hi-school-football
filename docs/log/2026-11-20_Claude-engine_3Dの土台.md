# 2026-11-20 Claude（エンジン担当）: 3Dの土台

- 新規: `render/view3d.js`・`render/theme3d.js`・`render/vendor/`（three.min.js・README・entry）・`tools/viewer3d.html`。`engine/` は変更なし（結果は変わらない・golden 不変）。
- 見た目の設定（色・ユニフォーム・カメラ・画質）は `theme3d.js` に集めた。GPTが見た目を磨くときはここを触る。
- 実機確認の依頼: Fire HD 8 Plus・iPhone で `tools/viewer3d.html` を開き、右上のFPS表示（画質ごと）を読むかスクショを送ってもらう。
- 次: 実機のFPSを見て画質の既定・観客席・ピクセル比を決める → 演出（ゴール・ファウル）→ `ui/`・`sim/` との接続。

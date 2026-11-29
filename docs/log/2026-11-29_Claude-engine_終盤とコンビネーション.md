# 終盤の戦い方とエクストリームコンビネーション（2026-11-29）
## A（終盤の戦い方）
- tools/lategame.js（測定台）・data/lateGame.js（プリセット）・docs/design/late-game-presets.md（測定表・判定）・tools/test.js `lategame:`。入力だけ。ENGINE_VERSION・golden 不変。
- 合格ライン未達（クロージングはステイを上回れない／パワープレーが万能）。理由と提案は設計メモ。
## B（エクストリームコンビネーション）設計メモは別途
## 追加作業（終盤の戦い方のエンジン追加。ブランチ ai/claude-engine-lategame2）
- 入力 `tactics.late`（0/1/2）。`normTactics` が保持（1・2 のときだけ）、`tacParams` が `p.late`、match.js `pause`（再開の待ち +140tick・`N[I.WASTE]`・追加時間へ）、brain.js（`looseTouch` のブロック範囲・`planTeam` の長身CB前進）、geom.js `CL_*`/`PW_*`。ENGINE_VERSION 50・N_LEN +1・golden 更新・PWA 更新。省略時は v49 と同じ動き。
- 判定は docs/design/late-game-presets.md の末尾。クロージング +1.3pt・パワープレー +2.7pt で目標 +3 に届かず（ほか全項目は ✓）。

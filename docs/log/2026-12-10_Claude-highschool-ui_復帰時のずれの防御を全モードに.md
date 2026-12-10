# 作業メモ: 2026-12-10 Claude（高校UI） 復帰時のずれの防御をサクセスとJリーグにも

- 状態: 作業中
- 担当範囲（触るフォルダ・ファイル）: ui/bootCommon.js（新規）・ui/app.js・ui/successStart.js・ui/proStart.js・ui/successApp.js・ui/proApp.js・ui/game.css・ui/coach.css・game-sw.js
- ブランチ: ai/claude-viewport-guard-all-modes
- 目的: iPhone PWA で他アプリから復帰すると、サクセスでタップの範囲が下にずれる。#446 の防御（ui/viewportGuard.js）が高校モードからしか呼ばれていないので、3モード共通の起動処理にする。
- 変えたファイル:
- 確認したこと:
- 未解決・SHO への相談:
- 次にやる人への引き継ぎ:

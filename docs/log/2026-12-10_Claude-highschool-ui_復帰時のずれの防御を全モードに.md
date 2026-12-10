# 作業メモ: 2026-12-10 Claude（高校UI） 復帰時のずれの防御をサクセスとJリーグにも

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: ui/bootCommon.js（新規）・ui/app.js・ui/successStart.js・ui/proStart.js・ui/successApp.js・ui/proApp.js・ui/game.css・ui/coach.css・game-sw.js
- ブランチ: ai/claude-viewport-guard-all-modes
- 目的: iPhone PWA で他アプリから復帰すると、サクセスでタップの範囲が下にずれる。#446 の防御（ui/viewportGuard.js）が高校モードからしか呼ばれていないので、3モード共通の起動処理にする。
- 原因（追加で分かったこと）: サクセス・Jリーグは viewportGuard を呼んでいなかった。さらに、ページのスクロールを止める指定 `html:has(.shell, .match-screen)`（game.css）が、サクセス・Jリーグの全画面コンテナ `.sx` に効いておらず、試合画面以外ではページ自体がずれうる状態だった。
- 変えたファイル:
  - `ui/bootCommon.js`（新規）: 3モード共通の起動処理 `bootCommon()`＝診断 `installDiag` ＋防御 `installViewportGuard`。**新しいモードの入口はこれを呼ぶ。**
  - `ui/app.js`: 2つの呼び出しを `bootCommon()` に置き換え（高校の動きは同じ）。
  - `ui/successStart.js`・`ui/proStart.js`: 入口で `bootCommon` を読み込んで呼ぶ（失敗しても画面の読み込みは止めない）。
  - `ui/game.css`: スクロール止めの対象に `.sx` を追加。`.diag-info` の見た目を coach.css から移す（3モードで同じ）。
  - `ui/coach.css`: `.diag-info` を game.css へ移した跡のコメントだけ。
  - `ui/successApp.js`・`ui/proApp.js`: 設定画面が無いので、「セーブ」の画面の下に閉じた「診断情報」を置いた（中身は高校と同じ。「復帰時の表示位置」を含む）。
  - `game-sw.js`: refreshPwa で ASSETS・VERSION を更新。
  - `.sx` の高さはもともと `var(--app-h, 100dvh)`（success.css。Jリーグも `.sx pro`）。overscroll-behavior:none は game.css の html に既にあり、3モード共通。
- 確認したこと: `npm run test:quick` 全部通った（128件）／`node sim/test/run.js` PASS／`node sim/test/refreshPwa.js --check`／ヘッドレス Chrome（844×390・667×375）で高校・サクセス（?go=new）・Jリーグ（?go=new）の3つ: ページを80pxずらして visibilitychange・pageshow を発火→scrollY 0・--app-h＝innerHeight・診断に1件記録・例外なし。サクセス・Jリーグは html の overflow が hidden になったことも確認。通常画面の見た目は崩れなし。
- 未確認: 実機（iPhone の PWA）の復帰。
- 未解決・SHO への相談: 診断情報の置き場所は「セーブ」画面の下にした（サクセス・Jリーグに設定画面が無いため）。別の場所がよければ司令塔へ。
- 次にやる人への引き継ぎ: モードを足すときは入口で `bootCommon()` を呼び、全画面コンテナを `height: var(--app-h, 100dvh)` にし、game.css の `html:has(...)` に入れる。

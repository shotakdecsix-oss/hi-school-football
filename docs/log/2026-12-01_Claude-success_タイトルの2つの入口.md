# 作業メモ: 2026-12-01 Claude-success タイトル画面の2つの入口

- 状態: 作業中（本番未反映。SHO の判断待ち）
- 担当範囲: ui/app.js（タイトル部分のみ）、ui/game.css、docs/、game-sw.js（refreshPwa の自動更新分）
- ブランチ: ai/claude-title-modes
- 目的: game.html のタイトルに「高校監督」と「専属コーチ（サクセス）」の2枠（SHO 決定。この作業は Claude 担当）
- 変えたファイル: ui/app.js・ui/game.css・game-sw.js（自動更新分）・このメモ。試し用の起動（?trial=）は同じ表示
- 確認したこと:
  - `node sim/test/refreshPwa.js`・`node sim/test/run.js`・`npm run test:quick` 通過
  - 画面（横向き・縦向きのスクリーンショット、高校→サクセス→高校、続きから）: **未確認**（ヘッドレス Chromium の確認コマンドが実行権限で止められた）
  - 実機（ホーム画面のアプリ）: **未確認**
- 未解決・SHO への相談:
  1. success.html はオフライン保存の対象外。足すには sim/test/refreshPwa.js の一覧と、game-sw.js の fetch の条件（自動更新分の外。いまは game.html だけ返す）と sim/test/pwa.js の変更が要る（今回の変更可の範囲外）
  2. game.webmanifest の scope が ./game.html なので、ホーム画面のアプリから success.html は範囲外になる。別の画面枠で開き、保存が分かれる可能性（コードからの推定。実機未確認）
  3. 画面確認の実行許可
- 次にやる人への引き継ぎ: 判断後に画面確認 → 最新 main を取り込み refreshPwa → マージ → Vercel 確認 → 進行表の更新

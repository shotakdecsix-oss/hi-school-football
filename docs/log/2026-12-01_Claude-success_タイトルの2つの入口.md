# 作業メモ: 2026-12-01 Claude-success タイトル画面の2つの入口

- 状態: 完了（PR #192 を main にマージ。Vercel の状態は success。本番 URL の中身の直接確認は未実施）
- 担当範囲: ui/app.js（タイトル部分のみ）、ui/game.css、docs/、game-sw.js、game.webmanifest、sim/test/refreshPwa.js、sim/test/pwa.js（後ろ4つは SHO 許可 2026-12-01）
- ブランチ: ai/claude-title-modes（PR #192）
- 目的: game.html のタイトルに「高校監督」と「専属コーチ（サクセス）」の2枠。サクセスもオフラインで開けるようにする
- 変えたこと:
  - 2枠化。?trial= は今のまま。main（G1）の新しい文言を採用
  - success.html を保存対象に追加。SW は両ページと両方の試合 Worker に配信。更新の切り替えは両ページ合わせて1画面のときだけ
  - manifest は scope だけ ./game.html → ./（id・start_url は不変）。保存形式は無変更
- 確認したこと:
  - ヘッドレス Chromium: 844×390・667×375・1280×720・試し用・debug で横のはみ出しと重なりなし（debug は元からのリンク分で縦に少しスクロール）。縦向きは両ページとも「横向きにしてください」。画像は img_2026-12-01_title/
  - サーバー停止＋オフラインで: 高校 → サクセス → 開始〜ハイライト（3D）〜レポート → サクセスの続き → 高校の続きから。エラー・取得失敗なし
  - `node sim/test/refreshPwa.js`・`node sim/test/run.js`・`npm run test:quick`（CI）
- インストール済みアプリへの反映（公開資料から。実機は**未確認**）:
  - アプリの中身: 更新を受け取ったあと、設定の「保存して最新版に更新」か、全画面を閉じて開き直すと切り替わる。それまでは旧版
  - Android Chrome: scope の変更は自動で反映（起動時に確認、閉じた後に適用。1〜2日かかることがある） https://web.dev/articles/manifest-updates
  - iPhone: 追加済みアプリの manifest は更新されないとされる（第三者の資料） https://intercom.help/progressier/en/articles/8463795-what-fields-of-a-pwa-s-manifest-can-be-updated-after-installation ／ 範囲外の移動が別の画面枠になる場合は入れ直しが必要。ホーム画面アプリの保存は Safari と別（https://bugs.webkit.org/show_bug.cgi?id=181849）。消して入れ直す前に必ずセーブをファイルに書き出す
- 未解決: 実機（ホーム画面アプリ）の表示・行き来・オフライン・保存の引き継ぎは未確認

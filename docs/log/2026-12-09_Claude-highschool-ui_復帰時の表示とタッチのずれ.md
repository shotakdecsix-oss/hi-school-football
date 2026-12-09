# 作業メモ: 2026-12-09 Claude 高校UI 復帰時の表示とタッチのずれ

- 状態: 完了
- 担当範囲: ui/viewportGuard.js（新）・ui/diag.js・ui/app.js・ui/game.css・ui/matches.css・ui/success.css（高さの変数だけ）・docs
- ブランチ: ai/Claude-復帰ずれ修正
- 目的: iPhone の PWA（横向き）で他アプリから復帰すると、画面全体が下にずれ、上スワイプで見た目が直ってもタッチ位置が下にずれたままになる不具合の防御。
- 原因の見立て（実機未確認）: iOS の復帰時にページ（html/body）のスクロール位置・表示域（visualViewport）のずれが残り、100dvh の高さと、ヒットテストの座標がずれる。固定高さの画面でページ自体がスクロールできることが土台。
- 変えたこと: 復帰・pageshow・focus・orientationchange・resize でスクロールを 0,0 に戻し --app-h（innerHeight）を入れ直す／ホーム・試合ではページのスクロールを止める（overflow:hidden・overscroll-behavior:none）／0.25秒後にずれが残れば body を1フレーム外して配置を作り直す／診断情報に復帰時の sy・top・ih・vh・bh を記録。
- 変えたファイル: 上記
- 確認したこと: npm run test:quick 通過／node sim/test/run.js PASS（初回は試験中に ui を編集した影響で1度失敗、再実行で PASS）／refreshPwa で game-sw.js 更新／ヘッドレス Chrome（844×390・667×375）でページを80pxスクロールして visibilitychange・pageshow を発火→scrollY 0・body上端0・--app-h=innerHeight に戻り、診断に記録、例外なし。実機の iOS PWA 復帰は未確認。
- 未解決・SHO への相談: 実機の復帰は再現できない。Safari（ブラウザ）で開いたときにも出るか SHO に確認。
- 次にやる人への引き継ぎ: 直らなければ診断情報の「復帰時の表示位置」の数字を控える。

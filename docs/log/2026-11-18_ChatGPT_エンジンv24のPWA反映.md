# 作業メモ: 2026-11-18 ChatGPT エンジンv24のPWA反映

- 状態: 完了
- ブランチ: ai/chatgpt-engine24-pwa
- 担当範囲: game-sw.js、ui/deployInfo.js、作業メモ
- 発見: mainの93166d7でv24が本番サーバーに配信されたが、SW識別子が前版d3c6dabb4b68e061のまま。保存済みPWAへ更新が届かない状態だった。
- 対応: 配布資産を再計算し、識別子989cd78875a9dfbfと更新時刻2026-11-18 16:39 JSTへ更新。通常PRを通して本番へ反映する。
- 検証: node sim/test/refreshPwa.js --check、node sim/test/pwa.js、git diff --checkが成功。エンジン自体への変更なし。
- 利用者の更新: 設定の「更新を確認」→「保存して最新版に更新」。旧版試合の結果サマリは保持する。

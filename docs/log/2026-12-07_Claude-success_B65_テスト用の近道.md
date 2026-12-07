# 作業メモ: 2026-12-07 Claude-success B65 テスト用の近道（?debug=nt）

- 状態: 完了
- 担当範囲: ui/successApp.js・ui/successDebug.js（新）・sim/success/debugNt.js（新）・sim/success/store.js・sim/test
- ブランチ: ai/claude-success-b65-debug-nt
- 目的: 選手を育てずに日本代表の招集・大会を試せるようにする
- 変えたファイル: sim/success/debugNt.js（新）・ui/successDebug.js（新）・ui/successApp.js・sim/success/store.js（DB名の引数）・sim/test/successDebugNt.js（新）・sim/test/run.js・game-sw.js
- 使い方: success.html?debug=nt →「テスト用（代表）」→ 通常のセーブを複製 → 能力 / 次の窓の週 / 次のオフ / 招集を強制
- セーブ: 確認ダイアログではなく別の枠（IndexedDB hsf-success-debug）。パネル操作後の普通の進行・自動保存まで通常のセーブに触れないため
- 確認: node sim/test/refreshPwa.js のあと node sim/test/run.js（成功）・npm run test:quick（成功）・手元の Chromium で通し（通常は出ない・複製・強制→試合前2種・通常のセーブ不変・例外なし。画面は未撮影）。実機は未確認。Actions は枠切れ
- 未解決: なし
- 引き継ぎ: 進める間は簡易の結果（check 'debug'・events 空）

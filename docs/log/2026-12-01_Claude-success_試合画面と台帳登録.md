# 作業メモ: 2026-12-01 Claude-success 試合画面まとめ（B25・B27・B28・B30）と台帳登録

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/、ui/success*、success.html、ui/ の試合画面（共用に必要な最小限）、render/ は目印の新規ファイルと呼び出しの最小限、sim/test/、game-sw.js（refreshPwa）
- ブランチ: ai/claude-success-ledger（台帳）、ai/claude-success-matchview（実装）
- 目的: バックログ B1〜B30 の台帳登録と、サクセスの試合画面4件
- 並行: 3Dモーション担当が render/ を変更中（PR #195）。render/view3d.js の変更は最小にする
- 前提の確認: PR #188・#192 は main に入っている
- 変えたファイル: `ui/matchView.js`（新規・両モード共用）、`ui/matches.js`（部品を移して読み込むだけ）、`ui/match3d.js`（`hero` の受け渡し）、`ui/successMatch.js`・`successHighlight.js`・`success.css`、`render/heromark.js`（新規）、`render/view3d.js`（呼び出し5行）、`sim/test/success.js`・`refreshPwa.js`、`game-sw.js`、docs/。engine/・data/・sim/ 本体・保存形式は無変更
- サクセス側の動きの変化: 試合画面の既定が画面最大。得点の全画面表示、ゴールのリプレイ中は停止、空きタップで操作を隠す。主人公への自動の「選択」（輪と目線カメラの固定）はやめ、光の柱にした。途中出場の時刻はハイライトでも飛び越さない。速度の選択肢は従来のまま
- 確認したこと:
  - `node sim/test/run.js` 合格・`npm run test:quick` 95件合格（このあと直したリプレイ停止・通知の順番・光の濃さは PR の CI で確認）
  - ヘッドレス Chromium 844×390: 高校モード（2D・3D、最大・通常）は前後で同じ表示。サクセスは通常・最大・メニュー・実況・2D・光の柱・途中出場の通知（観戦／ハイライト）・レポートへの移動。ページのエラーなし
  - 画像: [前後](img_2026-12-01_success_match/before_after.jpg) ／ [サクセスの各状態](img_2026-12-01_success_match/success_states.jpg) ／ [光の柱と通知](img_2026-12-01_success_match/mark_entry.jpg)（2枚目の通知は重なりを直す前）
- B25 の確認（コード。実機は未確認）: #192 で `scope` は `./`、`success.html` はオフライン保存の対象。残る点は (a) `success.html` に `<link rel="manifest">` が無い (b) 追加済みアプリの manifest 更新は端末まかせ（iPhone は入れ直しが必要な可能性） (c) ブラウザのタブで開くと、ページ移動で全画面が解ける
  - 選択肢 A（推奨）: `success.html` に `<link rel="manifest" href="game.webmanifest">` を1行足す。B: 現状のまま、入れ直しで様子を見る。C: タイトルのボタンで全画面を要求する（ブラウザのタブ向け。iPhone の Safari は効かない可能性）
- 未解決・SHO への相談:
  - 実機（未確認）: ① ホーム画面のアプリから高校→サクセス→高校で URL バーが出ないか ② 出るなら、削除前にセーブを書き出してから入れ直して再確認 ③ ⛶ で全画面になるか ④ 光の柱の見え方と3Dの重さ ⑤ 途中出場の通知 ⑥ 横向きで上下のボタンが押せるか
  - 中継カメラでは、主人公が画面外のとき光の柱も見えない
- 次にやる人への引き継ぎ: 試合画面の部品を直すときは `ui/matchView.js`（両モードに効く）

# 作業メモ: 2026-12-02 Claude-success 試合スタッツと manifest（B25・B30）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: success.html、ui/success*、ui/matchView.js・matchStats.js・matches.js（共用の最小限）、sim/test/、docs/、game-sw.js（refreshPwa）。render/・engine/・data/・sim/ 本体・保存形式は触らない
- ブランチ: ai/claude-success-matchstats
- 目的: B25（SHO決定: 選択肢A）と、サクセスの試合画面の試合スタッツ（交代・指示は付けない）
- 並行: 3Dモーション担当が render/ を変更中（PR #198）。マージ直前に main を取り込み refreshPwa をやり直す
- 前提の確認: PR #200 は main に入っている
- 変えたファイル: `success.html`（manifest の1行）、`ui/successMatch.js`・`successWorker.js`、`ui/matchView.js`（`StatsMenuButton` を追加）、`ui/matches.js`（その部品を使うだけ）、`ui/matchStats.js`（チーム切り替えの前置き語 `sides` を指定できるように。既定は従来どおり）、`sim/test/success.js`、`game-sw.js`、docs/
- 内容: 画面最大のメニュー「📊 スタッツ」（試合は止めない）、通常表示の「実況／スタッツ」タブ、終了後の「試合後データ」（チーム比較・選手別・ヒートマップ）。集計は保存しないので、試合画面を出たあと（レポート・スキップ）では見られない
- 確認したこと:
  - `node sim/test/refreshPwa.js`・`node sim/test/run.js` 合格。`npm run test:quick` 95件合格
  - ヘッドレス Chromium 844×390（サクセス）: メニュー、スタッツを開いたまま進行、ヒートマップ、通常表示のタブ、終了後の試合後データ（両チーム）、レポートへの移動。ページのエラーなし。[画像](img_2026-12-02_success_stats/screens.jpg)
  - 高校モード: `game.html` が例外なく開くことだけ確認。試合画面は画面では未確認（ボタンを部品にしただけ）
- 未解決・SHO への相談:
  - 実機（未確認）: ① ホーム画面のアプリから高校→サクセス→高校で URL バーが出ないか（出るなら、セーブを書き出してから入れ直して再確認） ② サクセスの観戦で ☰→📊 スタッツ、もう一度押すと閉じるか ③ 終了後の「試合後データ」
  - 決定（SHO 2026-12-02）: スタッツは試合画面の中だけのまま。レポート画面・スキップした試合では出さない。実機で不便なら見直す（出すには保存形式の変更か再計算が要る）
- 次にやる人への引き継ぎ: スタッツの部品は `ui/matchStats.js`（両モードに効く）

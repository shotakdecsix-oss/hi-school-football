# 作業メモ: 2026-12-01 Claude-engine CI（レビュー No.4）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: .github/workflows/test.yml、このメモ
- ブランチ: ai/claude-engine-ci
- 目的: PR で npm run test:quick と node sim/test/run.js を自動で回す
- 変えたファイル: .github/workflows/test.yml
- 確認したこと:
  - 作業環境（2コア・Node 22）で順に実行: sim 612秒・quick 780秒、どちらも成功
  - PR #187 の Actions: 成功、所要 17分23秒（2026-12-01）
  - 赤の確認: わざと例外を足したコミットで失敗（6秒）。戻して反映（戻すコミットは [skip ci]。中身は成功した版と同じ）
- 回せる回数: GitHub Free の非公開リポジトリは Linux 月 2,000分の枠。1回 約18分 → 月 約110回（同じ PR への追加 push も1回。文書だけの変更は 0）。支払いの上限が 0 ドルのままかは SHO が設定画面で確認（超えたら課金でなく停止になる）
- 未解決・SHO への相談:
  - ヘッドレス Chrome の通し（新規開始→7日→試合→保存→再開）: 所要時間は未計測（作業環境の権限の自動判定で、ローカルのサーバーを立てて実行する手順が拒否された）。提案: PR の自動テストには入れず、手動で起動する別の workflow（workflow_dispatch）にして、最初の1回で時間を測る
- 次にやる人への引き継ぎ:

## 追記（2026-12-02）：軽くする条件と Chrome の通し試験

- 上限 30分→45分。同じブランチの古い実行の取り消し（`concurrency` の `cancel-in-progress`）は設定済み。
- 変更ファイル（マージ結果と base の差）が `ui/`・`sim/`・`docs/`・直下の md・`game/success/index.html`・`game-sw.js`・`game.webmanifest` だけなら `npm run test:quick` を省き、`node sim/test/run.js` だけ回す。一覧に無いファイルが1つでもある・差が取れないときは両方回す。
- 依頼は「engine/ と data/ の変更がなければ省く」だが、`render/` と `tools/` も quick が検査するので重い側にした。
- 所要時間（全部回す）: #187 17分23秒、#197・#199 24分53秒。省いた場合は #201 で 9分05秒。
- Chrome の通し試験: Actions の `browser` を手動で起動（`tools/browserflow.mjs`）。`game.html` が例外なく開くことと、`sim/test/flow.html` で新規開始→7日→試合→保存→再読込→1日進行。画面のボタン操作はしない。保存はテスト専用DB。
- 初回（main 95521e2、手動起動）: 成功、23秒。

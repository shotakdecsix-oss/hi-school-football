# 作業メモ: 2026-12-16 Claude-feature UIレビュー用ページ（高校モード）

- 状態: 完了（残りの撮影は別PR）
- 担当範囲（触るフォルダ・ファイル）: review/（新規）・tools/reviewshots.mjs（新規）・vercel.json（新規）・docs/。engine/・保存形式・game-sw.js は触らない
- ブランチ: ai/claude-ui-review-page
- 目的: SHO が画面ごとにレビューを書くためのページ（/review/high）と、全画面スクショの撮影手順
- 変えたファイル: review/high.html・review/modes/high.js・review/screens/high/（68枚）・tools/reviewshots.mjs・vercel.json・docs/
- 確認したこと: ローカルで入力の保持・コピー。Vercel プレビューで /review/high が 200。GitHub Actions は課金設定で起動せず（コードの失敗ではない）。手元で sim・quick を実行
- 未解決: 撮れなかった7件（ホームのヘルプ・選手の個別の詳細・行動の視察勧誘〔ボタンが disabled〕・練習の今日だけ休養〔disabled〕・試合中の☰が押せる状態にならない・試合後の終了ボタン同様・年度末）。原因は review/screens/high/_撮影結果.json。別PRで直す
- 次にやる人への引き継ぎ: 他モードは review/modes/<モード>.js に画面一覧を足し、review/<モード>.html を high.html と同じ形で作る

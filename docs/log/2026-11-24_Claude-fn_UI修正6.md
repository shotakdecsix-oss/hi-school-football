# 作業メモ: 2026-11-24 Claude（機能代行） 追E・追F（見方の集約・練習相手の多様化）

- 状態: 完了
- 担当範囲: `ui/`、`sim/coach.js`（自動の練習試合の相手の選び方）、`sim/test/`、`docs/指摘台帳.md`。`engine/` と保存形式は変えていない。
- 目的: E「選手のアイコンと調子の見方」が各所に出すぎる→設定へ集約。F 練習試合が毎回同じ相手。1件ごとに本番へ。
- 変えたファイル: E（#73）`ui/playerLabel.js`（`LabelHelpLink`＝小さな「?」、`PlayerLabelLegend`＝折りたたみをやめた本体）・`ui/app.js`（設定ダイアログに本体を1つ置き、`open-label-help` を受けて設定を開く）・各画面（スタメン・選手一覧/詳細・交代・負傷交代・試合後・体調・ライブゾーン・相手情報・部・年次報告・誕生日・成長ポップアップ）は「?」だけ・スタメンの調子の説明文を削除・`sim/test/labelHelp.html`（新規）ほか。F `sim/coach.js`（`practiceOpponent`）・`sim/test/coach.js`。
- 原因（F）: 自動の練習試合の予約が「自校との強さの差が最も小さい1校」を毎回選んでいた。
- 確認したこと: E 667×375・844×390・1280×800 で「?」→設定が開き、略称・調子・特性15件が読める（`node sim/test/captureHandoff.js labelHelp`）。`handoffScreens`・`traitLines`・`subLayout`・`opponentInfo`・`engineHandoff` の画面試験も通過。F 週1で1年回すと30試合・13校・強さ 4.4〜7.1（自校 4.9）、直近4回に被りなし、同じ状態なら同じ相手。
- 未解決・SHO への相談: ①手動の練習試合（試合準備から始めるもの）の「練習相手（仮）」は、能力が自校±0.5の固定の強さで、相手の校名もない。強さの幅を持たせる・相手を選ぶ機能は別件。②エンジン v41 由来の既知の失敗4試験（v39Handoff・v40Handoff・injuryManual・finance）は main のまま。
- 次にやる人への引き継ぎ: 見方を増やすときは `PlayerLabelLegend`（設定の1か所）に足し、各画面には「?」だけ置く。練習相手の候補数・避ける回数は `PRACTICE_POOL`・`PRACTICE_RECENT`。

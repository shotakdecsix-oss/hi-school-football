# 作業メモ: 2026-12-19 Claude-engine 試合のレベル感の調査

- 状態: 完了
- 担当範囲: tools/（新規 levelfeel.mjs）・docs/design/（新規 試合のレベル感.md）・docs/log/。engine/ は読み取りだけ
- ブランチ: ai/claude-engine-levelfeel
- 目的: 水準ごとの試合の質（速さ・精度・テンポ）を測り、能力が効く経路と現実とのずれを出し、絶対的な水準の効きを足す案を作る
- 変えたファイル: tools/levelfeel.mjs、docs/design/試合のレベル感.md、docs/log/data/levelfeel_run.md・levelfeel_phys.md
- 確認したこと: `node tools/levelfeel.mjs phys`、`node tools/levelfeel.mjs run 60 8000`（6水準×60試合、固まり 0）。現実の目安は premierleague.com・CIES・FIFA 試合レポート・中西ほか 2021 から。`npm test`・`sim/test/run.js` は未実行（docs・tools のみ）。CI の状態は PR 参照
- 未解決・SHO への相談: 案の段1（速さ）を試作してよいか。J 水準の置き方（生成名簿の分布）。高校のパス成功率・最高速度の出典
- 次にやる人への引き継ぎ: 使い方は tools/levelfeel.mjs の冒頭。案は docs/design/試合のレベル感.md の 4章。engine/ の実装は別チャット（SHO の承認後）

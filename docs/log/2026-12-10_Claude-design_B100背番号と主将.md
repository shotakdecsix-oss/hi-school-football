# 作業メモ: 2026-12-10 Claude-design B100 背番号と主将の設計

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/ のみ（docs/design/B100_背番号と主将.md・進行表・本メモ）
- ブランチ: ai/claude-b100-design
- 目的: 背番号の一覧管理・エース番号・主将の重要性の現状調査と設計案（コードは変えない）
- 変えたファイル: docs/design/B100_背番号と主将.md（新規）・docs/進行表.md・本メモ
- 確認したこと: sim/players.js・captain.js・playerMood.js・yearEvents.js・seasonTransition.js・honors.js、ui/players.js・yearEvent.js・honors.js を読んで現状を記載。engine/ に captain の語なし（grep）。効果の数値は見込み（未測定）
- 未解決・SHO への相談: 設計書 §6 の5点
- 次にやる人への引き継ぎ: 段1（背番号タブ）は §6 の4が決まれば着手可。保存形式は不変

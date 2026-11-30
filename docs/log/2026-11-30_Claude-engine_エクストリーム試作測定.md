# 作業メモ: 2026-11-30 Claude-engine エクストリームコンビネーション試作測定

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/（main）。試作は engine/・tools/（ブランチのみ）
- ブランチ: 試作 `ai/claude-engine-extreme-proto`（マージしない）／記録 `ai/claude-engine-extreme-proto-docs`
- 目的: 窓の量・効きと勝ち点率の関係、窓がチャンスになるかを測る
- 変えたファイル: main へは docs/design/extreme-combination.md（追補5）とこのメモだけ。試作ブランチに engine/xproto.js・tools/xproto.js（新規）、engine/match.js・brain.js・decide.js
- 確認したこと:
  - 試作コードで `npm test` 全通過（golden 不変）。効き0の窓は試合結果が一致、効きありの保存→復元も一致
  - 測定 `node tools/xproto.js <試合数> <能力差> '<JSON>'`（種 8000〜）。結果は追補5の表
- 未解決・SHO への相談: 追補5 §6 の3問
- 次にやる人への引き継ぎ: 決定後、推定した回数で実測し直す。S を採るなら3Dで見た目を確認する。ENGINE_VERSION・golden・保存形式は未変更

# 作業メモ: 2026-11-30 Claude-engine エクストリーム試作の見た目確認

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/（main）。試作は engine/・tools/（ブランチのみ）
- ブランチ: 試作 `ai/claude-engine-extreme-proto`（マージしない）／記録 `ai/claude-engine-extreme-look-docs`
- 目的: パスが体を抜けない見せ方、実機確認の画面、Cの到達率、3回の勝ち点率
- 変えたファイル: main へは docs/design/extreme-combination.md（追補6）とこのメモだけ。試作ブランチは engine/xproto.js・brain.js・decide.js・tools/xbody.js（新規）・tools/viewer3d.html
- 確認したこと:
  - 試作ブランチで効き0の窓は試合結果が一致、効きありの保存→復元も一致。`npm test` 全通過（golden 不変）
  - `node tools/xbody.js`（抜けの頻度）、`node tools/xproto.js`（勝ち点率・到達率）。ヘッドレスで確認画面の表示とエラーなし
- 未解決・SHO への相談: 追補6 §7
- 次にやる人への引き継ぎ: SHOの確認後に回数・秒数を確定。ENGINE_VERSION・golden・保存形式は未変更

# 作業メモ: 2026-11-23 Claude-success サクセスモード設計書

- 状態: 完了（設計書の追加のみ。実装は未着手）
- 担当範囲（触るフォルダ・ファイル）: `docs/` のみ。`engine/`・`sim/`・`ui/`・`data/` は触っていない
- ブランチ: `ai/claude-success-mode`
- 目的: SHO の依頼（サクセスモードの設計）。専属コーチ型のサクセスモードの設計を、SHO の決定とともに記録する
- 変えたファイル: `docs/サクセスモード設計.md`（新規）、このメモ
- 確認したこと: 既存コード（`sim/careers.js`・`sim/training.js`・`sim/friendly.js`・`data/destinations.js`）を読んで流用範囲を確認した。`engine/cue.js`・`data/cues.js` は未読（発動判定に使えるキューの種類は「未確認」）。コードの変更は無いので `npm test` は省略
- 未解決・SHO への相談: 場面IDの一覧・要求プレーの一覧・各数値（設計書の8章）。実装（段階1）の着手の合図
- 次にやる人への引き継ぎ: 実装は `sim/success/`（新規）で始める。`sim/` の新しいファイルは担当表では ChatGPT 担当だが、サクセスモードは SHO が Claude に割り当てた（2026-11-22 の依頼）。同じ範囲を別のAIが始めるときは SHO に知らせる。設計の正本は `docs/サクセスモード設計.md`（Claude の Project の同名資料は写し）

# 作業メモ: 2026-12-10 Claude-design 層3 局面ごとのゾーン編集と雛形の設計

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/ だけ（docs/design/zones-layer3.md・docs/進行表.md・このメモ）
- ブランチ: ai/claude-zones-layer3-design
- 目的: 配置（shape）の上で6局面のゾーンを編集する流れ（層3）と雛形の設計。コードは変えない
- 変えたファイル: docs/design/zones-layer3.md（新規）・docs/進行表.md（行の追加）・このメモ
- 確認したこと: コードを読んだ（engine/match.js initZones・zoneChange・setZones、engine/zones.js、data/shape.js、data/roles.js、sim/friendly.js、sim/matchSession.js、ui/tactics.js、ui/liveZones.js、ui/shapeEditor.js、tools/test.js の shape の試験）。雛形の試算は /tmp の使い捨てスクリプトで genZones を呼んだだけ（コミットなし）。テストは docs だけなので実行していない
- 未解決・SHO への相談: 設計メモ §7 の Q1〜Q5（保存の版上げは承認が要る）
- 次にやる人への引き継ぎ: L3-1（エンジン。雛形の純関数・結果不変）から。L3-2 は B-4 のあと（同じファイルを触る）

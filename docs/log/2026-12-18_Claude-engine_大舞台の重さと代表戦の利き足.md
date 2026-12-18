# 作業メモ: 2026-12-18 Claude-engine 大舞台の重さと代表戦の利き足

- 状態: 作業中
- 担当範囲: sim/national/match.js、ui/nationalPlay.js、tools/natImp.js（新）、sim/test/nationalImpFoot.js（新）。engine/ は触らない（入力 importance・foot は v38・E3 で受け口済み）
- ブランチ: ai/claude-engine-bigstage-curve-national
- 目的: (a) 代表戦に試合の重さ importance を渡して「大舞台に強い」を効かせる（控えめ）。(b) 戦術未設定の代表戦に利き足を入れて「カーブ」を効かせる。(c) 入力が無ければ従来と同じ（golden 不変）。
- 変えたファイル: 上記
- 確認したこと: 測定・テストは作業中（結果は報告に書く）
- 未解決・SHO への相談: 重さの定義（選択肢は報告）、承認後に PWA 更新
- 次にやる人への引き継ぎ: SHO 承認前にマージしない

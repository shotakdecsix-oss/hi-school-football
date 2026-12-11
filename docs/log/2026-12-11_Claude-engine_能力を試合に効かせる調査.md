# 作業メモ: 2026-12-11 Claude-engine 能力を試合に効かせる（調査と設計）

- 状態: 完了（PR #528）
- 担当範囲（触るフォルダ・ファイル）: docs/design/ability-use.md（新規）・tools/sens.js（--single を追加）・tools/rolecon.js（新規）・docs/進行表.md。engine/ は変更しない
- ブランチ: ai/claude-ability-use
- 目的: 能力32個の使われ方・単独の効き・役割別の効きを測り、STR などほとんど効いていない能力を試合につなぐ設計案を出す
- 変えたファイル: docs/design/ability-use.md（新規）・tools/sens.js（`--single`: 能力32個を1つずつ回帰。勝ち点差の回帰も表示）・tools/rolecon.js（新規: 1人だけ能力を上げた対比）・docs/進行表.md・この作業メモ
- 確認したこと（実行したコマンドと結果。実行できなかったものは「未確認」）: `node tools/sens.js --single --n 1600 --d 6`（約55分。Σβ 0.788。結果は設計書 §3）・`node tools/rolecon.js 120 能力 8 役割` を7件（設計書 §4）・`npm test`（フル）
- 未解決・SHO への相談: 設計書 §14 の5つ。WRK の逆向きの原因は未確認
- 次にやる人への引き継ぎ: SHO の選択後、段1（WRK）から。rolecon.js は個人の数字にクロス本数・key を足すとよい（今回は出していない）

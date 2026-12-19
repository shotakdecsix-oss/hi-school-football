# 作業メモ: 2026-12-19 Claude-engine 実能力を f1 で上げる案Bの測定

- 状態: 完了
- 担当範囲: tools/（新規 f1real.mjs）・docs/design/（新規 能力の表示尺度_実能力の測定.md）・docs/log/。engine/・data/・sim/・ui/ は読み取りだけ
- ブランチ: ai/claude-engine-f1real
- 目的: 全能力を f1 で変換した入力で試合を回し、何がどれだけ変わるかを数字で出す（案A 表示だけ／案B 実能力 の判断材料）
- 変えたファイル: tools/f1real.mjs、docs/design/能力の表示尺度_実能力の測定.md、docs/log/data/f1real_*.md（生の測定出力）
- 確認したこと: node tools/f1real.mjs roster／physics／match 100／calib（水準10・11.5・14、C=0.6 ほか）を実行。結果は docs/design/能力の表示尺度_実能力の測定.md。npm test・sim/test/run.js は未実行（docs・tools のみ）。CI は未確認（課金で動かない）。
- 未解決・SHO への相談: 案A／案B の決定。Tier の定義（repo に無い）。確認用の種は未実施。
- 次にやる人への引き継ぎ: `node tools/f1real.mjs` の使い方は冒頭コメント。測定出力は docs/log/data/

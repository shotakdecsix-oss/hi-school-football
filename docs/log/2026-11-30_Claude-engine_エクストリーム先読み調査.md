# 作業メモ: 2026-11-30 Claude-engine エクストリーム再設計の実現性調査（俯瞰＋先読み）

- 状態: 完了（調査。本実装は SHO の判断待ち）
- 担当範囲（触るフォルダ・ファイル）: 試作は engine/decide.js・engine/match.js・tools/（ブランチのみ）。main は docs のみ
- ブランチ: ai/claude-engine-extreme-read（試作。main に入れない）
- 目的: 攻撃側が俯瞰と先読みで手順を共有すると、守備を変えずにシュートまで崩せるかを調べる
- 変えたファイル: decide.js・match.js（m.plan のフック）、tools/xread.js、tools/xaudit.js、docs/design/extreme-combination.md（追補7）
- 確認したこと（実行したコマンドと結果。実行できなかったものは「未確認」）:
  - `node tools/xread.js 20 0 9000 --per 10`・`node tools/xread.js 20 2 9000 --per 10`: T は到達率が通常の4.6倍（差0）・6.7倍（差−2）。詳細は追補7
  - `XB=4 XK=8 node tools/xread.js 20 0 9000 --per 10 --axes T`: 見つかる割合21.5%・中央1.2秒
  - `node tools/xaudit.js 40 8000`: 通常プレーの件数（追補7の7）
  - main との一致 20/20、`npm test` 全通過
  - 未確認: 実機の計算時間、勝敗への影響、画面での見た目
- 未解決・SHO への相談: 本実装に進むか、案（C/T/T＋C）、回数と発動の条件
- 次にやる人への引き継ぎ: 走り込み役に wrkK 等を掛ける。xread.js の XL（読み直し版）は未完成。画面や条件・演出は未着手

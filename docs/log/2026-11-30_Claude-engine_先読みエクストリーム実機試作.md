# 作業メモ: 2026-11-30 Claude-engine 先読み版エクストリームの実機試作

- 状態: 完了（試作。SHO の実機確認待ち）
- 担当範囲（触るフォルダ・ファイル）: tools/x*、engine の試作フック（ブランチのみ）。main は docs のみ
- ブランチ: ai/claude-engine-extreme-read
- 目的: パス2本以上の条件で測り直し、スマホで見られるプレビューを作る
- 変えたファイル: tools/xcore.js・xinput.js・xworker.js・xcases.js・xwatch.html・xread.js、engine/brain.js（morale の export のみ）
- 確認したこと（実行したコマンドと結果。実行できなかったものは「未確認」）:
  - `node tools/xread.js 20 0 9000 --per 10`・差2も同じ: 追補8の表
  - `XB=8 XK=16 node tools/xread.js 10 0 9000 --per 10`: 見つかる割合11%
  - 手順なし・中身が空の手順で main と一致 20/20
  - 例10件と連続3回の発動の再現（Node）、ヘッドレス Chrome で画面操作（エラーなし）
  - 未確認: 実機の表示と探索時間、今回の変更後の `npm test`
- 未解決・SHO への相談: パス2本以上で頻度が下がった点の扱い、保存方式（追補8の5）
- 次にやる人への引き継ぎ: 本実装前に npm test。カットされるパスの内訳調査は別作業

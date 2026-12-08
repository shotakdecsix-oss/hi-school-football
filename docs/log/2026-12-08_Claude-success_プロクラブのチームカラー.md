# 作業メモ: 2026-12-08 Claude-success プロクラブのチームカラー

- 状態: 完了
- 担当範囲: data・sim/success・ui（サクセス）・sim/test・docs/指摘台帳.md
- ブランチ: ai/claude-success-club-colors
- 目的: サクセスのプロクラブのユニフォーム・色の印を現実のチームカラーにする（色だけ。B39 の置き換え対象）
- 変えたファイル: data/clubColors.js・sim/success/kits.js・ui/clubMark.js（新規）、sim/success/match.js・camp.js、ui/successWeek.js・successTeam.js・success.css、sim/test、指摘台帳、game-sw.js
- 確認したこと: npm run test:quick 通過。node sim/test/run.js 最後の PASS まで通過。固定の種（4242・4節）で試合の入力・結果・保存が変更前と一致。main（#393 まで）に載せ直したあとは、サクセス関連の試験と PWA の検査だけ再実行して通過。画面（2D/3D・順位表）は未確認
- 未解決・SHO への相談: アウェーの色は全クラブ未確認。ホームの未確認は data/clubColors.js の CLUB_UNVERIFIED。縦じま（ガンバ大阪・FC東京・札幌）を入れるか。暗い色は試合中、既存の補正（kits.js shirtTone）で明るく見える
- 次にやる人への引き継ぎ: 色は data/clubColors.js だけで差し替えられる

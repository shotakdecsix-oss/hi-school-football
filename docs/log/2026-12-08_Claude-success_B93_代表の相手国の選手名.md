# 作業メモ: 2026-12-08 Claude-success B93 代表の相手国の選手名

- 状態: 完了
- 担当範囲: sim/success/（ntMatch・ntCup・rng・新規 ntNames）、data/nation-names.js（新規）、sim/test/、docs/指摘台帳.md、game-sw.js
- ブランチ: ai/claude-success-nt-foreign-names
- 目的: 代表戦の相手国の選手名が日本人名になる不具合の修正（表示名だけ差し替え）
- 変えたファイル: data/nation-names.js（新規）、sim/success/ntNames.js（新規）、sim/success/ntMatch.js・ntCup.js・rng.js、sim/test/ntNames.js（新規）・run.js、docs/指摘台帳.md、game-sw.js
- 確認したこと: 固定の種 11〜13（親善6・大会3試合）で、名前以外の入力・出来事・採点・結果と日本側の名前が変更前と一致。親善1試合で名札・実況・得点表示にカタカナ名。npm run test:quick・node sim/test/run.js・refreshPwa 成功。画面（実機）は未確認
- 未解決・SHO への相談: 表記の形（韓国・北朝鮮・中国・ベトナムは「姓 名」、他は姓だけ）。名前は語幹と語尾の組み合わせで作るため、実在の姓と重ならないことは機械的には保証できない
- 次にやる人への引き継ぎ: 相手の名簿と試合の記録は保存されないので、保存の移行は不要。外国のチームが日本人名になる他の場所は、コード検索では見つからなかった

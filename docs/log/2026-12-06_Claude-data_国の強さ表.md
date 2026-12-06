# 作業メモ: 2026-12-06 Claude-data 国の強さ表（B65 N-2 用）

- 状態: 完了
- 担当範囲: data/nations.js（新規）、sim/test/nations.js（新規）、sim/test/run.js（1行）、docs/log
- ブランチ: ai/claude-data-nations
- 目的: B65 の対戦国の強さ表。N-2 が NT_FOES（仮）を置き換えるための元データ
- 変えたファイル: data/nations.js, sim/test/nations.js, sim/test/run.js
- 基準の考え方: 日本の代表（各カテゴリ）=50。上位の強豪（フランス・スペイン・アルゼンチン・ブラジル・イングランド）80〜90、欧州・南米の中位 65〜80、アジアの主な相手 40〜55、下位 30〜40。U-23／U-20 は国ごとに差（ウズベキスタン・ナイジェリア・ブラジル・ウルグアイは若手が強め、イラン・欧州の一部は若手が低め）。色は通常ユニフォームの見立て（2色）で紋章・デザインは再現しない。
- 確認したこと: node sim/test/nations.js OK（24か国）・npm run test:quick 全部通った・node sim/test/refreshPwa.js のあと node sim/test/run.js PASS。GitHub Actions は枠切れのため手元が正本。Vercel は下記
- 未解決・SHO への相談: 強さの印象・国の入れ替え
- 次にやる人への引き継ぎ: N-2 は NATIONS を import して NT_FOES を置換（差 = 国の強さ − 代表の強さ へ換算が必要）

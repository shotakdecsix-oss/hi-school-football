# 作業メモ: 2026-12-18 Claude（データ中継） 実名資料を配信から外す

- 状態: 完了（PR1。PR2 は別メモ）
- 担当範囲（触るフォルダ・ファイル）: .vercelignore、docs/log/、docs/進行表.md
- ブランチ: ai/claude-docs-vercelignore-research
- 目的: 実名を含む docs/research/ 全体を本番の配信から外す（docs/ の他は従来どおり）
- 変えたファイル: .vercelignore（新規）、docs/進行表.md、この作業メモ
- 確認したこと:
  - ゲームのコード（ui・sim・engine・render・data・tools・HTML・game-sw.js）は docs/research/ を実行時に読んでいない（data/japanWc2026Faces.js の出典コメントのみ）。PWA資産の一覧（sim/test/refreshPwa.js の対象）に docs/ は無く、`node sim/test/refreshPwa.js --check` OK（508件）→ 直す所なし
  - `npm run test:quick` 通過、`node sim/test/run.js` exit=0（手元）。GitHub Actions はこの PR で実行されなかった（手元の結果のみ）
  - Vercel のプレビューのデプロイは成功
- 未解決・SHO への相談:
- 次にやる人への引き継ぎ: なし

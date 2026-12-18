# 作業メモ: 2026-12-18 Claude（データ中継） 実名資料を配信から外す

- 状態: 作業中
- 担当範囲（触るフォルダ・ファイル）: .vercelignore、docs/log/、docs/進行表.md
- ブランチ: ai/claude-docs-vercelignore-research
- 目的: 実名を含む docs/research/ 全体を本番の配信から外す（docs/ の他は従来どおり）
- 変えたファイル: .vercelignore（新規）、docs/進行表.md、この作業メモ
- 確認したこと: 実行時の読み込み・PWA資産の一覧（sim/test/refreshPwa.js の対象に docs/ は無い）を確認、結果は下記
- 未解決・SHO への相談:
- 次にやる人への引き継ぎ: なし

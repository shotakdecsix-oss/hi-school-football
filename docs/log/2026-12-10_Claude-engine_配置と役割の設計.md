# 作業メモ: 2026-12-10 Claude-engine 配置と役割の設計（案B）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: docs/design/shape-roles.md（新規）・docs/進行表.md・このメモ。engine/ は触らない（設計だけ）
- ブランチ: ai/claude-shape-roles-design
- 目的: 自由な配置（teams[k].shape）の選手に役割を持たせる案Bの設計と測定の計画
- 変えたファイル: docs/design/shape-roles.md（新規）・docs/進行表.md・このメモ
- 確認したこと: npm run test:quick（1回）。engine/ は未変更
- 未解決・SHO への相談: 設計メモ §6 の4点（役割の意味 B1/B2/B3・入力名・保存 tactic.shape.roles＋SCHEMA 25〔要承認〕・試合中の役割変更を同時に開くか）
- 次にやる人への引き継ぎ: 承認後に段階 B-1〜B-3（エンジン）、B-4（高校UI）。手順は設計メモ §5

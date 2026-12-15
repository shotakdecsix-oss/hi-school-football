# 作業メモ: 2026-12-15 Claude 卒業生のプロ入り絞り込みと通知

- 状態: 中断（実装・テスト済み。画面確認が未実施のためマージ待ち）
- 担当範囲（触るフォルダ・ファイル）: sim/careers.js・sim/seasonReview.js・ui/alumni.js・ui/app.js・sim/test/
- ブランチ: ai/claude-alumni-pro
- 目的: 卒業生一覧の「プロ入り」絞り込みと、プロ入りのポップアップ通知（SHO）
- 変えたファイル: 上の範囲 + game-sw.js（refreshPwa）・docs/進行表.md
- 仕様: プロ入りした人 = 記録で J3 以上になったことがある（引退者も含む）。通知はその日に届いた未読の卒業生報告だけ（高卒・大学・社会人をまとめて1つ）。保存形式は不変（既存の done を使う）。進行は止めない。
- 確認したこと: `node sim/test/run.js` 通過、`npm run test:quick` 通過、`sim/test/proNews.js` 追加。実際の startNextSeason で3人分が1つにまとまることを確認（日付 364→365）。
- 未解決・SHO への相談: 縦横の画面確認は未実施（ヘッドレスブラウザの操作が自動モードの判定で止められた）。GitHub Actions は支払い/利用上限のエラーでジョブが起動しない。
- 次にやる人への引き継ぎ: SHO の了承が出たらマージ → Vercel 成功確認 → 進行表を「完了」。

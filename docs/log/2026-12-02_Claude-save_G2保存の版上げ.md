# 作業メモ: 2026-12-02 Claude-save G2 保存の版上げ

- 状態: 作業中（PR1 提出済み・PR2 は設計メモの承認待ち）
- 担当範囲（触るフォルダ・ファイル）: `ui/app.js`・`ui/matches.js`・`ui/` のセーブ画面、`sim/`（保存・移行・store・competitions の保存まわり）、`sim/test/`、`docs/`、`docs/指摘台帳.md`、`docs/進行表.md`、PWA 資産（`refreshPwa`）。触らない: `engine/`・`render/`・`data/` の内容・`ui/success*`・`sim/success/`
- ブランチ: PR1 `ai/claude-save-app-split` / PR2 `ai/claude-save-version-up`（予定）/ PR3 `ai/claude-save-resume`（予定）
- 目的: SHO 決定（2026-12-01）の G2。保存形式の変更を1回の版上げにまとめる（圧縮・自動保存2世代・公式戦の途中保存・旧版は「使えません」）。`docs/レビュー_2026-12.md` 9.4・9.3 に従う
- 前提の確認: PR #186・#189・#190 は main にマージ済み（`gh api` で確認）

## PR1 App の分割（No.28。見た目と結果は変えない）
- 方針: 進行・保存の「画面に依存しない部分」を `sim/session.js` へ。`ui/app.js` は画面の状態（Preact の state・ダイアログ・アニメーション）だけ持つ
- `sim/session.js` に出すもの: 保存（有効スロットと世代番号・保存時間）／日を1日進める1ステップ（`syncCoach`→`advanceDay`→`syncCoach`）／日進行の演出データ／新規ゲームの状態／試合結果の確定／翌年度／設定の保存／汎用の変更適用／プレイ時間の加算
- 変えたファイル: 新規 `sim/session.js`・`sim/test/session.js`、`ui/app.js`（進行・保存の呼び出しを session 経由に。見た目・文言は不変）、`sim/test/run.js`（session 試験を追加）、`game-sw.js`（refreshPwa）
- 確認: `node sim/test/run.js` 全通過（約11分。session 試験: 40日の進行が従来の経路と完全一致・保存の世代番号・新規/設定/翌年度の式）／ヘッドレス Chrome（`tools/browserflow.mjs` 相当）で game.html の表示・新規開始・7日進行・試合・保存・再読込→再開が通過／engine/ 不変なので golden は不変（`npm test` は engine/ を触らないため省略。CI は quick を省く側）。実機は未確認

## 未解決・SHO への相談
- PR2 の設計は別途この下に書く（承認前に版は上げない）

# 作業メモ: 2026-11-23 【サクセス】サクセスモード設計書

- 状態: 完了（設計書の追加のみ。実装は未着手）
- 担当範囲（触るフォルダ・ファイル）: `docs/` のみ。`engine/`・`sim/`・`ui/`・`data/` は触っていない
- ブランチ: `ai/claude-success-mode`
- 目的: SHO の依頼（サクセスモードの設計）。専属コーチ型のサクセスモードの設計を、SHO の決定とともに記録する
- 変えたファイル: `docs/サクセスモード設計.md`（新規）、このメモ
- 確認したこと: 既存コード（`sim/careers.js`・`sim/training.js`・`sim/friendly.js`・`data/destinations.js`）を読んで流用範囲を確認した。`engine/cue.js`・`data/cues.js` は未読（発動判定に使えるキューの種類は「未確認」）。コードの変更は無いので `npm test` は省略
- 未解決・SHO への相談: 場面IDの一覧・要求プレーの一覧・各数値（設計書の8章）。実装（段階1）の着手の合図
- 次にやる人への引き継ぎ: 実装は `sim/success/`（新規）で始める。`sim/` の新しいファイルは担当表では ChatGPT 担当だが、サクセスモードは SHO が Claude に割り当てた（2026-11-22 の依頼）。同じ範囲を別のAIが始めるときは SHO に知らせる。設計の正本は `docs/サクセスモード設計.md`（Claude の Project の同名資料は写し）

## 実装に進むときの最初のファイル・【機能】との接点（司令塔の GO 待ち）
- 最初に作る（すべて新規）: `sim/success/{state,gen,league,week,scenes,matchprep,post}.js`（状態・選手生成・J3日程と他クラブ簡易結果・週ループ・場面メニューと意識・エンジン入力の組み立て・試合後の発動判定と評価）と `ui/success*.js`、`sim/test/` に試験
- 読むだけで使う既存: `sim/careers.js`（THRESH・NT_MIN）・`sim/training.js`（MENUS・INTENSITIES）・`sim/youthAbility.js`・`sim/friendly.js`（`engineAbilities`・`slotPositions`。state 依存の部分は使わず自前の版）・`data/traits.js`・`data/styles.js`・`data/destinations.js`
- 【機能】と触れ合う点: `ui/app.js` の画面の入口（サクセスへの導線を1か所足す）／`sim/test/run.js` への試験登録／`node sim/test/refreshPwa.js`（PWA 資産）／セーブは別キーで高校モードの形式は変えない
- 他担当へ依頼になる点: 吹き出しの文言「練習の成果」は `data/cues.js`（既存の data＝【エンジン】の範囲）。発動判定に使えるキュー・ログの種類は `engine/cue.js` 未読のため未確認
- 実装は司令塔の GO 待ち。着手前に最新の main を取得し、`docs/進行表.md` を読む

## 本番反映
- PR #34 を squash でマージ（競合・チェック失敗なし）。マージ後の main（be4028d）で Vercel のステータスは success。docs のみの変更で画面への影響なし

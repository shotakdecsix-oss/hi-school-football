# 作業メモ: 2026-11-29 Claude-opus ゲームデザインレビュー

- 状態: 完了（main へのマージは未。下の「未解決」）
- 担当範囲（触るフォルダ・ファイル）: `docs/design/game-design-review-2026-11-29.md`（新規）、このメモ。コード・データ・画像は変更なし
- ブランチ: ai/claude-opus-gdreview
- 目的: ゲームとして面白いかの観点で全体を見直し、SHO が次に何へ時間を使うかの材料を作る

## やったこと
- 読んだもの: AGENTS.md・CLAUDE.md・docs/指摘台帳.md・docs/設計書.md（§0〜3・6〜16）・docs/機能レビューの決定事項_2026-11-14.md（§1〜2）・docs/実装状況_2026-11-23.md・docs/進行表.md・docs/log の直近の題名。sim/ と ui/ はファイルの一覧と、`advance.js`・`competitions.js`（試合の準備と記録）・`coach.js`・`training.js`（メニュー）・`clubActivities.js`（行動）・`standing.js`（格）・`seasonTransition.js` の関数の入口だけ
- 観察: リポジトリの外（作業環境の `/home/claude/obs/`）に使い捨てのスクリプトを2つ作った。リポジトリには入れていない
  - `run.mjs 種 年数 区分 戦力`: ゲーム画面と同じ手順（`createSeason(newGame(…), KANAGAWA_REAL)` → `syncCoach` → `advanceDay(force)`。試合の日は `baseSetup(eligibleFor)` → `prepareOfficial` → `MatchSession.advance(Infinity)` → `completeOfficial`。練習試合も同じ道〔画面と同じ〕）。通知は `acknowledgeReport` で読み、要対応は閉じる（何もしない監督）。年度末に `startNextSeason`。種 1・2（公立弱小）・3（私立中堅）×3年。1本 約13分（2コアに3本並べて）
  - `growth.mjs 種 練習 行動`: 1年だけ。自校の試合は 1-1（トーナメントは PK 5-4）を入れて高速化し、練習の組み方（既定・6種を順に・毎日紅白戦・毎日休養）と毎日の行動（個別指導・励ます）で、平均の伸び（`seasonReview` の growth の平均）・戦力（`ownStrength`）・怪我の通知を比べた。種 11〜13。1本 約8秒
- 結果の表と読み取りはレビューの §3

## 確認したこと
- `npm run test:quick`: 通過（終了コード 0・約11分。docs だけの変更）

## 未確認
- docs/design/（GPT の design6・7・8）は main・リモートのブランチ名・Project のどちらにも見つからなかった。依頼文の題名だけで評価した（レビュー §2.10）
- 観察は「何もしない監督」だけ。勧誘・戦術・練習を工夫したときの上振れ、面談の回数（行動を使わないので 0）は測っていない
- 「マネージャーおすすめ」の練習は、テーマの指定が要るため比較から外した
- 種は条件ごとに1〜3個。勝敗の数字は1回ずつで、ぶれの大きさは測っていない
- スマホでの操作時間（1年の実プレイ時間）は測っていない

## 未解決・SHO への相談
- このセッションでは GitHub への書き込み（push）の許可が下りなかった。ブランチ `ai/claude-opus-gdreview` はローカルにコミットしただけで、main へのマージはしていない。SHO に、2ファイルを main に入れてもらうか、push の許可を出してもらう必要がある
- 決めてほしい点はレビューの §5

## 次にやる人への引き継ぎ
- 提案の「まずやる3件」は #1（決める場面まで自動で進む）・#2＋#3（年度目標と報酬・格の式）・#4＋#6（選択の効き・弱小1年目の入口）。実装は【機能】、設計の選択肢づくりは【司令塔】
- 測り直すときは、上の `run.mjs` と同じ手順（既定の選択で3年）で、戦力の伸び・格・勝敗を比べる

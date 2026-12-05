# 作業メモ: 2026-12-05 Claude-success B36とB40とB42

- 状態: 完了
- 担当範囲: ui/successWeek.js・successMatch.js・successApp.js・success.css、sim/test/successWeekPlan.js（新規）・run.js
- ブランチ: ai/claude-success-b36
- 目的: B36 週の選択を練習／試合指示に分ける、B42 試合前の指示を上に、B40 試合カメラ既定を自選手追従に

## 現状（コードで確認）
- 週の画面（successWeek.js Menu）は練習（場面＋強度）だけ。個人指示は試合前画面（successMatch.js Instructions）と、試合中の「指示」タブにある。
- 個人指示は保存されない（prepareMatch の入力 instr だけ。保存は版5のまま）。
- カメラの既定は ui/match3d.js の `usePreference('match.cam','tv')`。高校モードと共有の設定キーで、「選手追従」は選手を選ばないと追従しない。

## B36 の分け方（案）
- A（推奨・保存を変えない）: 週の画面を「① 練習 ② 試合指示」の2ステップにし、②で決めた指示を試合前へ渡す（prepareMatch の instr）。保存不変。試合前・試合中でも変えられる。
- B: 指示を週ごとに保存して毎週引き継ぐ。→ 保存形式（版5）が変わるため、SHO の判断が要る。採らない。
- C: 試合前画面を「指示」専用のステップにして週の画面は練習のみ。→ 分離は見かけだけで、週の選択にならない。

A で進める。

## B42
試合前画面で、個人指示を要求（今節・シーズン）の上へ移した。

## B40（完了。SHO 許可 12/5）
カメラ既定は ui/match3d.js にあり、変更してよい範囲（sim/success/・successApp 系）の外。かつ高校モードと共有。
案: Pitch3D に任意の props（既定カメラ・追従先）を足し、サクセスだけ `chase`＋自選手を既定にする。他モードは不変。実装済み: Pitch3D に任意 props `defaultCam`・`followTarget`（指定なしは従来と同じ）。サクセスだけ `chase`＋主人公。主人公が出ていない間は tv に戻り、観客が選んだら以後は触らない。保存キーはサクセスだけ `success.cam`（高校モードの `match.cam` は不変）。純粋部分は ui/camDefault.js、試験は sim/test/successCamera.js。

## 確認したこと
- node sim/test/successWeekPlan.js: 3件OK
- node sim/test/run.js: 合格（exit 0）
- npm run test:quick: 全部通った
- node sim/test/refreshPwa.js: 実行済み（game-sw.js 更新）
- B40: node sim/test/successCamera.js 合格。run.js・test:quick は PR 前に合格（下の PR に記載）
- 画面の見た目は未確認（本番で SHO が確認）

## 未解決・SHO への相談
- なし（画面の見た目・操作感は本番で SHO が確認）

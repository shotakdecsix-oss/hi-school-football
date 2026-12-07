# 作業メモ: 2026-12-06 Claude(サクセス) S-a オンザボールの選択UI（B64 の最初の範囲）

- 状態: 完了（PR 作成。スクショのみ未撮影）
- 担当範囲: sim/friendly.js（検査）・sim/success/match.js（runner）・ui/successChoice.js・successMatch.js・successWorker.js・ui/success.css・sim/test/successChoice.js。engine/ は触らない。保存形式（サクセス版7）は変えない。
- ブランチ: ai/success-S-a-onball-choice
- 目的: 試合画面の「指示」ボタン → 試合を止めて2段の選択（種類 → 狙い）→ 見込み表示 → 確定。SHO 決定（B64 §11）: 止める／押す発動は無制限（評価の上限は残す）／ハイライト中は観戦に切り替え／オンザボールだけ。
- 変えたファイル:
  - sim/friendly.js: choice の検査を aim・kind・push に対応（engine の choiceCheck と同じ範囲。curve は不可。保存形式は変えない）
  - sim/success/match.js: runner に `push()`（次の判断で止める。止まるまで保つ・arm が入れ直す）・`evalChoice()`（choiceEval）・`pushing`。上限 0（遅い途中出場）でも押せば止まる
  - ui/successWorker.js: `push`・`eval`（配列で返す）。`choose` は { act, aim, kind } も通る
  - ui/successChoice.js: 2段の画面（シュート=ゴール6分割と種類／パス=縮図で受け手＋種類／ドリブル=縮図で向き）。見込みは choiceEval。approx は「見込み（近似）」
  - ui/successMatch.js: 右下の「指示」ボタン（88×56 以上）・待機表示・ハイライト中は観戦に切り替え
  - ui/success.css, sim/test/successChoice.js（新規6件）
- 確認したこと: 下の「確認」に追記（PR 本文にも書く）
- 未解決・SHO への相談:
  - 横844×390 のスクショは、ローカルの静的サーバーを立てる操作が自動の権限判定で止められたため未撮影（回避していない）。
  - 評価: 押した選択（おまかせ以外）は B29 と同じ式・同じ上限で採点に入る（choiceOutcomes は push の有無を見ない）。
  - 押した場面が自動の止まりと同じ判断に重なると、その1回の止まりになる（自動の回数には数えない。エンジンの約束どおり）。
  - ハイライトの「ジャンプ中（見せ場を飛ばして進めている最中）」に押すと、止まるのが少し遅れる（worker は順番に処理するため）。
- 次にやる人への引き継ぎ: オフザボール（E4-b・S-b）とカーブ（S-c）は未着手。ChoicePanel は act ごとの2段目を足せる作り（step の分岐）。

## 確認（手元。GitHub Actions は枠切れ）
- `node sim/test/run.js`（PWA 資産の検査まで）: 通過（refreshPwa 後に再実行して exit 0）
- `npm run test:quick`: 通過（exit 0）
- `node sim/test/refreshPwa.js`: 実行済み（game-sw.js 更新）
- 新規試験6件（sim/test/successChoice.js）: 保存→読み込み→再生が同じ・押した分は自動の最大3回に数えない・上限なし・ハイライトの先読みと同じ場面・不正な aim/kind の拒否・choiceEval と画面部品
- 未確認: 横844×390 のヘッドレス Chrome のスクショ（権限判定で止められたため。実機の見た目・押しやすさは未確認）

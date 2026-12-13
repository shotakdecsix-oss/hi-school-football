# 作業メモ: 2026-12-13 Claude（サクセス担当）B23 日本代表の試合中の戦術変更と交代

- 状態: 完了（PR #577）
- 担当範囲: `ui/national*`、`sim/national/`、観戦の共有部品（`ui/proMatch.js`・`ui/proWorker.js`。Jリーグの動きは変えない）、その試験、生成物
- ブランチ: `ai/claude-b23-inmatch`
- 目的: 代表の試合で、高校モードと同じ操作の戦術変更・交代（高校の部品を使い回す）。何も操作しなければ今と同じ結果
- 作らない: 個人成績、怪我・出場停止・コンディション、相手国の情報、ランダム選出
- 調査:
  - 代表の観戦は `ui/proMatch.js`（`sim/pro/match.js` の runner。両チーム CPU 交代）。高校の操作は `sim/matchSession.js`（tactics・substitute・swap・cancel）と `ui/substitutions.js`・`ui/tactics.js`
  - 主将の下駄は試合前の入力の全員（控え含む）に乗る。ただし CPU 交代（`sim/pro/match.js`）は控えの能力を作り直すので下駄が消える
  - 追加の依頼（同日）: 試合画面を高校モードと極力同じにする（下の帯）
- SHO の決定（2026-12-13）: 主将が退いても効果は最後まで／手で交代を予約（取り消し含む）したら自校の CPU 交代はしない／CPU 交代で主将の下駄が消える不具合は直す
- 作り: `sim/pro/match.js` の runner に `intervene`（呼ばなければ不変。Jリーグは使わない）。`ui/nationalInMatch.js`（新）が高校の指示・終盤の戦い方・交代・退場後の配置をつなぐ。帯は `ui/proMatch.js` の `intervene` のときだけ
- 「終了」は打ち切りではなく最後まで計算（「スキップして結果へ」と同じ結果）。速度の初期値は高校と同じ ×2
- 高校と残る違い: 速度にハイライトが無い／☰ に「指定分まで計算」が無い／体力交代・終盤の提案の吹き出し、交代のカットイン、退場時の自動停止が無い／終了後は「結果を保存」でなく「次へ」
- 画面の確認: `tools/natMatchShots.py`（種39=ウクライナ戦と高校の試合画面）
- 確認したこと: nationalCycle 26件（B65 指紋不変）／test:quick・sim/test/run.js 通過／refreshPwa と --check／ヘッドレス Chrome 844×390・667×375（エラーなし）。実機は未確認

# 作業メモ: 2026-12-13 Claude（サクセス担当）B23 日本代表の試合中の戦術変更と交代

- 状態: 作業中
- 担当範囲: `ui/national*`、`sim/national/`、観戦の共有部品（`ui/proMatch.js`・`ui/proWorker.js`。Jリーグの動きは変えない）、その試験、生成物
- ブランチ: `ai/claude-b23-inmatch`
- 目的: 代表の試合で、高校モードと同じ操作の戦術変更・交代（高校の部品を使い回す）。何も操作しなければ今と同じ結果
- 作らない: 個人成績、怪我・出場停止・コンディション、相手国の情報、ランダム選出
- 調査:
  - 代表の観戦は `ui/proMatch.js`（`sim/pro/match.js` の runner。両チーム CPU 交代）。高校の操作は `sim/matchSession.js`（tactics・substitute・swap・cancel）と `ui/substitutions.js`・`ui/tactics.js`
  - 主将の下駄は試合前の入力の全員（控え含む）に乗る。ただし CPU 交代（`sim/pro/match.js`）は控えの能力を作り直すので下駄が消える

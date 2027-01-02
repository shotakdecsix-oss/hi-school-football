# 作業メモ: 2027-01-02 Claude-engine コーナーキックの蹴り先（v73）

- 状態: 完了（マージ待ち）
- 担当範囲: `engine/`・`tools/`
- ブランチ: `ai/claude-ck-delivery`（PR #910）
- 目的: SHO「コーナーキックがいつもニアサイドまでしか届かなくて、チャンス感が全然ない」
- 原因: ①蹴り手の見える範囲（10+2.5×VIS）がゴール前まで届かない（序盤の高校は約15m）②AI の見込みがほぼ 0 で蹴り先が乱数 ③蹴った瞬間にゴール前の選手が持ち場へ戻る
- 変えたファイル: `engine/decide.js`（`CK_*`・XG_CAL）・`brain.js`（`cornerTargets`・`ckHold`）・`consts.js`（v73・`N[I.CKF/CKX/CKY]`）・`tools/ck.js`（新規）・`tools/test.js`（種の前提が崩れた試験）・`golden`・`selfcheck`・PWA・`CLAUDE.md`（戻し方）
- 確認したこと: PR の CI と workflow_dispatch の test・effects が成功（2fcab9a8）。前後の測定は measure-results/ck-v73・ck-v73-d3・ck-v73-app。手元の `npm test` はフルを1回回して 6 件失敗（種の前提）→直した。手元の `node sim/test/run.js` は完走していない（CI で確認）。`tools/sens.js` は未実行
- 未解決: 一律差3 の勝ち点率が少し上がる（main の時点で目安 83% を超えている）。能力の低いチームは CK が1試合十数本あり、得点が増える。DFK のクロスにも同じ「見える範囲」の制限がある（未対応）

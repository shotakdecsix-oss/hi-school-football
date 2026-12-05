# 作業メモ: 2026-12-05 Claude-success 特性の習得の難しさ調整と上限表示（B41+B43 第1段）

- 状態: 作業中（PR・マージ待ち）
- 担当範囲（触るフォルダ・ファイル）: `sim/success/consts.js`（定数）・`sim/success/week.js`・`sim/success/camp.js`・`ui/successWeek.js`・`ui/successCamp.js`・`tools/successTraitPace.js`（新規）・関係する試験・docs。`engine/`・保存形式（VERSION 5）・高校モードの保存は触らない。
- ブランチ: ai/claude-success-trait-pace
- 目的: 特性がサクセスで簡単に取れすぎる（B41）ので習得を難しくする。特性が上限3に達したら画面に上限を出す（B43）。特性のレベル制は第2段（今回は作らない）。
- 変えたファイル: sim/success/consts.js（GAUGE_MAX 10→100・戻し方のコメント）、ui/successText.js・successWeek.js・successCamp.js（上限表示）、sim/test/success.js（満タンの値に追従）、tools/successTraitPace.js（新規。測定と試算）、game-sw.js（PWA資産の更新）、docs/サクセスモード設計.md・docs/指摘台帳.md
- 確認したこと:
  - 習得ペース（毎週特性だけ練習した最速。キャンプは重点=特性。実エンジンの成果の分布で試算 `node tools/successTraitPace.js model`）:
    - 調整用の種（100・101・203・205の4シーズン）: 満タン10=3つ揃うまで平均0.19年（1つ目 2.1週）→ 満タン100=2.22年（1つ目 30.7週）
    - 確認用の種（100000・100001の2シーズン）: 満タン10=0.22年 → 満タン100=2.60年（1つ目 35.7週）。確認用は成果が少なめ（週平均0.79回。調整用1.01回）。標本が少ないので幅がある。
    - 候補: 満タン40=0.9年・60=1.3年・100=2.2年（SHOが100を選択）。実際は他の練習も混ぜるので1.5〜2倍。
  - `npm run test:quick` 全部通過（101件）。`node sim/test/success.js` 通過。`node sim/test/run.js` は最終確認の結果をPRに記載。
  - 画面の目視は未確認（Vercel のプレビューで要確認）。
- 未解決・SHO への相談: B41 第2段（特性のレベル制）に進むか
- 次にやる人への引き継ぎ: 習得ペースの測定は `node tools/successTraitPace.js collect|model`。調整は consts.js の定数だけ。

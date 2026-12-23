# 作業メモ: 2026-12-23 Claude SHO 実機指摘（学年・見出し・操作帯・空き番号・★表示）

- 状態: 完了（PR 作成・マージ待ち）
- 担当範囲: ui/（tactics・matches・playerCard・shirtNumbers・CSS）、sim/players.js（背番号）
- ブランチ: ai/claude-sho-ui6
- 目的: SHO の実機指摘（iPhone 横向き・ダーク、2026-12-23）6件＋日本代表の控え
- 変えたこと:
  - 戦術・試合前スタメンの顔つき選手札に学年（「1年」）を表示
  - 背番号の札の学年は縦バーをやめて文字
  - 試合前スタメンは見出しとタブを最初から表示（押すと隠せる）
  - 試合画面の操作バーを右下の角へ（safe-area は角の丸み・ホームバーの分だけ。gameSkin.css の末尾。#758 と触るファイルは重ならない）
  - 引退した3年生の番号は空き枠。現役に渡すと、引退者は誰も使っていない番号へ移る（保存の決まり「名簿で番号が重複しない」と形式は変えない。引退時の番号は archive.retired に残る）
  - 相対評価の「★5」形式をやめ「★★★★★」（選手札・控えの一覧・狭いピッチの札）
  - 日本代表の戦術「自動選出」で控えが14/15になる不具合（第3GKを外していた）を直し15人埋める（automaticLineup。高校の控え9は変えない。試合の相手・自動の先発は selectLineup で元から15人）。試験 sim/test/nationalForm.js
- 確認: 構文検査、sim/test/shirtNumbers（空き枠の試験を追加）・shirtStage2・succession・playtestPolish、Playwright 844×390 ダーク（docs/log/img_2026-12-23_sho-ui6/）と 667×375
- 未確認: フル `npm test`（engine/ は変更なし）、iPhone 実機、年度をまたいだ引退後の画面操作
- 未解決: 667×375 の狭い札は5つ星が端まで詰まる（約2px）

# 作業メモ: 2027-01-02 Claude-success 便C 今週の練習

- 状態: 完了（マージ待ち。SHO の承認後に反映）
- 担当範囲: ui/successWeek.js・successFeel.js・successCamp.js・success.css、sim/success/week.js（式の切り出し）・practiceGuide.js（新規）、関係する試験
- ブランチ: ai/claude-bin-c-week
- 目的: 今週の練習を「何を伸ばす → 効く練習 → 強さ」の順に選ぶ（SHO 2027-01-02 の指示と見本2）
- 変えたファイル: 上記と sim/test/successPractice.js（新規）・run.js、練習カードの選択子を直した画面試験3本、game-sw.js
- 確認したこと:
  - successPractice・successWeekPlan・successFeel・successSpark・successFatigue・successCamp・barCss・syntax・roleDup: 成功
  - 直す前（f734a835）と、種3×17種×強さ3×（キャンプ3重点＋12週）の結果が一致
  - ヘッドレス Chrome 844×390・390×844。3列と主ボタンはスクロールなし（CB は列内 2px）
- 未解決・SHO への相談:
  - 最初に見える字数が250を超える場面がある（844×390: AM 約246、FW 約256、練習スキルの表示中 約264）。減らす案は「強さの伸び・疲労の語を1枚目だけ」「＋の行を選んだ練習だけ」
  - 設計に無く担当が決めたこと: 試合指示・重点は上の行の切り替えボタン／評価・要求の条件・調子は「選手」タブ／重点=スキルのキャンプで離脱中は前の練習のまま（ゲージの行き先を選べない）／見出しは「伸びる順」などに短縮
  - webglFallback などの画面試験と iPhone 実機は未確認
- 次にやる人への引き継ぎ: PR #903。test.yml の手動実行（61a99c67）は test・effects とも成功

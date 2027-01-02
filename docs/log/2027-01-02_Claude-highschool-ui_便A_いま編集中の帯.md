# 作業メモ: 2027-01-02 Claude-highschool-ui 便A「いま編集中の枠」の帯と、保存先を1つにする

- 状態: 完了（PR 作成まで。未反映。#900 は反映済みで main を取り込み済み）
- 担当範囲（触るフォルダ・ファイル）: ui/tactics.js・tacticsLibrary.js・app.js（draftGate まわり）・proApp.js・proTactics.js・nationalTactics.js・nationalApp.js・coach.css、試験
- ブランチ: ai/claude-bin-a-editing（pull/900/head = 2044f427 が土台。SHO 承認 2027-01-02）
- 目的: 保存先が2つ（loaded と slot）で、選んでいない枠が上書きされる不具合を直し、全タブに「いま編集中」の帯を出す
- 変えたファイル: 上の ui/ と game-sw.js、sim/test/tacticEdit.js（新）・run.js・tacticsLibraryBrowser.mjs・commonUiBrowser.mjs、tools/draftflow.mjs・presetshots.mjs
- 確認したこと: node sim/test の tacticEdit・tacticPresets・tacticsLibrary・barCss・roleDup・syntax・pwa・pro・nationalMode が OK。ヘッドレス Chrome で tools/draftflow.mjs（844×390・667×375・390×797）と sim/test/tacticsLibraryBrowser.mjs（高校・J・代表）が通る。commonUiBrowser.mjs は未実行。実機は未確認
- 未解決・SHO への相談:
  - （解決。SHO 2027-01-02）仮の「試合で使う」ボタンを足した（プリセットの枠の右。便Bで作り替える）。陣形が変わる保存の確認は残す（SHO 2027-01-02）
  - （確認済み）陣形が変わる保存の「A から B に変更しますか？」は今までどおり
  - スタイルのタブは直す前から 250字を超える（257→265字）。スタメンのタブは選手の札で 400字前後（直す前 438字）
- 次にやる人への引き継ぎ: 下書きは {edit, setup?, name?, touched?, saving?}。setup がある間だけ未保存

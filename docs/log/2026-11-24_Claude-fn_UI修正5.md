# 作業メモ: 2026-11-24 Claude（機能代行） 第3弾の前の緊急＋追加（SHO指摘 追A〜追D）

- 状態: 完了
- 担当範囲: `ui/`、`sim/competitions.js`（相手の名前・特性の共通化と `previewOpponent`）、`sim/test/`、`docs/指摘台帳.md`。`engine/` と保存形式は変えていない。
- 目的: A 横向きスマホの交代画面で選手が選べない → B 特性・武器の改行 → C スタメンのピッチ上のカードに名前・評・特性 → D 対戦相手の情報。1件ごとに本番へ。
- 変えたファイル（PR）: A `ui/matches.css` 末尾の `@media (max-height:520px)`・`sim/test/subLayout.html`（#68）／B `ui/game.css`（凡例の一覧を1項目1行）・`sim/test/traitLines.html`（#69）／C `ui/tactics.js` `PlayerPin`・`ui/playerLabel.js`（`playerTypeShort`・`traitIcons`・凡例に略称の説明）・`ui/coach.css`・`sim/test/handoffScreens.html`（#70）／D `ui/opponentInfo.js`・`ui/matches.js`・`sim/competitions.js`・`ui/playerLabel.js`（`noForm`）・`sim/test/opponentInfo.html`（#71）。
- 確認したこと: A 844×390・932×430・667×375 で出場中7〜8人・負傷交代の候補7人が見える（`node sim/test/captureHandoff.js subLayout`）。B 修正前のCSSでは試験が失敗し、修正後は通る。C 11枚の名字・略称・アイコン・はみ出し・重なり。名前が消えた原因は 4516b9c（選手ラベル #60）でピンの名字行を調子の矢印だけにしたため。D 画面の相手の名前・背番号・特性・能力が、実際の試合の相手と一致。各PRでVercel success。
- 未解決・SHO への相談: ①相手校ごとの陣形・スタイル・指示は存在しない（相手は自校と同じ陣形・標準の指示）。作るなら設計判断（相手の動きが変わり結果・バランスに影響。seed から決める案なら保存形式は変えずに済む）。視察の段階制は将来。②main の試験で、エンジン v41 起因の失敗が4件ある（`v39Handoff`・`v40Handoff`・`injuryManual`・`finance`。今回の変更と無関係。負傷の出方・財務の基準値が変わった）。③実機（SHOの横向きスマホ）での見え方は未確認。
- 次にやる人への引き継ぎ: 上の①の判断待ち。②の4試験はエンジン側の変更に合わせて期待値の見直しが要る。試験の負傷交代は種5（`subLayout.html?injury`）なら前半に起きる。

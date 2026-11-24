# 作業メモ: 2026-11-24 Claude（機能代行） UI修正3（SHO指摘 2・3・4・12・14・15・24）

- 状態: 完了
- 担当範囲: `ui/`（matches.js・substitutions.js・liveZones.js・operations.js・club.js・css）、`sim/`（試合セッションの表示用の値）、`sim/test/`、`docs/指摘台帳.md`。`engine/` と `render/zoneedit.js` は触らない（配線だけ UI 側）。
- ブランチ: ai/claude-fn-ui修正3
- 目的: 司令塔の依頼 7件（2 ゾーン配置の押し間違い・3 部とタブの重なり・4 負傷交代画面の選手ラベル・12 「中止して戻る」削除・14 延長突入の切れ目と時間表示・15 PK戦の○×・24 終了までの退場/負傷はCPU任せ）。セーブ形式は変えない。16・17・26 は GPT 担当で触らない。
- 変えたファイル: `ui/matches.js`（中止して戻る削除・終了までは止めない・延長/PKのバナーと時計・負傷交代の候補説明）、`ui/pkBoard.js`（新）、`ui/substitutions.js`（`CandidateFacts`）、`ui/tactics.js`（配置図の選手マーカーを押せなくした）、`ui/club.js`・`ui/coach.css`・`ui/matches.css`、`sim/matchClock.js`（`matchPeriodName`・`matchClockLabel`・`pkKicks`・`periodBreaks`）、`sim/test/uiFix3.js`（新）・`injuryManual.html`・`engineHandoff.html`・`captureHandoff.js`、`game-sw.js`（PWA資産）、`docs/指摘台帳.md`、`docs/log/2026-11-24_ChatGPT_選手ラベル.md`（状態を完了に）。保存形式・engine/・`render/zoneedit.js` は無変更。
- 確認したこと: `npm run test:quick` 77件・`test:effects` 全通過・`node sim/test/run.js` 通過・PWA資産更新。ヘッドレスChromeで 負傷交代（観戦では止まって選べる・10人配置・`?finish`＝終了までは止まらない）、部画面のタブ（修正前は「ユニフォーム」が枠からはみ出して「運営」と重なる→修正後はなし）、PK戦ボード、handoffScreens 全通過（main と同じ）。`engineHandoff?screen=prep` の旧名「コーナーのキッカー」→「コーナーの1番手」に追従（10人配置は#33で別画面になったので、その確認は `injuryManual` 側）。
- 未解決・SHO への相談: ①スマホ実機確認（延長突入のバナー・PK戦ボード・負傷交代の候補表示・ゾーン配置の押し間違い・部のタブ）②`engineHandoff.html` は main でも 体調ボタンなし・⚙ 表示設定なし（headless の 3D）で一部のケースが失敗する（今回の変更とは無関係。未対応）③ゾーン配置は、選手の選択を右の「選手」欄だけにした。図のタップで選手を選ぶ方が良ければ言ってもらう。
- 次にやる人への引き継ぎ: 延長・PK戦の本格的な演出は後の版（今回は短いバナーだけ）。16・17・26 は未着手（GPT）。

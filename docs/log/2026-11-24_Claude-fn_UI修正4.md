# 作業メモ: 2026-11-24 Claude（機能代行） 第2弾（SHO指摘 16・26・17・engineHandoff試験）

- 状態: 完了
- 担当範囲: `sim/`（大会・合宿）、`ui/`、`sim/test/`、`docs/指摘台帳.md`。`engine/` は触らない。GPT が持つ 16 の未コミット途中変更は無視して main から開始。
- 目的: 16 大会終了の優勝・準優勝のお知らせ → 26 春合宿（3月）→ 17 スタメン選択での選手同士の入れ替え。1件ごとに本番へ。セーブ形式は変えない。
- 変えたファイル: 16 `sim/competitions.js`（`announceEnd`）・`ui/compEndPopup.js`・`ui/app.js`・`ui/dashboard.js`・`ui/seasonReview.js`・`sim/test/compEnd.js`（PR #62）／26 `sim/clubActivities.js`（`campWindow`・`campName`・`campReason`・3/1の案内）・`ui/campCallout.js`・`ui/actions.js`・`ui/campPopup.js`・`sim/training.js`・`sim/traits.js`・`sim/test/springCamp.js`（PR #63）／17 `ui/tactics.js`（選手を入れ替える）・`ui/game.css`／`sim/test/engineHandoff.html`（体調タブは試合準備のみ・戦術画面は疲労表示で確認）・`handoffScreens.html`（lineup-swap）・`captureHandoff.js`、`docs/指摘台帳.md`。保存形式・engine/ は無変更。
- 確認したこと: 各PRで `node sim/test/run.js` 通過・Vercel success。16: 自校全勝・全敗の年間進行で、自校が出る大会ごとに1通（優勝・準優勝）。26: 夏と春を両方手配する年間進行で検査通過・春の飛躍3人。17: 画面試験（先発どうしの入れ替え・解除・通常モードへ戻る）。`engineHandoff` は全6ケース通過。`test:quick` は背景実行（engine/ は無変更）。ヘッドレスChromeで3Dを出すには `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` が必要（`--disable-gpu` だと WebGL が作れず、3D・`v40Handoff?view=switch` が失敗する。前回「main でも失敗」としたのはこの環境の問題）。
- 未解決・SHO への相談: ①17の試合中の入れ替えは、エンジンに持ち場の入れ替えの変更が要る（`applySubs` は控え→持ち場のみ。持ち場ごとに領域・役割が決まる）。エンジン担当のチャットで検討（結果が変わらない入力の追加で済むか）②春合宿の期間は3月全体（3日間が3月内）。日程を絞るなら教えてほしい ③16は自校が出る大会のみ通知（他地域の大会は対象外）④スマホ実機確認は全て未。
- 次にやる人への引き継ぎ: 試合中の入れ替えはエンジン担当へ。合宿の枠 `club.training.camp` は1つのまま（開始日で夏・春を判定）。

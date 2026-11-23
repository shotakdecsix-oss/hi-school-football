# 作業メモ: 2026-11-23 Claude（機能代行） 未マージPRの整理とプレイメモの取り込み

- 状態: 完了（#27 は衝突のため未マージ。司令塔へ報告）
- 担当範囲: ChatGPT の usage limit のあいだの機能・データの代行。`docs/`、`sim/test/` の試験データ、衝突の解消（`ui/matches.js`・`ui/substitutions.js`・`ui/matches.css`・`game-sw.js`）。`engine/` は触っていない。
- ブランチ: ai/claude-fn-playmemo-merge（PR #50 で main へ）、ai/claude-fn-ledger（本メモと指摘台帳）
- 目的: 未マージの PR #49・#33・#27 を順に片づける。

## 結果
1. PR #49（運営 6-1 予算・グラウンド）: コードは変えずに `npm run test:quick`・`npm run test:effects`・`node sim/test/run.js` が全通過 → main へマージ。Vercel success。
2. PR #33（プレイメモ）: main（v40・負傷交代・段階6）を取り込み、衝突を解消して PR #50 にし、main へ。#33 は #50 で置き換えて閉じた。Vercel success。
   - 衝突の解き方: main の新しいほうを残し、#33 の意図を載せ直した（名前付きスコア・追加時間・xG・負傷による交代の表示は main、ピッチ最大のオーバーレイ・交代の決定/キャンセル/もう1人追加・既定3D・ゴール自動停止なしは #33）。
   - 残したもの: 退場時・負傷で10人になったときの配置編集の自動遷移（`ui/matches.js` の `seenReds`、`ui/liveZones.js` が `tenZonesTab` を初期値に）、負傷交代の手動選択（`injury-choice` ダイアログ、`ui/substitutions.js` の `out.out`・負傷による交代済み表示）。
   - 保存形式: `SCHEMA_VERSION` は変えていない。セットプレーのキッカー優先順 `ckPri/fkPri/pkPri` は既存の `setup.setp` に足した省略可の項目（検査の許可リストに追加。旧セーブはそのまま読める）。
   - 試験データの直し: 戦術浸透の初期値 50%（#33）で試合の出方が変わり、種を固定した試験が外れた。`sim/test/friendly.js`（試合後の怪我の有無に左右されない）、`v39Handoff`・`v40Handoff`・`injuryManual`（赤札・負傷が起きる種に選び直し: 8・27）、`v39Handoff.html`（既定がピッチ最大）、`v40Handoff.html`（既定が3Dでも2Dでも3Dから始める）。
3. PR #27（3D観戦の動作同期）: **衝突のため未マージ**。`render/view3d.js` の2箇所（import と、選手の姿勢更新。main の v40 の倒れ表現 `downAt/applyDownPose` と #27 の動作同期 `motion.js/footwork.js` が同じ数行を直している）、`sim/test/run.js` の1箇所（試験の一覧）、`game-sw.js`（再生成）。姿勢更新の統合は描画の判断が要るので、コードは変えず止めた。
4. `docs/指摘台帳.md` を新規。

## 確認したこと
- #49: `test:quick` 全通過・`test:effects` 全通過・`node sim/test/run.js` PASS。
- #33 取り込み後: `test:quick` 全通過・`test:effects` 全通過・`node sim/test/run.js` PASS・`node sim/test/refreshPwa.js` 実施（154 assets）。ヘッドレス Chrome（`captureHandoff.js`）: `v39Handoff` の live・red・added・camp 系、`v40Handoff` の injury・auto-sub・no-sub・summary・down・up・replay、`injuryManual`（負傷交代・10人の配置編集）、`handoffScreens` すべて PASS。
- 未確認: `v40Handoff?view=switch`（2D/3D切替で倒れを保持）は、この環境（ヘッドレス）では **main 単体でも同じ失敗**（`lastView.frame` が undefined）。#33 の影響ではないと見ているが、PC の実 Chrome では未確認。実機（iPhone・Fire HD）での見え方は SHO の目視が必要。

## 次にやる人への引き継ぎ
- #27: 司令塔の判断で、動作同期（`render/motion.js`・`footwork.js`）と倒れ（`render/downPose.js`）の統合を【3D】か ChatGPT に頼む。#27 のブランチは触っていない（ChatGPT のブランチ）。
- SHO の実機確認手順は下。

## SHO の実機確認手順（#33 取り込み後・スマホ）
1. ホーム画面のアプリを**完全に閉じる**（アプリの切り替え画面で上へスワイプして終了）→ 開き直す。数秒待ってからもう一度、閉じて開き直す（新しい版への切り替えは1回開いただけでは入らないことがある）。
2. 練習試合を始めて、試合画面で次を見る。
   - 初めから 3D で、ピッチが画面いっぱい（以前に2Dへ切り替えた端末は2Dのまま。右上の「3D」ボタンで切り替え）。
   - 選手の名前が枠なしの文字。ゴールでネットが揺れる。後半に汗のしずくが大きい。
   - ゴールが入っても自動で止まらない。
   - 最大のまま画面上のバーの「交代」を押す → 画面に重なって交代画面が開く。「決定」「キャンセル」「もう1人追加」が出て、決定すると閉じて再開する。「指示」「☰」も同じように重なって開く。
   - 試合終了で、バーに「結果を保存」「戻る」が出る。「⏭ 終了まで」で最後まで進む。
3. 戦術画面（試合前）: タブが「スタメン・スタイル・ポジショニング・セットプレー・個人指示」の5つ（「体調」「10人配置」が無い）。セットプレーで、キッカーが選手名で1〜3番手まで選べる。
4. 起きたときだけ確認（起きにくい）: 負傷が出たら控えを選ぶ画面が出る／退場が出たら配置編集が自動で開く。
5. ホームの大会名に「（検証版）」「（試験版）」が付いていない。

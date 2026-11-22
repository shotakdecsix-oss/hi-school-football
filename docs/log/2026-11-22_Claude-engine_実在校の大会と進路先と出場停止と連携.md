# 作業メモ: 2026-11-22 Claude-engine 実在校の大会・進路先・出場停止・連携浸透

- 状態: 完了（main 反映済み。最新 b1b2e12。実機は未確認）
- 担当範囲: sim/（SHO の指示で Claude が実装）・ui/ の一部・data/。エンジン（engine/）は変更なし
- 目的: 神奈川の実在校での大会、進路先の実名、累積警告、戦術浸透・連携の育成

## 変えたもの（すべて main 反映・全体テスト PASS）
1. **神奈川178校（実在177＋自校）と段のある大会**（8b9497a ほか）
   - `data/real-schools.js`（令和8年度 選手権の組合せ表 PDF 2枚から。校名・強さ・総体の格付け）、`sim/seasonProfile.js` の `KANAGAWA_REAL`（新規ゲームはこれ。`TEST_PROFILE` は試験用）。
   - `sim/stagedCup.js`: 総体・選手権は 1次予選→2次予選→決勝トーナメント。ラウンド名は `roundLabel(comp, round)`（competitions.js から export）。
   - `sim/leagueTiers.js`: 県リーグ K1〜K6（170校）＋リーグ外。昇降格と年度末のお知らせ（kind `league`）。
   - 総体の校数・枠は推定。実際の組合せが手に入れば差し替え。
2. **卒業生の進路先に実在名**（181f24f）: `data/destinations.js`（大学24・社会人・J1〜J3各20・海外中堅/トップ/トップクラブ）。`sim/careers.js` の `destinationOf(state,id,year)` が保存せず決める。表示は ui/alumni.js・ui/seasonReview.js。AGENTS.md に方針を追記（検証期間のみ実名・公開前に架空名へ戻す）。
3. **警告の累積・出場停止**（3e49728）: `sim/suspensions.js`。公式戦のみ・同じ大会で警告2枚または退場で次の1試合停止。状態は `archive.discipline`（`{yel, ban}`）。`eligibleFor`（competitions.js）が停止者を除外、`completeOfficial` が `recordDiscipline` を呼ぶ。年度替わり（seasonTransition）でリセット。お知らせ kind `suspension`。スタメン画面に表示、選手一覧の状態に「出場停止」。
4. **戦術浸透・連携の育成**（b1b2e12）: `sim/cohesion.js`。`state.club.cohesion = {fam:{陣形:{選手id:値}}, link:{'idA|idB':値}}`（無い古いセーブは従来どおり全員 1・連携 0）。
   - 浸透: 最初の陣形は全員 0.85、別の陣形・新入生は 0.5。練習（戦術練習・紅白戦が大）と、その陣形での出場で伸び、使わない陣形は毎週下がる。
   - 連携: 練習・同時出場で伸び（同学年 ×1.5・学年違い ×0.7）、毎週 ×0.995。
   - `prepareFriendly`（friendly.js）が `players[].fam`・`teams[].link` を試合の入力へ。`processTrainingDay`・`recordTrainingMatch`（training.js）から育成。選手詳細に「連携」タブ（`ui/cohesionReadout.js`）。
   - 速さの定数は `K_FAM`・`K_LINK`。0.5 開始で 3か月 約65%・半年 約76%・1年 約88%（簡易シミュレーション）。

## 確認したこと
- `node sim/test/run.js` → PASS（4回とも）。`sim/test/careers.js` に進路先・出場停止・連携浸透の試験、`sim/test/realSchools.js` に大会構造の試験。
- 新しいファイルを足したので `node sim/test/refreshPwa.js` 済み（144 assets）。
- 実機（スマホ）は未確認。

## ChatGPT（Codex）への依頼・確認
- 画面の確認（実機）: 新規ゲームの大会の段表示（「1次予選 ブロック決勝」など）、卒業生一覧の所属名、スタメン画面の「出場停止」表示、選手詳細の「連携」タブ。
- 戦術浸透を、戦術準備の画面に「いまの陣形の浸透率」として出したい（任意）。いまは選手詳細のみ。
- 出場停止は同じ大会内で消化。リーグ戦とカップ戦をまたぐ扱い・停止の事前警告（次戦でカード累積2枚になる選手の表示）は未実装。
- `data/destinations.js` と `data/real-schools.js` の実名は検証期間のみ。公開前に架空名へ戻す（AGENTS.md）。

## 残り
- サクセスモードのみ（Claude が設計から。SHO の希望: 大学/社会人→J3→J2→J1→海外→日本代表→世界のトップクラブ、飛び級、練習メニュー、試合中のリアルタイム指示）。

# 作業メモ: 2026-12-04 Claude-save G5-2 主将と背番号＋B50 女性マネージャー（保存を版22へ）

- 状態: 完了待ち（PR・main・Vercel の確認は報告に書く）
- 担当範囲: sim/（migrate・captain・state・save・store・check・playerMood・training・seasonTransition）、ui/（players・operations・club）、sim/test、sim/fixtures/v21.json、docs/、game-sw.js（PWA 資産の更新）。engine/・サクセス・試合開始の経路・版20以下の移行には触れていない。
- ブランチ: ai/claude-save-g52
- 目的: 保存の最後の版上げ（21→22）。主将・年度の背番号記録・女性マネージャーの保存項目をまとめる。main に入ったら保存を凍結。
- SHO 決定（2026-12-04・すべて推奨）:
  - 主将: 監督が任命（空席あり）／卒業で空席・新年度の前に任命／画面は部員詳細のボタン（主将にする・外す）。引退した3年生は卒業まで主将のまま（年度の記録に残すため）。
  - 背番号: 割り当て・変更は今のまま。年度ごとに `archive.numbers[年度][背番号]=personId` と `seasons[].captain` を残す（データ設計の旧案「番号→歴代の持ち主」は採らない）。
  - 女性マネージャー: 運営の画面で迎える（費用なし）・0〜1人・やる気の不満による低下を1割やわらげる（`FMGR_CUT`=.1）・年度が替わっても残る。保存はフラグ＋迎えた日だけ。
- 変えたファイル: sim/migrate.js（新）・captain.js（新）・state.js・save.js・store.js・check.js・playerMood.js・training.js・seasonTransition.js・ui/players.js・operations.js・club.js・sim/test/saveV22.js（新）・browser.js・run.js・competitions.js・formations.js・friendly.js・talk.js（版番号 21→22）・sim/fixtures/v21.json（新）・docs/データ設計.md・進行表.md・game-sw.js
- 移行の要点: `MIGRATIONS[21]` が captain/fmgr を null で足す。評価の見込み `ratingModel`（版が変わると作り直す仕組み）は 21→22 に付け替えて、作り直しを起こさない。保存先（store）は版21を使える扱いにし、開くときに原本を `[slot,'backup',21]` へ1回だけ退避。
- 確認したこと: 下の報告と PR を参照。
- 未解決・SHO への相談: 実機（スマホ）での画面確認は未確認。主将に試合中の効果は無い（表示・記録のみ）。
- 次にやる人への引き継ぎ: 保存は凍結。形を変えるときは SHO に先に相談し、`MIGRATIONS[22]` を足して版を上げる。

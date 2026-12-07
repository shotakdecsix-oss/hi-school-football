# 作業メモ: 2026-12-07 Claude（サクセス） B69 段階2：卒業生の一覧と主人公への複製（画面なし）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: `sim/success/`・`sim/test/`・`docs/`・PWA 資産
- ブランチ: `ai/claude-success-b69-stage2`
- 目的: `docs/設計/B69_高校卒業生のサクセス登場.md` の段階2
- 変えたファイル: `sim/success/alumni.js`（新規）・`state.js`（`successState`）・`offers.js`（`record`）・`check.js`（`hero.origin`）、`sim/test/successAlumni.js`（新規）・`run.js`、`docs/指摘台帳.md`、`game-sw.js`
- 確認したこと: `node sim/test/run.js`・`npm run test:quick` 成功。新規開始は種 0〜299（入団は 0〜19）で変更前と同じ。実際の高校のセーブでは未確認
- 解釈: `origin.year` は卒業年度。4月1日ごろの誕生日は開始年齢に合わせて月日が1〜2日ずれる。2月29日は28日になることがある。22歳開始の年度またぎは1回まで確認（衰え・引退は年齢で決まる既存の処理）
- 次にやる人への引き継ぎ: 段階3（画面）。入口は `listAlumni(school)`・`newSuccessFromAlumnus(seed, school, id)`。「記録の入団先」の表示は `offer.club === hero.origin.club`

# 作業メモ: 2027-01-01 Claude（エンジン） 線どおりのドリブル（線を引いてプレー 段階1）

- 状態: 作業中
- 担当範囲: `engine/line.js`（新規）・`engine/match.js`・`engine/decide.js`・`sim/friendly.js`（検査だけ）・`tools/test.js`・`docs/design/b29-choice-api.md`・`game-sw.js`（資産の一覧の作り直しだけ）
- ブランチ: `ai/claude-line-dribble`
- 目的: サクセスの「線を引いてプレー」で、引いた道筋どおりにドリブルする。線が無い試合の結果は変えない（ENGINE_VERSION・保存の版は上げない）。

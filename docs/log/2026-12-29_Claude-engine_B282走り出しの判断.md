# 作業メモ: 2026-12-29 Claude-engine B282 動き出し（OFF）を走り出しの判断に

- 状態: 作業中
- 担当範囲: engine/（geom.js・brain.js・consts.js）・tools/golden.json・data/selfcheck.js・game-sw.js・docs
- ブランチ: ai/claude-off-timing
- 目的: SHO 決定（2026-12-29 20:30）。speed2（#839）は見送り。OFF を裏へ走り出すタイミング・判断に効かせる。
- 確認したこと:
  - K=0 と全員 OFF 10 は v69 とチェック値一致（版番号を 69 にそろえて比較）。
  - 1回目（measure-results/off-timing。OFF の β・±6・6400試合・種100000〜）: 現状 0.017／判断0.8 0.016／判断1.5 0.024／駆け引き0.8 0.009／駆け引き1.0 0.013／両方0.8 0.016（各 ±0.005）。駆け引き（FWが肩で待つ）は効きが下がるので外した。
- 未解決・SHO への相談:
- 次にやる人への引き継ぎ:

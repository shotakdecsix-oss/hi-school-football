# 作業メモ: 2026-12-29 Claude-engine B282 動き出し（OFF）を走り出しの速さに

- 状態: 作業中
- 担当範囲: engine/（geom.js・brain.js・stamina.js・match.js・consts.js）・tools/golden.json・data/selfcheck.js・game-sw.js・docs
- ブランチ: ai/claude-b282-speed2
- 目的: B282。SHO 決定（2026-12-29）speed2 を入れる。本番反映は数字を見て SHO の OK 後。
- 変えたファイル: 上のとおり。走り出し・サポート（ACT.RUN / SUPPORT）の速さ ×(1+K_OFF_SP 0.03×(OFF−10))。増減分は体力の消耗に数えない（作業用 m.offX。measure/b282 は wrkX に相乗りしていたが分けた）。
- 確認したこと:
  - K_OFF_SP=0 で main（f54031a）と 40 試合のチェック値が一致・golden も一致。0.03 では 8 試合すべて変化。
- 未解決・SHO への相談:
- 次にやる人への引き継ぎ:

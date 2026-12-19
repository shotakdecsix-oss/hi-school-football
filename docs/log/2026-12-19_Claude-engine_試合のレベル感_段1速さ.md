# 作業メモ: 2026-12-19 Claude-engine 試合のレベル感 段1（速さ）の試作

- 状態: マージ待ち（SHO の承認待ち）
- 担当範囲: engine/（abil.js・geom.js・match.js・brain.js・decide.js）・tools/（runfeel.mjs 新規）・docs
- ブランチ: ai/claude-engine-lv-speed
- 目的: 試合の水準 G に応じた最高速度の上乗せ（K_LV_V）を入れ、世界15で約 10.4 m/s にする試作と測定
- 変えたファイル: engine/abil.js（levelOf）・geom.js（K_LV_V・K_LV_A・LV_PC0・runCap。既定 0）・match.js（m.lv・m.lvB・vmax0/acc0）・brain.js movePlayers・decide.js（運ぶ速さ・タイマー）、tools/runfeel.mjs、docs/design/試合のレベル感.md の 5章、docs/log/data/lv65_*
- 結果: **既定は K_LV_V=0・K_LV_A=0（従来と同じ。golden 不変・ENGINE_VERSION は上げていない）**。K=0.46 で世界15は最高 10.42 m/s だが、得点 5.5〜6.2・水準14の一律差3が 93%（合格の目安を外す）。K=0.23 でも世界15 の得点 4.6、水準14 が 90%。詳細は設計メモ 5章
- 確認したこと: K=0 で水準 10・12 の 6000 tick 後の F・N が main と完全一致／`npm test` 全部通った（quick 134件・effects 15件）／`node sim/test/run.js` 100件超 OK（時点。完走は下記）／高プレス対標準 96試合 58.9%（±4.2）／`node tools/freeze.js 40` 20秒超 0
- 未解決・SHO への相談: 速さの上乗せを入れるなら、同じ版で攻めの質を抑える（守備の読み・寄せ・シュート精度など）案が要る。G<10 を従来の速さにするか。K_LV_A（加速度・減速）で行き過ぎ（1.3→4.5%）を減らすか
- 次にやる人への引き継ぎ: K を有効にするには geom.js の K_LV_V を変え、ENGINE_VERSION↑・`npm run golden`・`node sim/test/refreshPwa.js`。測定は tools/levelfeel.mjs・runfeel.mjs・calib.js・f1real.mjs calib

# 作業メモ: 2026-11-18 Claude-engine ワンタッチ（v25）

- 状態: 完了
- 担当範囲（触るフォルダ・ファイル）: engine/（brain.js・decide.js・geom.js・touchlog.js・match.js・sample.js・abil.js・consts.js）・data/selfcheck.js・tools/（test.js・ot.js・golden.json）・CLAUDE.md・README.md
- ブランチ: main
- 目的: ロードマップ ③-2。受け手が触る瞬間に、止める／止めずに蹴る（パス・シュート・ヘディング・ボレー）を同じ式で比べる。圧力の崖（圧力0.9超のファーストタッチ失敗 約90%）の緩和。
- 変えたファイル: 上記。`ENGINE_VERSION` 25・golden 更新・能力の効き全体 `AB_C`=1.1。入力 `oneTouch:0` で v24 と同じ動き。
- 確認したこと:
  - `npm test` 全通過（`onetouch:` 2本を追加。後ろの陣形の試験は 16→32試合）
  - 標準どうし100試合（シード 1〜100、v24→v25）: ワンタッチ 約64/チーム試合・ファーストタッチ失敗 62→33・パス成功率 84→88%・シュート 28→32・得点 2.4→3.0
  - 一律差1・3・5: 勝ち点率 56・84.7・96.7%（AB_C 1.1）。全部入り高プレス 対 標準 96試合 約61%。`npm run style` 外れた項目 12→8
  - ビューアでの目視は未確認
- 未解決・SHO への相談: ワンタッチの壁パス・ダイレクトのシュート・ヘディングが観戦で自然か。得点が 3.0 になったので、③-3（クロス）で上限（3.4）を超えないか見る。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v25の記録_ワンタッチ.md`。測定は `node tools/ot.js`。調整は decide.js の `OT_*`・brain.js の `OT_MEAN`/`OT_ZONE`・geom.js の `otErr`。ロードマップは ③-3 → ③-4 → ④ → ⑤。

# 作業メモ: 2026-11-19 Claude-engine オフサイド（v28）

- 状態: テスト・測定は完了。
- 担当範囲: engine/（consts.js・decide.js・touchlog.js・brain.js・match.js）・data/selfcheck.js・tools/（test.js・golden.json）・CLAUDE.md・README.md
- 目的: ロードマップ ⑤-1。オフサイドを反則にして、間接フリーキックで再開する（いまは「オフサイドの位置の味方には出さない」だけ）。
- 変えたこと: 蹴られた瞬間のオフサイドの位置（`setOffsideMask`）→ 最初に触れたら反則（`markTouch`→`callOffside`）→ `SP.FK` の再開。N に `OFFM/OFFP/OFFX/OFFY`、ST に `OFFS/FK`（ST_N 21）。ENGINE_VERSION 28・golden 更新。
- 確認したこと: 1試合 約2.3回（両チーム）。標準どうし得点 2.9・クリア 約20 は変わらず。一律差3 81.0%・高プレス 対 標準 56.3%・固まり 0。`npm test` 全通過。
- 未解決・SHO への相談: 回数が現実（3〜5）より少なめ。観戦でフリーキックの見た目。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v28の記録_オフサイド.md`。次は ⑤-2 ファウル・フリーキック（SET）。

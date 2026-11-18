# 作業メモ: 2026-11-19 Claude-engine ファウルとフリーキック（v29）

- 状態: テスト・測定は完了。
- 担当範囲: engine/（consts.js・brain.js・decide.js・match.js）・data/selfcheck.js・tools/（test.js・golden.json）・CLAUDE.md・README.md
- 目的: ロードマップ ⑤-2。タックルでのファウルと、直接フリーキック・PK での再開。
- 変えたこと: `tackles()` にファウル判定（`FOUL_*`。乱数用途 93）→ `callFoul` で `SP.DFK`／`SP.PEN` 再開。N に `FOULP/FOULV`、ST に `FOUL/PEN`（ST_N 23）。直接FK・PK はシュート候補。ENGINE_VERSION 29・golden 更新。
- 確認したこと: 1試合 ファウル約18.8・PK約0.23・オフサイド約1.7・得点約3.0。一律差1・3・5 は 54.3・83.0・96.3%。高プレス 対 標準 約63%（2ブロック 96試合ずつ）。固まり 0。`npm test` 全通過。
- 未解決・SHO への相談: 高プレス 対 標準が目標（≲60%）をやや超える（誤差内）。カード（警告・退場）は未実装。観戦でフリーキックの見た目。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v29の記録_ファウルとフリーキック.md`。次は ⑤-3 統率（LDR）。

# 作業メモ: 2026-11-19 Claude-engine 統率（v30）

- 状態: テスト・測定は完了。
- 担当範囲: engine/（abil.js・geom.js・brain.js・percept.js・match.js・consts.js）・data/selfcheck.js・tools/（test.js・golden.json）・CLAUDE.md・README.md
- 目的: ロードマップ ⑤-3。未使用だった統率（LDR）を、SHO が選んだ3つの効き（声かけ・ライン統率・士気）で接続する。
- 変えたこと: `leadership(m)`（毎tick。m.ldv・m.ldm）→ lagOf・blindOf・守備ラインの奥行・負けているときの走り。AB_GA の LDR 0.6。ENGINE_VERSION 30・golden 更新。
- 確認したこと: 対比 +0.36±0.15（差12）。一律差3 85.3%。高プレス 対 標準 64%。固まり 0。`npm test` 全通過（`ldr:` を追加・テンポ試験の本数比較を緩めた）。
- 未解決・SHO への相談: 効きは目標の7割（誤差内）。主将の概念は無い。観戦で声かけ・ラインの揃いが見えるか。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v30の記録_統率.md`。次は ⑤-4 カード（任意）か sim/。

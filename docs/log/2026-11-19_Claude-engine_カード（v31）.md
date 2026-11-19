# 作業メモ: 2026-11-19 Claude-engine カード（v31）

- 状態: テスト・測定は完了（`npm test` 全通過。途中で「選手が範囲外」試験が退場者の場外配置に反応したので、退場者を除外した）。
- 担当範囲: engine/（consts.js・brain.js・decide.js・match.js・pk.js）・data/selfcheck.js・tools/（test.js・golden.json）・CLAUDE.md・README.md
- 目的: ロードマップ ⑤-4。SHO の「カードの導入」。警告・一発退場・2枚目の警告で退場を、ファウル（v29）の続きとして入れる。
- 変えたこと: `giveCard`（match.js。callFoul の最後）・`parkGone`（退場者を場外へ）・`N[I.CARD]`・`N[I.FOULS]`・EV.CARD・ST.YEL/RED（ST_N 25）。退場者はパス候補・FK の蹴る人・PK 戦の順番・交代の入る枠から外れる。警告を受けた選手はファウル確率 ×0.75。ENGINE_VERSION 31・golden 更新。
- 確認したこと: 標準どうし100試合で警告 2.5・退場 0.15（一発 0.10・2枚目 0.05）・退場ありの試合 15%・得点 2.95。一律差3 85.7%。高プレス 対 標準 96試合 59-15-22（67%）。固まり 0。`card:` 試験 2本を追加。
- 未解決・SHO への相談: 退場後の10人の組み替えは未実装。ビューアでのカード表示は未対応（記録 EV.CARD のみ）。累積警告・出場停止は sim/。
- 次にやる人への引き継ぎ: 記録は Project の `claude/v31の記録_カード.md`。次は sim/（週進行など）。
